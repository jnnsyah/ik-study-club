import crypto from 'node:crypto';
import { fail } from '@sveltejs/kit';
import { asc, eq, max } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { attendanceSessions, meetings, tasks } from '#lib/server/db/schema.ts';
import { deleteMeetingPdf, saveMeetingPdf } from '#lib/server/storage.ts';

const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;
const SHORT_MONTHS = [
	'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
	'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
] as const;

const idSchema = z.coerce.number().int().positive();

const updateMeetingSchema = z.object({
	id: idSchema,
	title: z.string().trim().min(2, 'Judul pertemuan wajib diisi').max(200),
	description: z.string().trim().max(1000).optional(),
	scheduleDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal pertemuan wajib dipilih'),
	startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Jam mulai tidak valid'),
	endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Jam selesai tidak valid'),
	mode: z.enum(['offline', 'online']),
	locationOrLink: z.string().trim().min(2, 'Lokasi atau link wajib diisi').max(500)
});

const taskSchema = z.object({
	title: z.string().trim().min(2, 'Judul task wajib diisi').max(200),
	requiresUrl: z.boolean()
});

function formatScheduleText(dateIso: string, startTime: string, endTime: string): string {
	const [y, m, d] = dateIso.split('-').map(Number);
	const dt = new Date(y, m - 1, d);
	return `${SHORT_DAYS[dt.getDay()]}, ${dt.getDate()} ${SHORT_MONTHS[dt.getMonth()]} ${dt.getFullYear()} • ${startTime} – ${endTime} WIB`;
}

function parseScheduleText(
	text: string
): { date: string; startTime: string; endTime: string } | null {
	const match = text.match(
		/(\d{1,2})\s+(Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des)\s+(\d{4}).*?(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})/
	);
	if (!match) return null;
	const day = match[1].padStart(2, '0');
	const monthIdx = SHORT_MONTHS.indexOf(match[2] as (typeof SHORT_MONTHS)[number]);
	if (monthIdx === -1) return null;
	const month = String(monthIdx + 1).padStart(2, '0');
	return {
		date: `${match[3]}-${month}-${day}`,
		startTime: match[4],
		endTime: match[5]
	};
}

function computeMeetingStatus(
	dateIso: string,
	startTime: string,
	endTime: string
): 'upcoming' | 'active' | 'completed' {
	const now = Date.now();
	const start = new Date(`${dateIso}T${startTime}:00+07:00`).getTime();
	const end = new Date(`${dateIso}T${endTime}:00+07:00`).getTime();
	if (now < start) return 'upcoming';
	if (now > end) return 'completed';
	return 'active';
}

function nextWeekWibIso(): string {
	const wib = new Date(Date.now() + 7 * 60 * 60 * 1000 + 7 * 24 * 60 * 60 * 1000);
	return wib.toISOString().slice(0, 10);
}

function requireAdmin(locals: App.Locals) {
	if (!locals.user || locals.user.role !== 'admin') {
		return fail(403, { message: 'Akses ditolak.' });
	}
	return null;
}

export const load: PageServerLoad = async () => {
	const [allMeetings, allTasks] = await Promise.all([
		db.select().from(meetings).orderBy(asc(meetings.meetingNumber)),
		db.select().from(tasks).orderBy(asc(tasks.orderIndex), asc(tasks.id))
	]);

	const enrichedMeetings = allMeetings.map((m) => {
		const parsed = parseScheduleText(m.scheduleText);
		const autoStatus = parsed
			? computeMeetingStatus(parsed.date, parsed.startTime, parsed.endTime)
			: m.status;
		return {
			...m,
			status: autoStatus,
			scheduleDate: parsed?.date ?? '',
			startTime: parsed?.startTime ?? '15:00',
			endTime: parsed?.endTime ?? '17:00'
		};
	});

	return {
		meetings: enrichedMeetings,
		tasks: allTasks
	};
};

