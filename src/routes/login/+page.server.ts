import { fail, redirect } from '@sveltejs/kit';
import { eq, or } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { loginSchema } from '#lib/schemas/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { users } from '#lib/server/db/schema.ts';
import {
	checkLoginRateLimit,
	clearLoginRateLimit,
	createSession,
	isSecureRequest,
	recordLoginFailure,
	setSessionCookie,
	verifyPassword
} from '#lib/server/auth.ts';

function getHomePath(role: 'member' | 'admin'): string {
	return role === 'admin' ? '/admin' : '/';
}

function resolveNextPath(url: URL, role: 'member' | 'admin'): string {
	const next = url.searchParams.get('next');
	if (next && next.startsWith('/') && !next.startsWith('//')) {
		return next;
	}
	return getHomePath(role);
}

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.user) {
		redirect(303, resolveNextPath(url, locals.user.role));
	}
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const clientIp = getClientAddress();
		const formData = await request.formData();
		const raw = {
			identifier: String(formData.get('identifier') ?? ''),
			password: String(formData.get('password') ?? '')
		};

		if (!checkLoginRateLimit(clientIp)) {
			return fail(429, {
				identifier: raw.identifier.trim(),
				message: 'Terlalu banyak percobaan login. Coba lagi dalam beberapa menit.'
			});
		}

		const parsed = loginSchema.safeParse(raw);
		if (!parsed.success) {
			const fieldErrors = parsed.error.flatten().fieldErrors;
			return fail(400, {
				identifier: raw.identifier.trim(),
				errors: {
					identifier: fieldErrors.identifier?.[0],
					password: fieldErrors.password?.[0]
				}
			});
		}

		const { identifier, password } = parsed.data;
		const normalizedEmail = identifier.toLowerCase();

		const [user] = await db
			.select()
			.from(users)
			.where(or(eq(users.nim, identifier), eq(users.email, normalizedEmail)))
			.limit(1);

		if (!user || !(await verifyPassword(user.passwordHash, password))) {
			recordLoginFailure(clientIp);
			return fail(400, {
				identifier,
				message: 'NIM/email atau password salah.'
			});
		}

		clearLoginRateLimit(clientIp);
		const { token, expiresAt } = await createSession(user.id);
		setSessionCookie(cookies, token, expiresAt, isSecureRequest(request, url));

		redirect(303, resolveNextPath(url, user.role));
	}
};
