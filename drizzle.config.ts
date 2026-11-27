import { defineConfig } from 'drizzle-kit';

const url = process.env.DATABASE_URL || 'file:./.data/wyskil.db';
const authToken = process.env.TURSO_AUTH_TOKEN || undefined;

export default defineConfig({
  schema: './src/shared/db/schema.ts',
  out: './drizzle',
  dialect: url.startsWith('file:') ? 'sqlite' : 'turso',
  dbCredentials: authToken ? { url, authToken } : { url },
});
