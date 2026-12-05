import { json } from '@sveltejs/kit';
import { z } from 'zod';
import type { RequestHandler } from './$types';
import { recordMemberAttendance } from '#lib/server/attendance.ts';
import { parseAttendancePayload } from '#lib/server/qr.ts';

const scanBodySchema = z.object({
	payload: z.string().trim().min(1, 'Kode atau QR payload wajib diisi'),
	meetingId: z.coerce.number().int().positive().optional(),
	method: z.enum(['qr', 'manual']).default('qr')
});

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}
	if (locals.user.role !== 'member') {
		return json({ error: 'Hanya akun peserta (CA) yang dapat melakukan presensi.' }, { status: 403 });
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Payload JSON tidak valid.' }, { status: 400 });
	}

	const parsed = scanBodySchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message ?? 'Input tidak valid.' },
			{ status: 400 }
		);
	}

	const { meetingId, code } = parseAttendancePayload(parsed.data.payload, parsed.data.meetingId);
	if (!meetingId || !code) {
		return json({ error: 'Format kode atau QR presensi tidak valid.' }, { status: 400 });
	}

	const result = await recordMemberAttendance({
		userId: locals.user.id,
		meetingId,
		code,
		method: parsed.data.method
	});

	if (!result.ok) {
		return json({ error: result.message }, { status: result.status });
	}

	return json({
		ok: true,
		alreadyCheckedIn: result.alreadyCheckedIn,
		meetingTitle: result.meetingTitle,
		message: result.message
	});
};
