import { connect, type DB } from './connect';

const g = globalThis as unknown as { __wyskilDb?: Promise<DB> };

/** Kết nối dùng chung toàn ứng dụng (một instance mỗi tiến trình) */
export function getDb(): Promise<DB> {
  if (!g.__wyskilDb) g.__wyskilDb = connect().then((c) => c.db);
  return g.__wyskilDb;
}

export type DbProvider = () => Promise<DB>;

/** Chạy hàm trong một transaction; repository tạo từ `tx` sẽ cùng commit/rollback */
export async function transaction<T>(fn: (tx: DB) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => fn(tx as unknown as DB));
}

export type { DB };
