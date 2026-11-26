import 'server-only';
import * as schema from './schema';
import { connect, type DB } from './connect';

const g = globalThis as unknown as { __wyskilDb?: Promise<DB> };

export function getDb(): Promise<DB> {
  if (!g.__wyskilDb) g.__wyskilDb = connect().then((c) => c.db);
  return g.__wyskilDb;
}

export { schema };
export type { DB };
