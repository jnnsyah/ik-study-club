import { error, json, redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import {
	SESSION_COOKIE_NAME,
	deleteSessionCookie,
	isSecureRequest,
	setSessionCookie,
	validateSessionToken
} from '#lib/server/auth.ts';

export const handle: Handle = async ({ event, resolve }) => {
	const token = event.cookies.get(SESSION_COOKIE_NAME);

	if (token) {
		const { session, user, extended } = await validateSessionToken(token);
		if (session && user) {
			event.locals.session = session;
			event.locals.user = user;
			if (extended) {
				setSessionCookie(
					event.cookies,
					token,
					session.expiresAt,
					isSecureRequest(event.request, event.url)
				);
			}
		} else {
			deleteSessionCookie(event.cookies);
			event.locals.session = null;
			event.locals.user = null;
		}
	} else {
		event.locals.session = null;
		event.locals.user = null;
	}

	const { pathname } = event.url;
	const isPublicAuthPath = pathname === '/login' || pathname === '/logout';

	if (!event.locals.user && !isPublicAuthPath) {
		if (pathname.startsWith('/api/')) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		const next = `${pathname}${event.url.search}`;
		redirect(303, next && next !== '/' ? `/login?next=${encodeURIComponent(next)}` : '/login');
	}

	if (event.locals.user && pathname.startsWith('/admin') && event.locals.user.role !== 'admin') {
		error(403, 'Anda tidak memiliki akses ke halaman admin.');
	}

	return resolve(event);
};
