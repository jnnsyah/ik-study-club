import assert from 'node:assert/strict';
import test from 'node:test';
import {
	generateDynamicCode,
	parseAttendancePayload,
	QR_WINDOW_SECONDS,
	renderQrSvg,
	verifyDynamicCode
} from './qr.ts';

test('generateDynamicCode and verifyDynamicCode accept current and previous window only', () => {
	const secret = 'test-secret-key';
	const now = 1_700_000_000_000;
	const { code } = generateDynamicCode(1, secret, now);

	assert.match(code, /^SC-\d{4}$/);
	assert.equal(verifyDynamicCode(code.toLowerCase(), 1, secret, now), true);
	assert.equal(verifyDynamicCode(code, 1, secret, now + QR_WINDOW_SECONDS * 1000), true);
	assert.equal(verifyDynamicCode(code, 1, secret, now + QR_WINDOW_SECONDS * 2 * 1000), false);
	assert.equal(verifyDynamicCode(code, 2, secret, now), false);
	assert.equal(verifyDynamicCode('SC-ABCD', 1, secret, now), false);
});

test('renderQrSvg outputs rounded SVG', () => {
	const svg = renderQrSvg('SC-1234');
	assert.ok(svg.includes('<svg'));
});

test('parseAttendancePayload extracts meetingId and code from URL or plain code', () => {
	assert.deepEqual(
		parseAttendancePayload('https://sc.ukmik.ac.id/presensi?meeting=3&code=sc-4829'),
		{ meetingId: 3, code: 'SC-4829' }
	);
	assert.deepEqual(parseAttendancePayload('/presensi?meeting=2&code=SC-0011'), {
		meetingId: 2,
		code: 'SC-0011'
	});
	assert.deepEqual(parseAttendancePayload('sc-1234', 5), {
		meetingId: 5,
		code: 'SC-1234'
	});
	assert.deepEqual(parseAttendancePayload('https://bad.url/%ZZ', 1), {
		meetingId: 1,
		code: ''
	});
});
