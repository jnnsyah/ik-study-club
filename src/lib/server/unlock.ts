import { asc, eq } from 'drizzle-orm';
import { db } from './db/index.ts';
import { meetingOverrides, meetings } from './db/schema.ts';
import { resolveEffectiveMeetingStatus } from './meeting-status.ts';

export function computeUnlockedMeetingIds(
	orderedMeetings: {
		id: number;
		meetingNumber: number;
		status: 'upcoming' | 'active' | 'completed';
	}[],
	_allTasks: { id: number; meetingId: number }[],
	_submissions: { taskId: number; status: string }[],
	overrideMeetingIds: Set<number>
): Set<number> {
	const unlocked = new Set<number>();

	for (const m of orderedMeetings) {
		if (m.status !== 'upcoming' || overrideMeetingIds.has(m.id)) {
			unlocked.add(m.id);
		}
	}

	return unlocked;
}

export async function getUserUnlockedMeetingIds(userId: number): Promise<Set<number>> {
	const [allMeetings, overrides] = await Promise.all([
		db
			.select({
				id: meetings.id,
				meetingNumber: meetings.meetingNumber,
				scheduleText: meetings.scheduleText,
				status: meetings.status
			})
			.from(meetings)
			.orderBy(asc(meetings.meetingNumber)),
		db
			.select({ meetingId: meetingOverrides.meetingId })
			.from(meetingOverrides)
			.where(eq(meetingOverrides.userId, userId))
	]);

	const normalizedMeetings = allMeetings.map((m) => ({
		id: m.id,
		meetingNumber: m.meetingNumber,
		status: resolveEffectiveMeetingStatus(m.scheduleText, m.status)
	}));

	return computeUnlockedMeetingIds(
		normalizedMeetings,
		[],
		[],
		new Set(overrides.map((o) => o.meetingId))
	);
}
