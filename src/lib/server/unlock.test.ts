import assert from 'node:assert/strict';
import test from 'node:test';
import { computeUnlockedMeetingIds } from './unlock.ts';

test('computeUnlockedMeetingIds locks meeting N until N-1 tasks complete or overridden', () => {
	const meetings = [
		{ id: 1, meetingNumber: 1 },
		{ id: 2, meetingNumber: 2 },
		{ id: 3, meetingNumber: 3 }
	];
	const tasks = [
		{ id: 10, meetingId: 1 },
		{ id: 11, meetingId: 1 },
		{ id: 20, meetingId: 2 }
	];

	// Only task 10 completed -> M1 open, M2 & M3 locked
	const res1 = computeUnlockedMeetingIds(
		meetings,
		tasks,
		[{ taskId: 10, status: 'completed' }],
		new Set()
	);
	assert.deepEqual([...res1], [1]);

	// Both M1 tasks completed -> M1 & M2 open, M3 locked
	const res2 = computeUnlockedMeetingIds(
		meetings,
		tasks,
		[
			{ taskId: 10, status: 'completed' },
			{ taskId: 11, status: 'completed' }
		],
		new Set()
	);
	assert.deepEqual([...res2], [1, 2]);

	// Override on M3 opens M3 even if M2 incomplete
	const res3 = computeUnlockedMeetingIds(meetings, tasks, [], new Set([3]));
	assert.deepEqual([...res3], [1, 3]);

	// M2 has 0 tasks and M1 is incomplete -> M2 and M3 must BOTH stay locked
	const res4 = computeUnlockedMeetingIds(
		meetings,
		[{ id: 10, meetingId: 1 }],
		[],
		new Set()
	);
	assert.deepEqual([...res4], [1]);
});
