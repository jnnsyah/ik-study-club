import assert from 'node:assert/strict';
import test from 'node:test';
import { computeUnlockedMeetingIds } from './unlock.ts';

test('computeUnlockedMeetingIds locks upcoming meetings unless overridden, and opens active/completed', () => {
	const meetings = [
		{ id: 1, meetingNumber: 1, status: 'completed' as const },
		{ id: 2, meetingNumber: 2, status: 'active' as const },
		{ id: 3, meetingNumber: 3, status: 'upcoming' as const },
		{ id: 4, meetingNumber: 4, status: 'upcoming' as const }
	];

	const res1 = computeUnlockedMeetingIds(meetings, [], [], new Set());
	assert.deepEqual([...res1], [1, 2]);

	// Manual override unlocks an upcoming meeting
	const res2 = computeUnlockedMeetingIds(meetings, [], [], new Set([4]));
	assert.deepEqual([...res2], [1, 2, 4]);
});
