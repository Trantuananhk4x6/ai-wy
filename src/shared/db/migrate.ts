import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { connect, databaseUrl } from './connect';

async function main() {
  const url = databaseUrl();
  if (url.startsWith('file:')) mkdirSync(dirname(url.slice('file:'.length)), { recursive: true });
  const { migrate, close } = await connect();
  await migrate('./drizzle');
  await close();
  console.log('✓ Đã tạo/cập nhật cấu trúc cơ sở dữ liệu (Turso / libSQL)');
}
main().catch((e) => { console.error(e); process.exit(1); });
