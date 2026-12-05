import { fail } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { recordMemberAttendance } from '#lib/server/attendance.ts';
import { parseAttendancePayload } from '#lib/server/qr.ts';
import { db } from '#lib/server/db/index.ts';
import { attendanceSessions, meetings } from '#lib/server/db/schema.ts';

const manualSubmitSchema = z.object({
	meetingId: z.coerce.number().int().positive('Pilih pertemuan'),
	code: z.string().trim().min(4, 'Masukkan kode presensi')
});

export const load: PageServerLoad = async ({ url, locals }) => {
	const rawMeeting = url.searchParams.get('meeting');
	const rawCode = url.searchParams.get('code');

	const openMeetings = await db
		.select({
			id: meetings.id,
			meetingNumber: meetings.meetingNumber,
			title: meetings.title,
			isOpen: attendanceSessions.isOpen
		})
		.from(meetings)
		.innerJoin(attendanceSessions, eq(attendanceSessions.meetingId, meetings.id))
		.where(eq(attendanceSessions.isOpen, true))
		.orderBy(asc(meetings.meetingNumber));

	let checkInResult:
		| { ok: true; alreadyCheckedIn: boolean; meetingTitle: string; message: string }
		| { ok: false; message: string }
		| null = null;

	if (rawMeeting && rawCode && locals.user) {
		if (locals.user.role !== 'member') {
			checkInResult = {
				ok: false,
				message: 'Akun pengurus (PH) tidak memerlukan presensi peserta.'
			};
		} else {
			const parsed = parseAttendancePayload(rawCode, Number(rawMeeting));
			if (!parsed.meetingId || !parsed.code) {
				checkInResult = { ok: false, message: 'QR Code presensi tidak valid.' };
			} else {
				const res = await recordMemberAttendance({
					userId: locals.user.id,
					meetingId: parsed.meetingId,
					code: parsed.code,
					method: 'qr'
				});
				checkInResult = res.ok ? res : { ok: false, message: res.message };
			}
		}
	}

	return {
		user: locals.user,
		openMeetings,
		checkInResult
	};
};

export const actions: Actions = {
	submit: async ({ request, locals }) => {
		if (!locals.user) return fail(401, { message: 'Silakan login terlebih dahulu.' });
		if (locals.user.role !== 'member') {
			return fail(403, { message: 'Hanya akun peserta (CA) yang dapat melakukan presensi.' });
		}

		const fd = await request.formData();
		const parsed = manualSubmitSchema.safeParse({
			meetingId: fd.get('meetingId'),
			code: fd.get('code')
		});

		if (!parsed.success) {
			return fail(400, {
				message: parsed.error.issues[0]?.message ?? 'Periksa input kode presensi.'
			});
		}

		const res = await recordMemberAttendance({
			userId: locals.user.id,
			meetingId: parsed.data.meetingId,
			code: parsed.data.code,
			method: 'manual'
		});

		if (!res.ok) {
			return fail(res.status, { message: res.message });
		}

		return {
			success: true,
			alreadyCheckedIn: res.alreadyCheckedIn,
			meetingTitle: res.meetingTitle,
			message: res.message
		};
	}
};
