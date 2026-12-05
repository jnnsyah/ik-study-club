import crypto from 'node:crypto';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { hash } from '@node-rs/argon2';
import { users, meetings, attendanceSessions, tasks } from './schema';

const client = postgres(process.env.DATABASE_URL!);
const db = drizzle(client);

async function main() {
	console.log('Memulai seeding database Study Club...');

	const adminPassword = await hash('admin12345');
	const memberPassword = await hash('peserta12345');

	await db
		.insert(users)
		.values([
			{
				nim: 'admin',
				email: 'pendidikan@ukmik.ac.id',
				fullName: 'Koordinator Pendidikan',
				prodi: 'Informatika',
				passwordHash: adminPassword,
				role: 'admin'
			},
			{
				nim: '255410049',
				email: 'rama@student.utdi.ac.id',
				fullName: 'Rama Jiansyah',
				prodi: 'Informatika',
				passwordHash: memberPassword,
				role: 'member'
			}
		])
		.onConflictDoNothing();

	const seededMeetings = await db
		.insert(meetings)
		.values([
			{
				meetingNumber: 1,
				title: 'Setup Ekosistem & Mandor AI',
				description: 'Membangun alur kerja pengembangan web modern dari ideasi hingga publikasi repositori.',
				scheduleText: 'Senin, 15.00 - 17.00 WIB',
				mode: 'offline',
				locationOrLink: 'Lab Komputer 2',
				pdfFileName: 'Slide_Pertemuan_1.pdf',
				pdfTotalPages: 14,
				status: 'active'
			},
			{
				meetingNumber: 2,
				title: 'Rakit Web dengan Antigravity',
				description: 'Menyusun struktur halaman personal landing page menggunakan workflow AI agent.',
				scheduleText: 'Senin, 15.00 - 17.00 WIB',
				mode: 'online',
				locationOrLink: 'https://meet.google.com/contoh-link-sc',
				status: 'upcoming'
			},
			{
				meetingNumber: 3,
				title: 'Styling, Responsivitas & Konten Portofolio',
				description: 'Menyempurnakan tampilan mobile-first dan menyusun narasi proyek.',
				scheduleText: 'Senin, 15.00 - 17.00 WIB',
				mode: 'offline',
				locationOrLink: 'Lab Komputer 2',
				status: 'upcoming'
			},
			{
				meetingNumber: 4,
				title: 'Deploy Vercel & Publish LinkedIn',
				description: 'Publikasi proyek ke domain live dan showcase hasil karya di LinkedIn.',
				scheduleText: 'Senin, 15.00 - 17.00 WIB',
				mode: 'offline',
				locationOrLink: 'Lab Komputer 2',
				status: 'upcoming'
			}
		])
		.onConflictDoNothing()
		.returning();

	if (seededMeetings.length > 0) {
		for (const m of seededMeetings) {
			await db
				.insert(attendanceSessions)
				.values({
					meetingId: m.id,
					isOpen: m.meetingNumber === 1,
					manualCode: `SC-100${m.meetingNumber}`,
					qrSecret: crypto.randomBytes(32).toString('hex'),
					openedAt: m.meetingNumber === 1 ? new Date() : null
				})
				.onConflictDoNothing();
		}

		const meeting1 = seededMeetings.find((m) => m.meetingNumber === 1);
		if (meeting1) {
			await db.insert(tasks).values([
				{
					meetingId: meeting1.id,
					orderIndex: 1,
					title: 'Generate Draft Konten di AI Chat',
					requiresUrl: false
				},
				{
					meetingId: meeting1.id,
					orderIndex: 2,
					title: 'Push Repo Awal ke GitHub',
					requiresUrl: true,
					urlPlaceholder: 'Tempel link repo GitHub...'
				}
			]);
		}
	}

	console.log('Seeding selesai!');
	await client.end();
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
