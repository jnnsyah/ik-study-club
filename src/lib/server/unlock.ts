import { asc, eq } from 'drizzle-orm';
import { db } from './db/index.ts';
import { meetingOverrides, meetings, tasks, taskSubmissions } from './db/schema.ts';

export function computeUnlockedMeetingIds(
	orderedMeetings: { id: number; meetingNumber: number }[],
	allTasks: { id: number; meetingId: number }[],
	submissions: { taskId: number; status: string }[],
	overrideMeetingIds: Set<number>
): Set<number> {
	const unlocked = new Set<number>();
	const sorted = [...orderedMeetings].sort((a, b) => a.meetingNumber - b.meetingNumber);
	const statusByTask = new Map(submissions.map((s) => [s.taskId, s.status]));

	for (let i = 0; i < sorted.length; i++) {
		const m = sorted[i];
		if (i === 0 || overrideMeetingIds.has(m.id)) {
			unlocked.add(m.id);
			continue;
		}
		const prevMeeting = sorted[i - 1];
		const prevUnlocked = unlocked.has(prevMeeting.id);
		const prevTasks = allTasks.filter((t) => t.meetingId === prevMeeting.id);
		const allPrevCompleted =
			prevTasks.length === 0 || prevTasks.every((t) => statusByTask.get(t.id) === 'completed');

		if (prevUnlocked && allPrevCompleted) {
			unlocked.add(m.id);
		}
	}

	return unlocked;
}

export async function getUserUnlockedMeetingIds(userId: number): Promise<Set<number>> {
	const [allMeetings, allTasks, submissions, overrides] = await Promise.all([
		db
			.select({ id: meetings.id, meetingNumber: meetings.meetingNumber })
			.from(meetings)
			.orderBy(asc(meetings.meetingNumber)),
		db.select({ id: tasks.id, meetingId: tasks.meetingId }).from(tasks),
		db
			.select({ taskId: taskSubmissions.taskId, status: taskSubmissions.status })
			.from(taskSubmissions)
			.where(eq(taskSubmissions.userId, userId)),
		db
			.select({ meetingId: meetingOverrides.meetingId })
			.from(meetingOverrides)
			.where(eq(meetingOverrides.userId, userId))
	]);

	return computeUnlockedMeetingIds(
		allMeetings,
		allTasks,
		submissions,
		new Set(overrides.map((o) => o.meetingId))
	);
}