export const actions: Actions = {
	createMeeting: async ({ locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const [row] = await db.select({ maxNum: max(meetings.meetingNumber) }).from(meetings);
		const nextNumber = (row?.maxNum ?? 0) + 1;
		const defaultDate = nextWeekWibIso();
		const scheduleText = formatScheduleText(defaultDate, '15:00', '17:00');
		const status = computeMeetingStatus(defaultDate, '15:00', '17:00');

		const [created] = await db
			.insert(meetings)
			.values({
				meetingNumber: nextNumber,
				title: `Pertemuan ${nextNumber}`,
				description: '',
				scheduleText,
				mode: 'offline',
				locationOrLink: 'Lab Komputer 2',
				status
			})
			.returning();

		await db.insert(attendanceSessions).values({
			meetingId: created.id,
			isOpen: false,
			manualCode: `SC-${1000 + nextNumber}`,
			qrSecret: crypto.randomBytes(32).toString('hex')
		});

		return {
			success: true,
			action: 'createMeeting',
			createdMeetingId: created.id,
			message: `Pertemuan ${nextNumber} ditambahkan.`
		};
	},

	updateMeeting: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const parsed = updateMeetingSchema.safeParse({
			id: fd.get('id'),
			title: fd.get('title'),
			description: fd.get('description') ?? '',
			scheduleDate: fd.get('scheduleDate'),
			startTime: fd.get('startTime'),
			endTime: fd.get('endTime'),
			mode: fd.get('mode'),
			locationOrLink: fd.get('locationOrLink')
		});

		if (!parsed.success) {
			return fail(400, {
				action: 'updateMeeting',
				message: parsed.error.issues[0]?.message ?? 'Periksa input pertemuan.'
			});
		}

		if (parsed.data.endTime <= parsed.data.startTime) {
			return fail(400, {
				action: 'updateMeeting',
				message: 'Jam selesai harus lebih besar dari jam mulai.'
			});
		}

		const [existing] = await db
			.select({
				id: meetings.id,
				meetingNumber: meetings.meetingNumber,
				pdfFileName: meetings.pdfFileName,
				pdfStoragePath: meetings.pdfStoragePath
			})
			.from(meetings)
			.where(eq(meetings.id, parsed.data.id))
			.limit(1);

		if (!existing) {
			return fail(404, { action: 'updateMeeting', message: 'Pertemuan tidak ditemukan.' });
		}

		let pdfFileName = existing.pdfFileName;
		let pdfStoragePath = existing.pdfStoragePath;
		const pdfFile = fd.get('pdfFile');

		if (pdfFile instanceof File && pdfFile.size > 0) {
			try {
				const saved = await saveMeetingPdf(existing.meetingNumber, pdfFile);
				await deleteMeetingPdf(existing.pdfStoragePath);
				pdfFileName = saved.fileName;
				pdfStoragePath = saved.storagePath;
			} catch (err) {
				return fail(400, {
					action: 'updateMeeting',
					message: err instanceof Error ? err.message : 'Gagal mengunggah PDF.'
				});
			}
		}

		const scheduleText = formatScheduleText(
			parsed.data.scheduleDate,
			parsed.data.startTime,
			parsed.data.endTime
		);
		const status = computeMeetingStatus(
			parsed.data.scheduleDate,
			parsed.data.startTime,
			parsed.data.endTime
		);

		await db
			.update(meetings)
			.set({
				title: parsed.data.title,
				description: parsed.data.description || null,
				scheduleText,
				mode: parsed.data.mode,
				locationOrLink: parsed.data.locationOrLink,
				status,
				pdfFileName,
				pdfStoragePath
			})
			.where(eq(meetings.id, parsed.data.id));

		return {
			success: true,
			action: 'updateMeeting',
			message: 'Detail pertemuan disimpan.'
		};
	},

	deleteMeeting: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const idParsed = idSchema.safeParse(fd.get('id'));
		if (!idParsed.success) {
			return fail(400, { action: 'deleteMeeting', message: 'ID pertemuan tidak valid.' });
		}

		const [deleted] = await db
			.delete(meetings)
			.where(eq(meetings.id, idParsed.data))
			.returning({ id: meetings.id, pdfStoragePath: meetings.pdfStoragePath });

		if (!deleted) {
			return fail(404, { action: 'deleteMeeting', message: 'Pertemuan tidak ditemukan.' });
		}

		await deleteMeetingPdf(deleted.pdfStoragePath);

		return {
			success: true,
			action: 'deleteMeeting',
			message: 'Pertemuan dihapus.'
		};
	},

	removePdf: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const idParsed = idSchema.safeParse(fd.get('id'));
		if (!idParsed.success) {
			return fail(400, { action: 'removePdf', message: 'ID pertemuan tidak valid.' });
		}

		const [existing] = await db
			.select({ id: meetings.id, pdfStoragePath: meetings.pdfStoragePath })
			.from(meetings)
			.where(eq(meetings.id, idParsed.data))
			.limit(1);

		if (!existing) {
			return fail(404, { action: 'removePdf', message: 'Pertemuan tidak ditemukan.' });
		}

		await deleteMeetingPdf(existing.pdfStoragePath);
		await db
			.update(meetings)
			.set({ pdfFileName: null, pdfStoragePath: null })
			.where(eq(meetings.id, existing.id));

		return {
			success: true,
			action: 'removePdf',
			message: 'Slide PDF dihapus.'
		};
	},

	createTask: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const meetingIdParsed = idSchema.safeParse(fd.get('meetingId'));
		const parsed = taskSchema.safeParse({
			title: fd.get('title'),
			requiresUrl: fd.get('requiresUrl') === 'true'
		});

		if (!meetingIdParsed.success || !parsed.success) {
			return fail(400, {
				action: 'createTask',
				message: parsed.success ? 'ID pertemuan tidak valid.' : parsed.error.issues[0]?.message
			});
		}

		const [row] = await db
			.select({ maxOrder: max(tasks.orderIndex) })
			.from(tasks)
			.where(eq(tasks.meetingId, meetingIdParsed.data));

		await db.insert(tasks).values({
			meetingId: meetingIdParsed.data,
			orderIndex: (row?.maxOrder ?? 0) + 1,
			title: parsed.data.title,
			requiresUrl: parsed.data.requiresUrl
		});

		return { success: true, action: 'createTask', message: 'Task ditambahkan.' };
	},

	updateTask: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const idParsed = idSchema.safeParse(fd.get('id'));
		const parsed = taskSchema.safeParse({
			title: fd.get('title'),
			requiresUrl: fd.get('requiresUrl') === 'true'
		});

		if (!idParsed.success || !parsed.success) {
			return fail(400, {
				action: 'updateTask',
				message: parsed.success ? 'ID task tidak valid.' : parsed.error.issues[0]?.message
			});
		}

		const updated = await db
			.update(tasks)
			.set({ title: parsed.data.title, requiresUrl: parsed.data.requiresUrl })
			.where(eq(tasks.id, idParsed.data))
			.returning({ id: tasks.id });

		if (updated.length === 0) {
			return fail(404, { action: 'updateTask', message: 'Task tidak ditemukan.' });
		}

		return { success: true, action: 'updateTask', message: 'Task diperbarui.' };
	},

	deleteTask: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const idParsed = idSchema.safeParse(fd.get('id'));
		if (!idParsed.success) {
			return fail(400, { action: 'deleteTask', message: 'ID task tidak valid.' });
		}

		await db.delete(tasks).where(eq(tasks.id, idParsed.data));
		return { success: true, action: 'deleteTask', message: 'Task dihapus.' };
	},

	reorderTasks: async ({ request, locals }) => {
		const denied = requireAdmin(locals);
		if (denied) return denied;

		const fd = await request.formData();
		const rawOrder = fd.get('order');
		let ids: number[] = [];
		try {
			ids = z.array(z.number().int().positive()).parse(JSON.parse(String(rawOrder ?? '[]')));
		} catch {
			return fail(400, { action: 'reorderTasks', message: 'Urutan task tidak valid.' });
		}

		await db.transaction(async (tx) => {
			for (let i = 0; i < ids.length; i++) {
				await tx.update(tasks).set({ orderIndex: i + 1 }).where(eq(tasks.id, ids[i]));
			}
		});

		return { success: true, action: 'reorderTasks' };
	}
};
