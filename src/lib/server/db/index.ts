import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';

let _db: PostgresJsDatabase<typeof schema> | undefined;

function getDb(): PostgresJsDatabase<typeof schema> {
	if (!_db) {
		if (!process.env.DATABASE_URL) {
			try {
				process.loadEnvFile?.();
			} catch {
				// Abaikan jika file .env tidak ada (mis. di production)
			}
		}
		const connectionString = process.env.DATABASE_URL;
		if (!connectionString) {
			throw new Error('DATABASE_URL belum diatur di environment variables.');
		}
		const client = postgres(connectionString, {
			max: 10,
			idle_timeout: 20,
			connect_timeout: 10
		});
		_db = drizzle(client, { schema });
	}
	return _db;
}

export const db = new Proxy({} as PostgresJsDatabase<typeof schema>, {
	get(_target, prop) {
		const instance = getDb();
		const value = Reflect.get(instance, prop, instance);
		return typeof value === 'function' ? value.bind(instance) : value;
	}
});
