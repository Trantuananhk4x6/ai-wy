import { defineConfig } from 'drizzle-kit';

const url = process.env.DATABASE_URL || 'pglite:./.data/pglite';

export default defineConfig({
  schema: './src/shared/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  ...(url.startsWith('pglite:')
    ? { driver: 'pglite' as const, dbCredentials: { url: url.slice(7) } }
    : { dbCredentials: { url } }),
});
