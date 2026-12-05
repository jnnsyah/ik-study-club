import { fail } from '@sveltejs/kit';
import { and, asc, desc, eq, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { hashPassword } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { users } from '#lib/server/db/schema.ts';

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
	const members = await db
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
		.orderBy(desc(users.role), asc(users.fullName));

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
				message: 'Tidak dapat mengubah role akun sendiri menjadi CA.'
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
	}
};
