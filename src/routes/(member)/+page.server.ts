import { fail, redirect } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import {
	attendances,
	attendanceSessions,
	meetingOverrides,
	meetings,
	tasks,
	taskSubmissions
} from '#lib/server/db/schema.ts';
import { resolveEffectiveMeetingStatus } from '#lib/server/meeting-status.ts';
import { computeUnlockedMeetingIds, getUserUnlockedMeetingIds } from '#lib/server/unlock.ts';

const updateTaskSchema = z.object({
	taskId: z.coerce.number().int().positive(),
	status: z.enum(['pending', 'on_progress', 'completed']),
	submissionUrl: z
		.string()
		.trim()
		.transform((v) => (v === '' ? null : v))
		.refine(
			(v) => v === null || /^https?:\/\/.+/i.test(v),
			'Link bukti harus diawali http:// atau https://'
		)
});

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	if (locals.user.role === 'admin') redirect(303, '/admin');

	const userId = locals.user.id;

	const [allMeetings, allTasks, userSubmissions, allSessions, userAttendances, userOverrides] =
		await Promise.all([
			db.select().from(meetings).orderBy(asc(meetings.meetingNumber)),
			db.select().from(tasks).orderBy(asc(tasks.orderIndex), asc(tasks.id)),
			db.select().from(taskSubmissions).where(eq(taskSubmissions.userId, userId)),
			db.select().from(attendanceSessions),
			db.select().from(attendances).where(eq(attendances.userId, userId)),
			db.select().from(meetingOverrides).where(eq(meetingOverrides.userId, userId))
		]);

	const normalizedMeetings = allMeetings.map((m) => ({
		...m,
		status: resolveEffectiveMeetingStatus(m.scheduleText, m.status)
	}));

	const unlockedIds = computeUnlockedMeetingIds(
		normalizedMeetings,
		allTasks,
		userSubmissions,
		new Set(userOverrides.map((o) => o.meetingId))
	);

	const subMap = new Map(userSubmissions.map((s) => [s.taskId, s]));
	const sessionByMeeting = new Map(allSessions.map((s) => [s.meetingId, s]));
	const attendanceBySession = new Map(userAttendances.map((a) => [a.attendanceSessionId, a]));

	const enrichedMeetings = normalizedMeetings.map((m) => {
		const session = sessionByMeeting.get(m.id);
		const att = session ? attendanceBySession.get(session.id) : undefined;
		const meetingTasks = allTasks
			.filter((t) => t.meetingId === m.id)
			.map((t) => {
				const sub = subMap.get(t.id);
				return {
					id: t.id,
					title: t.title,
					requiresUrl: t.requiresUrl,
					urlPlaceholder: t.urlPlaceholder,
					status: sub?.status ?? 'pending',
					submissionUrl: sub?.submissionUrl ?? '',
					isApproved: sub?.isApproved ?? false
				};
			});

		return {
			...m,
			isUnlocked: unlockedIds.has(m.id),
			attendanceOpen: session?.isOpen ?? false,
			checkedIn: Boolean(att && !att.isExcused),
			isExcused: att?.isExcused ?? false,
			tasks: meetingTasks
		};
	});

	const activeAttendanceMeeting =
		enrichedMeetings.find((m) => m.attendanceOpen) ?? null;

	return {
		user: locals.user,
		meetings: enrichedMeetings,
		activeAttendanceMeeting: activeAttendanceMeeting
			? {
					id: activeAttendanceMeeting.id,
					meetingNumber: activeAttendanceMeeting.meetingNumber,
					title: activeAttendanceMeeting.title,
					checkedIn: activeAttendanceMeeting.checkedIn
				}
			: null
	};
};

export const actions: Actions = {
	updateTask: async ({ request, locals }) => {
		if (!locals.user) return fail(401, { message: 'Unauthorized' });

		const fd = await request.formData();
		const parsed = updateTaskSchema.safeParse({
			taskId: fd.get('taskId'),
			status: fd.get('status'),
			submissionUrl: fd.get('submissionUrl') ?? ''
		});

		if (!parsed.success) {
			return fail(400, {
				message: parsed.error.issues[0]?.message ?? 'Input task tidak valid.'
			});
		}

		const [task] = await db
			.select({
				id: tasks.id,
				meetingId: tasks.meetingId,
				requiresUrl: tasks.requiresUrl
			})
			.from(tasks)
			.where(eq(tasks.id, parsed.data.taskId))
			.limit(1);

		if (!task) {
			return fail(404, { message: 'Task tidak ditemukan.' });
		}

		const unlockedIds = await getUserUnlockedMeetingIds(locals.user.id);
		if (!unlockedIds.has(task.meetingId)) {
			return fail(403, {
				message: 'Pertemuan ini masih terkunci. Selesaikan task sebelumnya terlebih dahulu.'
			});
		}

		if (task.requiresUrl && parsed.data.status === 'completed') {
			return fail(403, {
				message: 'Tugas dengan link bukti hanya dapat ditandai Selesai oleh Koordinator.'
			});
		}

		await db
			.insert(taskSubmissions)
			.values({
				taskId: task.id,
				userId: locals.user.id,
				status: parsed.data.status,
				submissionUrl: parsed.data.submissionUrl,
				isApproved: false,
				updatedAt: new Date()
			})
			.onConflictDoUpdate({
				target: [taskSubmissions.taskId, taskSubmissions.userId],
				set: {
					status: parsed.data.status,
					submissionUrl: parsed.data.submissionUrl,
					isApproved: false,
					updatedAt: new Date()
				}
			});

		return { success: true, message: 'Progres task disimpan.' };
	}
};
