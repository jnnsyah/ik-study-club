import { fail } from '@sveltejs/kit';
import { and, asc, desc, eq, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { hashPassword } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import {
	attendances,
	attendanceSessions,
	meetingOverrides,
	meetings,
	tasks,
	taskSubmissions,
	users
} from '#lib/server/db/schema.ts';
import { resolveEffectiveMeetingStatus } from '#lib/server/meeting-status.ts';
import { computeUnlockedMeetingIds } from '#lib/server/unlock.ts';

const DEFAULT_MEMBER_PASSWORD = 'peserta12345';

const memberSchema = z.object({
	nim: z.string().trim().min(3, 'NIM minimal 3 karakter').max(32, 'NIM maksimal 32 karakter'),
	fullName: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(120),
	email: z
		.string()
		.trim()
		.transform((v) => (v === '' ? null : v.toLowerCase()))
		.refine((v) => v === null || z.email().safeParse(v).success, 'Format email tidak valid'),
	prodi: z.string().trim().min(2, 'Jurusan/Prodi wajib dipilih').max(80),
	role: z.enum(['member', 'admin'], { message: 'Role tidak valid' })
});

const idSchema = z.coerce.number().int().positive('ID anggota tidak valid');

function extractFieldErrors(error: z.ZodError): Record<string, string> {
	const fieldErrors: Record<string, string> = {};
	for (const issue of error.issues) {
		const key = String(issue.path[0] ?? 'form');
		if (!fieldErrors[key]) fieldErrors[key] = issue.message;
	}
	return fieldErrors;
}

async function findConflict(nim: string, email: string | null, excludeId?: number) {
	const identityFilter = email
		? or(eq(users.nim, nim), eq(users.email, email))
		: eq(users.nim, nim);

	const whereClause = excludeId
		? and(identityFilter, ne(users.id, excludeId))
		: identityFilter;

	const [existing] = await db
		.select({ id: users.id, nim: users.nim, email: users.email })
		.from(users)
		.where(whereClause)
		.limit(1);

	if (!existing) return null;
	if (existing.nim === nim) return { field: 'nim', message: 'NIM sudah terdaftar' };
	return { field: 'email', message: 'Email sudah terdaftar' };
}

export const load: PageServerLoad = async ({ locals }) => {
	const [
		rawMembers,
		rawMeetings,
		allTasks,
		allSubmissions,
		allSessions,
		allAttendances,
		allOverrides
	] = await Promise.all([
		db
			.select({
				id: users.id,
				nim: users.nim,
				email: users.email,
				fullName: users.fullName,
				prodi: users.prodi,
				role: users.role,
				createdAt: users.createdAt
			})
			.from(users)
			.orderBy(desc(users.role), asc(users.fullName)),
		db.select().from(meetings).orderBy(asc(meetings.meetingNumber)),
		db.select().from(tasks).orderBy(asc(tasks.orderIndex), asc(tasks.id)),
		db.select().from(taskSubmissions),
		db.select().from(attendanceSessions),
		db.select().from(attendances),
		db.select().from(meetingOverrides)
	]);

	const normalizedMeetings = rawMeetings.map((m) => ({
		...m,
		status: resolveEffectiveMeetingStatus(m.scheduleText, m.status)
	}));

	const sessionByMeeting = new Map(allSessions.map((s) => [s.meetingId, s]));
	const totalMeetings = normalizedMeetings.length;
	const totalTasks = allTasks.length;

	const members = rawMembers.map((member) => {
		const memberSubs = allSubmissions.filter((s) => s.userId === member.id);
		const subByTask = new Map(memberSubs.map((s) => [s.taskId, s]));
		const memberAtts = allAttendances.filter((a) => a.userId === member.id);
		const attBySession = new Map(memberAtts.map((a) => [a.attendanceSessionId, a]));
		const memberOverrides = new Set(
			allOverrides.filter((o) => o.userId === member.id).map((o) => o.meetingId)
		);

		const unlockedIds = computeUnlockedMeetingIds(
			normalizedMeetings,
			allTasks,
			memberSubs,
			memberOverrides
		);

		let attendedCount = 0;
		let completedTasksCount = 0;
		let pendingApprovalCount = 0;

		const meetingProgress = normalizedMeetings.map((m) => {
			const session = sessionByMeeting.get(m.id);
			const att = session ? attBySession.get(session.id) : undefined;
			const attendanceStatus = att
				? att.isExcused
					? ('izin' as const)
					: ('hadir' as const)
				: m.status === 'completed'
					? ('alpha' as const)
					: ('belum' as const);

			if (attendanceStatus === 'hadir') attendedCount += 1;

			const mTasks = allTasks
				.filter((t) => t.meetingId === m.id)
				.map((t) => {
					const sub = subByTask.get(t.id);
					const status = sub?.status ?? 'pending';
					const submissionUrl = sub?.submissionUrl ?? null;
					const isApproved = sub?.isApproved ?? false;
					if (status === 'completed') completedTasksCount += 1;
					if (t.requiresUrl && submissionUrl && !isApproved) pendingApprovalCount += 1;
					return {
						id: t.id,
						title: t.title,
						requiresUrl: t.requiresUrl,
						status,
						submissionUrl,
						isApproved
					};
				});

			return {
				meetingId: m.id,
				meetingNumber: m.meetingNumber,
				title: m.title,
				status: m.status,
				attendanceStatus,
				isUnlocked: unlockedIds.has(m.id),
				hasOverride: memberOverrides.has(m.id),
				completedTasks: mTasks.filter((t) => t.status === 'completed').length,
				totalTasks: mTasks.length,
				tasks: mTasks
			};
		});

		return {
			...member,
			attendedCount,
			totalMeetings,
			completedTasksCount,
			totalTasks,
			pendingApprovalCount,
			meetingProgress
		};
	});

	return {
		members,
		currentUserId: locals.user!.id
	};
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'admin') {
			return fail(403, { action: 'create', message: 'Akses ditolak.' });
		}

		const fd = await request.formData();
		const parsed = memberSchema.safeParse({
			nim: fd.get('nim'),
			fullName: fd.get('fullName'),
			email: fd.get('email') ?? '',
			prodi: fd.get('prodi'),
			role: fd.get('role')
		});

		if (!parsed.success) {
			return fail(400, {
				action: 'create',
				message: 'Periksa kembali data anggota.',
				errors: extractFieldErrors(parsed.error)
			});
		}

		const conflict = await findConflict(parsed.data.nim, parsed.data.email);
		if (conflict) {
			return fail(400, {
				action: 'create',
				message: conflict.message,
				errors: { [conflict.field]: conflict.message }
			});
		}

		const passwordHash = await hashPassword(DEFAULT_MEMBER_PASSWORD);
		await db.insert(users).values({
			nim: parsed.data.nim,
			fullName: parsed.data.fullName,
			email: parsed.data.email,
			prodi: parsed.data.prodi,
			role: parsed.data.role,
			passwordHash
		});

		return {
			success: true,
			action: 'create',
			message: `Anggota ditambahkan (password default: ${DEFAULT_MEMBER_PASSWORD}).`
		};
	},

	update: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'admin') {
			return fail(403, { action: 'update', message: 'Akses ditolak.' });
		}

		const fd = await request.formData();
		const idParsed = idSchema.safeParse(fd.get('id'));
		if (!idParsed.success) {
			return fail(400, { action: 'update', message: 'ID anggota tidak valid.' });
		}

		const parsed = memberSchema.safeParse({
			nim: fd.get('nim'),
			fullName: fd.get('fullName'),
			email: fd.get('email') ?? '',
			prodi: fd.get('prodi'),
			role: fd.get('role')
		});

		if (!parsed.success) {
			return fail(400, {
				action: 'update',
				message: 'Periksa kembali data anggota.',
				errors: extractFieldErrors(parsed.error)
			});
		}

		if (idParsed.data === locals.user.id && parsed.data.role !== 'admin') {
			return fail(400, {
				action: 'update',
				message: 'Tidak dapat mengubah role akun sendiri menjadi Peserta.'
			});
		}

		const conflict = await findConflict(parsed.data.nim, parsed.data.email, idParsed.data);
		if (conflict) {
			return fail(400, {
				action: 'update',
				message: conflict.message,
				errors: { [conflict.field]: conflict.message }
			});
		}

		const updated = await db
			.update(users)
			.set({
				nim: parsed.data.nim,
				fullName: parsed.data.fullName,
				email: parsed.data.email,
				prodi: parsed.data.prodi,
				role: parsed.data.role
			})
			.where(eq(users.id, idParsed.data))
			.returning({ id: users.id });

		if (updated.length === 0) {
			return fail(404, { action: 'update', message: 'Anggota tidak ditemukan.' });
		}

		return {
			success: true,
			action: 'update',
			message: 'Data anggota berhasil diperbarui.'
		};
	},

	resetPassword: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'admin') {
			return fail(403, { action: 'resetPassword', message: 'Akses ditolak.' });
		}

		const fd = await request.formData();
		const idParsed = idSchema.safeParse(fd.get('id'));
		if (!idParsed.success) {
			return fail(400, { action: 'resetPassword', message: 'ID anggota tidak valid.' });
		}

		const passwordHash = await hashPassword(DEFAULT_MEMBER_PASSWORD);
		const updated = await db
			.update(users)
			.set({ passwordHash })
			.where(eq(users.id, idParsed.data))
			.returning({ id: users.id });

		if (updated.length === 0) {
			return fail(404, { action: 'resetPassword', message: 'Anggota tidak ditemukan.' });
		}

		return {
			success: true,
			action: 'resetPassword',
			message: `Password direset ke ${DEFAULT_MEMBER_PASSWORD}.`
		};
	},

	delete: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'admin') {
			return fail(403, { action: 'delete', message: 'Akses ditolak.' });
		}

		const fd = await request.formData();
		const idParsed = idSchema.safeParse(fd.get('id'));
		if (!idParsed.success) {
			return fail(400, { action: 'delete', message: 'ID anggota tidak valid.' });
		}

		if (idParsed.data === locals.user.id) {
			return fail(400, { action: 'delete', message: 'Tidak dapat menghapus akun yang sedang login.' });
		}

		const deleted = await db
			.delete(users)
			.where(eq(users.id, idParsed.data))
			.returning({ id: users.id });

		if (deleted.length === 0) {
			return fail(404, { action: 'delete', message: 'Anggota tidak ditemukan.' });
		}

		return {
			success: true,
			action: 'delete',
			message: 'Anggota berhasil dihapus.'
		};
	},

	toggleOverride: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'admin') {
			return fail(403, { action: 'toggleOverride', message: 'Akses ditolak.' });
		}

		const fd = await request.formData();
		const userId = idSchema.safeParse(fd.get('userId'));
		const meetingId = idSchema.safeParse(fd.get('meetingId'));
		const unlock = fd.get('unlock') === 'true';

		if (!userId.success || !meetingId.success) {
			return fail(400, { action: 'toggleOverride', message: 'Parameter tidak valid.' });
		}

		if (unlock) {
			await db
				.insert(meetingOverrides)
				.values({
					userId: userId.data,
					meetingId: meetingId.data,
					unlockedBy: locals.user.id,
					reason: 'Manual unlock oleh Koordinator'
				})
				.onConflictDoNothing();
		} else {
			await db
				.delete(meetingOverrides)
				.where(
					and(
						eq(meetingOverrides.userId, userId.data),
						eq(meetingOverrides.meetingId, meetingId.data)
					)
				);
		}

		return {
			success: true,
			action: 'toggleOverride',
			message: unlock ? 'Akses task pertemuan dibuka manual.' : 'Override manual dicabut.'
		};
	},

	toggleTaskApproval: async ({ request, locals }) => {
		if (!locals.user || locals.user.role !== 'admin') {
			return fail(403, { action: 'toggleTaskApproval', message: 'Akses ditolak.' });
		}

		const fd = await request.formData();
		const userId = idSchema.safeParse(fd.get('userId'));
		const taskId = idSchema.safeParse(fd.get('taskId'));
		const approve = fd.get('approve') === 'true';

		if (!userId.success || !taskId.success) {
			return fail(400, { action: 'toggleTaskApproval', message: 'Parameter tidak valid.' });
		}

		if (approve) {
			await db
				.insert(taskSubmissions)
				.values({
					taskId: taskId.data,
					userId: userId.data,
					status: 'completed',
					isApproved: true,
					updatedAt: new Date()
				})
				.onConflictDoUpdate({
					target: [taskSubmissions.taskId, taskSubmissions.userId],
					set: { status: 'completed', isApproved: true, updatedAt: new Date() }
				});
		} else {
			await db
				.update(taskSubmissions)
				.set({ status: 'on_progress', isApproved: false, updatedAt: new Date() })
				.where(
					and(
						eq(taskSubmissions.taskId, taskId.data),
						eq(taskSubmissions.userId, userId.data)
					)
				);
		}

		return {
			success: true,
			action: 'toggleTaskApproval',
			message: approve ? 'Task disetujui (Acc).' : 'Persetujuan task dibatalkan.'
		};
	}
};
