import { createClient } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import * as schema from './schema';

// Tự nạp .env khi chạy script CLI (tsx src/shared/db/migrate.ts, seed.ts)
if (typeof process.loadEnvFile === 'function') {
  try { process.loadEnvFile(); } catch { /* không có tệp .env */ }
}

export type DB = LibSQLDatabase<typeof schema>;

export function databaseUrl() {
  return process.env.DATABASE_URL || 'file:./.data/wyskil.db';
}

// Kết nối Turso (libsql://...) hoặc file SQLite local (file:./.data/wyskil.db)
export async function connect(): Promise<{ db: DB; migrate: (folder: string) => Promise<void>; close: () => Promise<void> }> {
  const url = databaseUrl();
  const authToken = process.env.TURSO_AUTH_TOKEN || undefined;
  const client = createClient({ url, authToken });
  const db = drizzle(client, { schema });
  return {
    db,
    migrate: (migrationsFolder) => migrate(db, { migrationsFolder }),
    close: async () => { client.close(); },
  };
}
