/**
 * Kiểm tra câu lệnh CHÈN CÓ ĐIỀU KIỆN của `claimSeat` trên SQLite THẬT (tệp tạm).
 * Đây là phần duy nhất của module dùng SQL viết tay, nên cần chạy thử trực tiếp:
 * cú pháp `INSERT … SELECT … WHERE`, số dòng bị ảnh hưởng, và việc một câu lệnh đơn
 * là nguyên tử nên nhiều người nhận lời mời cùng lúc cũng không vượt `seats_total`.
 *
 * Không chạm tới `.data/wyskil.db` và không gọi mạng.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import * as schema from '@/shared/db/schema';
import { makeTeamsTxRepos } from './organization.repository';

const NOW = new Date('2026-03-01T00:00:00.000Z');
const PLAN = { productId: 'p-pro', resourceType: 'MEMBERSHIP' as const, resourceId: 'p-pro', accessDays: 365 };

async function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'wyskil-teams-'));
  let client: Client;
  try {
    client = createClient({ url: `file:${join(dir, 'test.db').split('\\').join('/')}` });
    await client.execute('select 1');
  } catch {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* bỏ qua */ }
    return null; // môi trường không mở được SQLite dạng tệp → bỏ qua test này
  }
  const db = drizzle(client, { schema });

  await client.execute(`create table organizations (
    id text primary key, name text not null, tax_code text, address text, invoice_email text,
    contact_phone text, owner_user_id text, seats_total integer not null default 0,
    status text not null default 'ACTIVE', note text, created_at integer not null, updated_at integer not null)`);
  await client.execute(`create table entitlements (
    id text primary key, user_id text not null, resource_type text not null, resource_id text not null,
    source text not null default 'ORDER', order_item_id text, organization_id text,
    starts_at integer not null, expires_at integer, revoked_at integer, note text)`);

  const org = (id: string, seats: number, status = 'ACTIVE') => client.execute({
    sql: 'insert into organizations (id, name, seats_total, status, created_at, updated_at) values (?,?,?,?,?,?)',
    args: [id, `Tổ chức ${id}`, seats, status, NOW.getTime(), NOW.getTime()],
  });

  const repos = makeTeamsTxRepos(async () => db as never);
  const claim = (organizationId: string, userId: string) => repos.claimSeat({
    organizationId, userId, plan: PLAN,
    expiresAt: new Date(NOW.getTime() + 365 * 86_400_000), note: 'Ghế B2B: ABC', now: NOW,
  });
  const activeSeats = async (organizationId: string) => repos.seatsUsed(organizationId);
  // Windows còn giữ handle tệp một lúc sau khi đóng → xóa được thì xóa, không thì bỏ qua
  const cleanup = () => {
    client.close();
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* tệp tạm, hệ điều hành tự dọn */ }
  };

  return { client, repos, org, claim, activeSeats, cleanup };
}

test('claimSeat trên SQLite: hết ghế thì chèn 0 dòng, thu hồi xong cấp lại được', async (t) => {
  const ctx = await setup();
  if (!ctx) return t.skip('không mở được SQLite dạng tệp');
  try {
    await ctx.org('org-a', 2);
    assert.equal(await ctx.claim('org-a', 'u1'), true);
    assert.equal(await ctx.claim('org-a', 'u2'), true);
    assert.equal(await ctx.claim('org-a', 'u3'), false, 'hết ghế');
    assert.equal(await ctx.activeSeats('org-a'), 2);

    const row = await ctx.client.execute("select source, organization_id, resource_type, expires_at, note from entitlements where user_id = 'u1'");
    assert.equal(row.rows[0].source, 'B2B');
    assert.equal(row.rows[0].organization_id, 'org-a');
    assert.equal(row.rows[0].resource_type, 'MEMBERSHIP');
    assert.equal(Number(row.rows[0].expires_at), NOW.getTime() + 365 * 86_400_000);

    // thu hồi ghế = đặt revoked_at → ghế trống dùng lại được
    await ctx.client.execute({ sql: "update entitlements set revoked_at = ? where user_id = 'u1'", args: [NOW.getTime()] });
    assert.equal(await ctx.activeSeats('org-a'), 1);
    assert.equal(await ctx.claim('org-a', 'u3'), true);
    assert.equal(await ctx.activeSeats('org-a'), 2);
  } finally { ctx.cleanup(); }
});

test('claimSeat trên SQLite: tổ chức 0 ghế, tạm ngưng, hoặc không tồn tại đều chèn 0 dòng', async (t) => {
  const ctx = await setup();
  if (!ctx) return t.skip('không mở được SQLite dạng tệp');
  try {
    await ctx.org('org-zero', 0);
    await ctx.org('org-sus', 5, 'SUSPENDED');
    assert.equal(await ctx.claim('org-zero', 'u1'), false);
    assert.equal(await ctx.claim('org-sus', 'u2'), false);
    assert.equal(await ctx.claim('org-khong-co', 'u3'), false);
    const all = await ctx.client.execute('select count(*) as n from entitlements');
    assert.equal(Number(all.rows[0].n), 0);
  } finally { ctx.cleanup(); }
});

test('claimSeat trên SQLite: 12 lượt nhận song song, 3 ghế → đúng 3 dòng được chèn', async (t) => {
  const ctx = await setup();
  if (!ctx) return t.skip('không mở được SQLite dạng tệp');
  try {
    await ctx.org('org-a', 3);
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => ctx.claim('org-a', `u${i + 1}`)));
    assert.equal(results.filter(Boolean).length, 3, 'một câu lệnh có điều kiện là nguyên tử');
    assert.equal(await ctx.activeSeats('org-a'), 3);
  } finally { ctx.cleanup(); }
});
