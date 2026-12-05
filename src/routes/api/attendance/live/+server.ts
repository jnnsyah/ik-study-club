import { json } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db/index.ts';
import { attendances, attendanceSessions, users } from '#lib/server/db/schema.ts';
import { generateDynamicCode, getBaseUrl, renderQrSvg } from '#lib/server/qr.ts';

export const GET: RequestHandler = async ({ request, url, locals }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Forbidden' }, { status: 403 });
	}

	const meetingId = Number(url.searchParams.get('meeting'));
	if (!Number.isInteger(meetingId) || meetingId <= 0) {
		return json({ error: 'Invalid meeting id' }, { status: 400 });
	}

	const [session] = await db
		.select()
		.from(attendanceSessions)
		.where(eq(attendanceSessions.meetingId, meetingId))
		.limit(1);

	if (!session) {
		return json({ error: 'Session not found' }, { status: 404 });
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
		const dynamic = generateDynamicCode(meetingId, session.qrSecret);
		secondsRemaining = dynamic.secondsRemaining;
		activeCode = dynamic.code;
		const scanUrl = `${getBaseUrl(request, url)}/presensi?meeting=${meetingId}&code=${dynamic.code}`;
		qrSvg = renderQrSvg(scanUrl);
	}

	return json({
		isOpen: session.isOpen,
		closedAt: session.closedAt?.toISOString() ?? null,
		manualCode: activeCode,
		qrSvg,
		secondsRemaining,
		attendees,
		recentLogs
	});
};
