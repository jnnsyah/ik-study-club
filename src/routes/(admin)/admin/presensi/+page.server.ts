import crypto from 'node:crypto';
import { fail } from '@sveltejs/kit';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { attendances, attendanceSessions, meetings, users } from '#lib/server/db/schema.ts';
import { generateDynamicCode, getBaseUrl, renderQrSvg } from '#lib/server/qr.ts';

const idSchema = z.coerce.number().int().positive();

function requireAdmin(locals: App.Locals) {
	if (!locals.user || locals.user.role !== 'admin') {
		return fail(403, { message: 'Akses ditolak.' });
	}
	return null;
}

export const load: PageServerLoad = async ({ request, url }) => {
	const allMeetings = await db
		.select()
		.from(meetings)
		.orderBy(asc(meetings.meetingNumber));

	const requestedId = Number(url.searchParams.get('meeting'));
	const meeting =
		allMeetings.find((m) => m.id === requestedId) ??
		allMeetings.find((m) => m.status === 'active') ??
		allMeetings[0] ??
		null;

	if (!meeting) {
		return {
			meeting: null,
			session: null,
			qrSvg: '',
			secondsRemaining: 20,
			attendees: [],
			recentLogs: []
		};
	}

	let [session] = await db
		.select()
		.from(attendanceSessions)
		.where(eq(attendanceSessions.meetingId, meeting.id))
		.limit(1);

	if (!session) {
		[session] = await db
			.insert(attendanceSessions)
			.values({
				meetingId: meeting.id,
				isOpen: false,
				manualCode: `SC-${1000 + meeting.meetingNumber}`,
				qrSecret: crypto.randomBytes(32).toString('hex')
			})
			.returning();
	}

	const [memberRows, attendanceRows] = await Promise.all([
		db
			.select({
				id: users.id,
				nim: users.nim,
				fullName: users.fullName,
				prodi: users.prodi
			})
			.from(users)
			.where(eq(users.role, 'member'))
			.orderBy(asc(users.fullName)),
		db
			.select({
				userId: attendances.userId,
				method: attendances.method,
				isExcused: attendances.isExcused,
				reason: attendances.reason,
				checkedInAt: attendances.checkedInAt
			})
			.from(attendances)
			.where(eq(attendances.attendanceSessionId, session.id))
	]);

	const attendanceMap = new Map(attendanceRows.map((a) => [a.userId, a]));

	const attendees = memberRows.map((m) => {
		const att = attendanceMap.get(m.id);
		return {
			...m,
			method: att?.method ?? null,
			isExcused: att?.isExcused ?? false,
			reason: att?.reason ?? null,
			checkedInAt: att?.checkedInAt?.toISOString() ?? null
		};
	});

	const recentLogs = attendanceRows
		.filter((a) => !a.isExcused)
		.sort((a, b) => b.checkedInAt.getTime() - a.checkedInAt.getTime())
		.slice(0, 3)
		.map((a) => {
			const member = memberRows.find((m) => m.id === a.userId);
			return {
				userId: a.userId,
				fullName: member?.fullName ?? 'Peserta',
				method: a.method,
				checkedInAt: a.checkedInAt.toISOString()
			};
		});

	let qrSvg = '';
	let secondsRemaining = 20;
	let activeCode = session.manualCode;

	if (session.isOpen) {
		const dynamic = generateDynamicCode(meeting.id, session.qrSecret);
		secondsRemaining = dynamic.secondsRemaining;
		activeCode = dynamic.code;
		const scanUrl = `${getBaseUrl(request, url)}/presensi?meeting=${meeting.id}&code=${dynamic.code}`;
		qrSvg = renderQrSvg(scanUrl);
	}

	return {
		meeting,
		session: {
			id: session.id,
			isOpen: session.isOpen,
			manualCode: activeCode,
			closedAt: session.closedAt?.toISOString() ?? null
		},
		qrSvg,
		secondsRemaining,
		attendees,
		recentLogs
	};
};

export const actions: Actions = {
	toggleSession: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const sessionId = idSchema.safeParse(fd.get('sessionId'));
		const openNext = fd.get('open') === 'true';

		if (!sessionId.success) {
			return fail(400, { message: 'ID sesi tidak valid.' });
		}

		await db
			.update(attendanceSessions)
			.set({
				isOpen: openNext,
				openedAt: openNext ? new Date() : undefined,
				closedAt: openNext ? null : new Date()
			})
			.where(eq(attendanceSessions.id, sessionId.data));

		return {
			success: true,
			message: openNext ? 'Sesi presensi dibuka.' : 'Sesi presensi ditutup.'
		};
	},

	markPresent: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const sessionId = idSchema.safeParse(fd.get('sessionId'));
		const userId = idSchema.safeParse(fd.get('userId'));

		if (!sessionId.success || !userId.success) {
			return fail(400, { message: 'Data presensi tidak valid.' });
		}

		await db
			.insert(attendances)
			.values({
				attendanceSessionId: sessionId.data,
				userId: userId.data,
				method: 'admin_override',
				isExcused: false,
				reason: null
			})
			.onConflictDoUpdate({
				target: [attendances.attendanceSessionId, attendances.userId],
				set: { method: 'admin_override', isExcused: false, reason: null, checkedInAt: new Date() }
			});

		return { success: true, message: 'Peserta ditandai hadir.' };
	},

	markExcused: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const sessionId = idSchema.safeParse(fd.get('sessionId'));
		const userId = idSchema.safeParse(fd.get('userId'));
		const reason = String(fd.get('reason') ?? '').trim();

		if (!sessionId.success || !userId.success || reason.length < 2) {
			return fail(400, { message: 'Alasan izin wajib diisi.' });
		}

		await db
			.insert(attendances)
			.values({
				attendanceSessionId: sessionId.data,
				userId: userId.data,
				method: 'admin_override',
				isExcused: true,
				reason
			})
			.onConflictDoUpdate({
				target: [attendances.attendanceSessionId, attendances.userId],
				set: { method: 'admin_override', isExcused: true, reason, checkedInAt: new Date() }
			});

		return { success: true, message: 'Izin peserta disimpan.' };
	},

	removeAttendance: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const sessionId = idSchema.safeParse(fd.get('sessionId'));
		const userId = idSchema.safeParse(fd.get('userId'));

		if (!sessionId.success || !userId.success) {
			return fail(400, { message: 'Data presensi tidak valid.' });
		}

		await db
			.delete(attendances)
			.where(
				and(
					eq(attendances.attendanceSessionId, sessionId.data),
					eq(attendances.userId, userId.data)
				)
			);

		return { success: true, message: 'Status hadir dibatalkan.' };
	}
};
