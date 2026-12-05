import test from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';
import {
	checkLoginRateLimit,
	clearLoginRateLimit,
	createSession,
	hashPassword,
	invalidateSession,
	isSecureRequest,
	recordLoginFailure,
	validateSessionToken,
	verifyPassword
} from './auth.ts';
import { db } from './db/index.ts';
import { users } from './db/schema.ts';

test('hashPassword dan verifyPassword memvalidasi password dengan benar', async () => {
	const hashed = await hashPassword('rahasia123');
	assert.equal(await verifyPassword(hashed, 'rahasia123'), true);
	assert.equal(await verifyPassword(hashed, 'salah'), false);
	assert.equal(await verifyPassword('invalid-hash', 'rahasia123'), false);
});

test('isSecureRequest mendeteksi HTTPS langsung dan via x-forwarded-proto', () => {
	const httpReq = new Request('http://localhost/login');
	assert.equal(isSecureRequest(httpReq, new URL('http://localhost/login')), false);
	assert.equal(isSecureRequest(httpReq, new URL('https://portal.example/login')), true);

	const proxyReq = new Request('http://localhost/login', {
		headers: { 'x-forwarded-proto': 'https, http' }
	});
	assert.equal(isSecureRequest(proxyReq, new URL('http://localhost/login')), true);
});

test('rate limiter memblokir setelah 10 percobaan gagal dan reset saat clear', () => {
	const key = 'test-ip-rate-limit';
	clearLoginRateLimit(key);

	for (let i = 0; i < 10; i++) {
		assert.equal(checkLoginRateLimit(key), true);
		recordLoginFailure(key);
	}
	assert.equal(checkLoginRateLimit(key), false);

	clearLoginRateLimit(key);
	assert.equal(checkLoginRateLimit(key), true);
});

test('createSession, validateSessionToken, dan invalidateSession bekerja end-to-end', async () => {
	const [admin] = await db.select().from(users).where(eq(users.nim, 'admin')).limit(1);
	assert.ok(admin, 'User seed admin harus ada di database');

	const { token } = await createSession(admin.id);
	assert.ok(token.length >= 32);

	const validated = await validateSessionToken(token);
	assert.ok(validated.session);
	assert.equal(validated.user?.nim, 'admin');
	assert.equal(validated.user?.role, 'admin');

	await invalidateSession(validated.session.id);

	const afterLogout = await validateSessionToken(token);
	assert.equal(afterLogout.session, null);
	assert.equal(afterLogout.user, null);
});
