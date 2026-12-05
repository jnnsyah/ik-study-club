import crypto from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { hash, verify } from '@node-rs/argon2';
import { eq } from 'drizzle-orm';
import { db } from './db/index.ts';
import { sessions, users } from './db/schema.ts';

export const SESSION_COOKIE_NAME = 'sc_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 hari

const LOGIN_WINDOW_MS = 1000 * 60 * 5; // 5 menit
const LOGIN_MAX_ATTEMPTS = 10;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function hashSessionToken(token: string): string {
	return crypto.createHash('sha256').update(token).digest('hex');
}

export function isSecureRequest(request: Request, url: URL): boolean {
	if (url.protocol === 'https:') return true;
	const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
	return proto === 'https';
}

export function checkLoginRateLimit(key: string): boolean {
	const now = Date.now();
	const entry = loginAttempts.get(key);
	if (!entry) return true;
	if (now >= entry.resetAt) {
		loginAttempts.delete(key);
		return true;
	}
	return entry.count < LOGIN_MAX_ATTEMPTS;
}

export function recordLoginFailure(key: string): void {
	const now = Date.now();
	if (loginAttempts.size > 1000) {
		for (const [k, v] of loginAttempts) {
			if (now >= v.resetAt) loginAttempts.delete(k);
		}
	}
	const entry = loginAttempts.get(key);
	if (!entry || now >= entry.resetAt) {
		loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
	} else {
		entry.count += 1;
	}
}

export function clearLoginRateLimit(key: string): void {
	loginAttempts.delete(key);
}

export async function hashPassword(password: string): Promise<string> {
	return hash(password);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
	try {
		return await verify(passwordHash, password);
	} catch {
		return false;
	}
}

export async function createSession(userId: number): Promise<{ token: string; expiresAt: Date }> {
	const token = crypto.randomBytes(32).toString('base64url');
	const sessionId = hashSessionToken(token);
	const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

	await db.insert(sessions).values({
		id: sessionId,
		userId,
		expiresAt
	});

	return { token, expiresAt };
}

export async function validateSessionToken(token: string): Promise<{
	session: App.Locals['session'];
	user: App.Locals['user'];
	extended: boolean;
}> {
	const sessionId = hashSessionToken(token);

	const [row] = await db
		.select({
			sessionId: sessions.id,
			expiresAt: sessions.expiresAt,
			user: {
				id: users.id,
				nim: users.nim,
				email: users.email,
				fullName: users.fullName,
				prodi: users.prodi,
				role: users.role
			}
		})
		.from(sessions)
		.innerJoin(users, eq(sessions.userId, users.id))
		.where(eq(sessions.id, sessionId))
		.limit(1);

	if (!row) {
		return { session: null, user: null, extended: false };
	}

	const now = Date.now();
	if (now >= row.expiresAt.getTime()) {
		await db.delete(sessions).where(eq(sessions.id, sessionId));
		return { session: null, user: null, extended: false };
	}

	let expiresAt = row.expiresAt;
	let extended = false;

	if (now >= expiresAt.getTime() - SESSION_TTL_MS / 2) {
		expiresAt = new Date(now + SESSION_TTL_MS);
		await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, sessionId));
		extended = true;
	}

	return {
		session: { id: row.sessionId, expiresAt },
		user: row.user,
		extended
	};
}

export async function invalidateSession(sessionId: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export function setSessionCookie(
	cookies: Cookies,
	token: string,
	expiresAt: Date,
	isHttps: boolean
): void {
	cookies.set(SESSION_COOKIE_NAME, token, {
		httpOnly: true,
		sameSite: 'lax',
		secure: isHttps,
		path: '/',
		expires: expiresAt
	});
}

export function deleteSessionCookie(cookies: Cookies): void {
	cookies.delete(SESSION_COOKIE_NAME, { path: '/' });
}
