import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve('uploads');
const MAX_PDF_BYTES = 20 * 1024 * 1024;

export async function saveMeetingPdf(
	meetingNumber: number,
	file: File
): Promise<{ fileName: string; storagePath: string }> {
	const isPdf =
		file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
	if (!isPdf) {
		throw new Error('File harus berformat PDF.');
	}
	if (file.size > MAX_PDF_BYTES) {
		throw new Error('Ukuran PDF maksimal 20 MB.');
	}

	await mkdir(UPLOAD_DIR, { recursive: true });
	const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
	const storageFileName = `pertemuan-${meetingNumber}-${Date.now()}-${safeName}`;
	const fullPath = path.join(UPLOAD_DIR, storageFileName);

	const buffer = Buffer.from(await file.arrayBuffer());
	await writeFile(fullPath, buffer);

	return {
		fileName: file.name,
		storagePath: storageFileName
	};
}

export async function deleteMeetingPdf(storagePath: string | null | undefined): Promise<void> {
	if (!storagePath) return;
	const fullPath = path.join(UPLOAD_DIR, path.basename(storagePath));
	try {
		await unlink(fullPath);
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
	}
}
