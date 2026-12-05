import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db/index.ts';
import { meetings } from '#lib/server/db/schema.ts';
import { UPLOAD_DIR } from '#lib/server/storage.ts';

export const GET: RequestHandler = async ({ params, url, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');

	const meetingId = Number(params.meetingId);
	if (!Number.isInteger(meetingId) || meetingId <= 0) {
		error(400, 'ID pertemuan tidak valid.');
	}

	const [meeting] = await db
		.select({
			pdfFileName: meetings.pdfFileName,
			pdfStoragePath: meetings.pdfStoragePath
		})
		.from(meetings)
		.where(eq(meetings.id, meetingId))
		.limit(1);

	if (!meeting?.pdfStoragePath) {
		error(404, 'File PDF tidak ditemukan.');
	}

	const fullPath = path.join(UPLOAD_DIR, path.basename(meeting.pdfStoragePath));
	try {
		const data = await readFile(fullPath);
		const fileName = (meeting.pdfFileName ?? 'materi.pdf').replace(/"/g, '');
		const disposition = url.searchParams.get('download') === '1' ? 'attachment' : 'inline';
		return new Response(data, {
			headers: {
				'Content-Type': 'application/pdf',
				'Content-Disposition': `${disposition}; filename="${fileName}"`,
				'Cache-Control': 'private, max-age=300'
			}
		});
	} catch {
		error(404, 'File PDF tidak ditemukan di server.');
	}
};
