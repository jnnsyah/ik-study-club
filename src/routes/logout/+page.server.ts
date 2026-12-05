import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { deleteSessionCookie, invalidateSession } from '#lib/server/auth.ts';

export const load: PageServerLoad = async ({ locals }) => {
	redirect(303, locals.user ? (locals.user.role === 'admin' ? '/admin' : '/') : '/login');
};

export const actions: Actions = {
	default: async ({ locals, cookies }) => {
		if (locals.session) {
			await invalidateSession(locals.session.id);
		}
		deleteSessionCookie(cookies);
		redirect(303, '/login');
	}
};
