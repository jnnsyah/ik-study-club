import crypto from 'node:crypto';
import QRCode from 'qrcode';

export const QR_WINDOW_SECONDS = 20;

export function getBaseUrl(request: Request, url: URL): string {
	const configured = (process.env.BASE_URL || process.env.ORIGIN || '').trim().replace(/\/+$/, '');
	if (configured) return configured;

	const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
	if (forwardedHost) {
		const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
		return `${proto}://${forwardedHost}`;
	}

	return url.origin;
}

function computeWindowCode(meetingId: number, step: number, qrSecret: string): string {
	const digest = crypto
		.createHmac('sha256', qrSecret)
		.update(`${meetingId}:${step}`)
		.digest();
	const num = digest.readUInt32BE(0) % 10000;
	return `SC-${String(num).padStart(4, '0')}`;
}

export function generateDynamicCode(
	meetingId: number,
	qrSecret: string,
	nowMs = Date.now()
): { code: string; step: number; secondsRemaining: number } {
	const totalSeconds = Math.floor(nowMs / 1000);
	const step = Math.floor(totalSeconds / QR_WINDOW_SECONDS);
	const secondsRemaining = QR_WINDOW_SECONDS - (totalSeconds % QR_WINDOW_SECONDS);

	return {
		code: computeWindowCode(meetingId, step, qrSecret),
		step,
		secondsRemaining
	};
}

export function verifyDynamicCode(
	rawInput: string,
	meetingId: number,
	qrSecret: string,
	nowMs = Date.now()
): boolean {
	const normalized = rawInput.trim().toUpperCase();
	if (!/^SC-\d{4}$/.test(normalized)) return false;

	const currentStep = Math.floor(nowMs / 1000 / QR_WINDOW_SECONDS);
	const inputBuf = Buffer.from(normalized);

	for (const step of [currentStep, currentStep - 1]) {
		const expectedBuf = Buffer.from(computeWindowCode(meetingId, step, qrSecret));
		if (crypto.timingSafeEqual(inputBuf, expectedBuf)) return true;
	}
	return false;
}

export function parseAttendancePayload(
	raw: string,
	fallbackMeetingId?: number
): { meetingId: number | null; code: string } {
	const trimmed = raw.trim();
	if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
		try {
			const url = new URL(trimmed, 'http://localhost');
			const m = Number(url.searchParams.get('meeting'));
			const code = (url.searchParams.get('code') ?? '').trim().toUpperCase();
			return {
				meetingId: Number.isInteger(m) && m > 0 ? m : (fallbackMeetingId ?? null),
				code
			};
		} catch {
			return { meetingId: fallbackMeetingId ?? null, code: '' };
		}
	}
	return {
		meetingId: fallbackMeetingId ?? null,
		code: trimmed.toUpperCase()
	};
}

function isFinderCell(r: number, c: number, size: number): boolean {
	return (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
}

export function renderQrSvg(payload: string): string {
	const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
	const size = qr.modules.size;
	const data = qr.modules.data;
	const pad = 2;
	const viewSize = size + pad * 2;

	const dots: string[] = [];
	for (let r = 0; r < size; r++) {
		for (let c = 0; c < size; c++) {
			if (isFinderCell(r, c, size)) continue;
			if (data[r * size + c]) {
				dots.push(
					`<rect x="${c + pad + 0.04}" y="${r + pad + 0.04}" width="0.92" height="0.92" rx="0.3"/>`
				);
			}
		}
	}

	const finders = [
		[pad, pad],
		[size - 7 + pad, pad],
		[pad, size - 7 + pad]
	]
		.map(
			([x, y]) =>
				`<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.2" fill="none" stroke="#0B1C30" stroke-width="1"/>` +
				`<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.7" fill="#0B1C30"/>`
		)
		.join('');

	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="geometricPrecision">${finders}<g fill="#0B1C30">${dots.join('')}</g></svg>`;
}
