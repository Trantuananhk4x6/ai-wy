import { mkdirSync } from 'node:fs';
import { connect, databaseUrl } from './connect';

async function main() {
  const url = databaseUrl();
  if (url.startsWith('pglite:')) mkdirSync(url.slice(7), { recursive: true });
  const { migrate, close } = await connect();
  await migrate('./drizzle');
  await close();
  console.log('✓ Đã tạo/cập nhật cấu trúc cơ sở dữ liệu');
}
main().catch((e) => { console.error(e); process.exit(1); });
