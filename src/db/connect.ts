import * as schema from './schema';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

export function databaseUrl() {
  return process.env.DATABASE_URL || 'pglite:./.data/pglite';
}

// Trả về db và hàm migrate tương ứng với loại kết nối
export async function connect(): Promise<{ db: DB; migrate: (folder: string) => Promise<void>; close: () => Promise<void> }> {
  const url = databaseUrl();
  if (url.startsWith('pglite:')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    const client = new PGlite(url.slice('pglite:'.length));
    const db = drizzle(client, { schema });
    return {
      db: db as unknown as DB,
      migrate: (f) => migrate(db, { migrationsFolder: f }),
      close: () => client.close(),
    };
  }
  const { Pool } = await import('pg');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const { migrate } = await import('drizzle-orm/node-postgres/migrator');
  const pool = new Pool({ connectionString: url, max: 10 });
  const db = drizzle(pool, { schema });
  return {
    db: db as unknown as DB,
    migrate: (f) => migrate(db, { migrationsFolder: f }),
    close: () => pool.end(),
  };
}
