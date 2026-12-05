import { and, eq } from 'drizzle-orm';
import { db } from './db/index.ts';
import { attendances, attendanceSessions, meetings } from './db/schema.ts';
import { verifyDynamicCode } from './qr.ts';

const ATTEMPT_WINDOW_MS = 60_000;
const MAX_FAILED_ATTEMPTS = 5;
const failedAttempts = new Map<number, { count: number; resetAt: number }>();

function checkAttendanceRateLimit(userId: number): boolean {
	const now = Date.now();
	const entry = failedAttempts.get(userId);
	if (!entry) return true;
	if (now >= entry.resetAt) {
		failedAttempts.delete(userId);
		return true;
	}
	return entry.count < MAX_FAILED_ATTEMPTS;
}

function recordAttendanceFailure(userId: number): void {
	const now = Date.now();
	if (failedAttempts.size > 1000) {
		for (const [k, v] of failedAttempts) {
			if (now >= v.resetAt) failedAttempts.delete(k);
		}
	}
	const entry = failedAttempts.get(userId);
	if (!entry || now >= entry.resetAt) {
		failedAttempts.set(userId, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
	} else {
		entry.count += 1;
	}
}

export type AttendanceCheckInResult =
	| { ok: true; alreadyCheckedIn: boolean; meetingTitle: string; message: string }
	| { ok: false; status: number; message: string };

export async function recordMemberAttendance(params: {
	userId: number;
	meetingId: number;
	code: string;
	method: 'qr' | 'manual';
}): Promise<AttendanceCheckInResult> {
	if (!checkAttendanceRateLimit(params.userId)) {
		return {
			ok: false,
			status: 429,
			message: 'Terlalu banyak percobaan gagal. Coba lagi dalam 1 menit.'
		};
	}

	const [row] = await db
		.select({
			sessionId: attendanceSessions.id,
			isOpen: attendanceSessions.isOpen,
			qrSecret: attendanceSessions.qrSecret,
			meetingTitle: meetings.title,
			meetingNumber: meetings.meetingNumber
		})
		.from(attendanceSessions)
		.innerJoin(meetings, eq(meetings.id, attendanceSessions.meetingId))
		.where(eq(attendanceSessions.meetingId, params.meetingId))
		.limit(1);

	if (!row) {
		return { ok: false, status: 404, message: 'Sesi presensi pertemuan tidak ditemukan.' };
	}

	if (!row.isOpen) {
		return {
			ok: false,
			status: 400,
			message: 'Sesi presensi belum dibuka atau sudah ditutup.'
		};
	}

	if (!verifyDynamicCode(params.code, params.meetingId, row.qrSecret)) {
		recordAttendanceFailure(params.userId);
		return {
			ok: false,
			status: 400,
			message: 'Kode presensi tidak valid atau sudah kedaluwarsa.'
		};
	}

	failedAttempts.delete(params.userId);

	const [existing] = await db
		.select({ id: attendances.id, isExcused: attendances.isExcused })
		.from(attendances)
		.where(
			and(
				eq(attendances.attendanceSessionId, row.sessionId),
				eq(attendances.userId, params.userId)
			)
		)
		.limit(1);

	const label = `Pertemuan ${row.meetingNumber}: ${row.meetingTitle}`;

	if (existing && !existing.isExcused) {
		return {
			ok: true,
			alreadyCheckedIn: true,
			meetingTitle: label,
			message: 'Kamu sudah tercatat hadir pada pertemuan ini.'
		};
	}

	await db
		.insert(attendances)
		.values({
			attendanceSessionId: row.sessionId,
			userId: params.userId,
			method: params.method,
			isExcused: false,
			reason: null
		})
		.onConflictDoUpdate({
			target: [attendances.attendanceSessionId, attendances.userId],
			set: { method: params.method, isExcused: false, reason: null, checkedInAt: new Date() }
		});

	return {
		ok: true,
		alreadyCheckedIn: false,
		meetingTitle: label,
		message: 'Presensi berhasil dicatat!'
	};
}
