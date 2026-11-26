import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCommerceJobs, makeOrderEvents } from './notifications';

const urls = { checkout: (l: string, c: string) => `/${l}/pay/${c}`, library: (l: string) => `/${l}/acc`, pricing: (l: string) => `/${l}/pricing` };
function log() { const keys = new Set<string>(); return { keys, tryMark: async (k: string) => (keys.has(k) ? false : (keys.add(k), true)) }; }

test('email “đã thanh toán” chỉ gửi 1 lần dù sự kiện lặp lại', async () => {
  const sent: string[] = [];
  const ev = makeOrderEvents({
    reader: { orderForMail: async () => ({ code: 'WYS1', email: 'a@b.vn', name: 'An', locale: 'vi', totalVnd: 1000, expiresAt: new Date(), items: [] }) },
    mailer: { send: async (m) => { sent.push(m.subject); return true; } }, log: log(), urls,
  });
  await ev.paid('o1'); await ev.paid('o1');
  assert.equal(sent.length, 1);
});
test('nhắc gia hạn Pro: mỗi mốc 7 ngày / 1 ngày chỉ gửi một lần', async () => {
  const sent: string[] = [];
  const now = new Date('2026-12-01T00:00:00Z');
  const in7 = new Date(now.getTime() + 6.5 * 86_400_000);
  const jobs = makeCommerceJobs({
    orders: { expireStale: async () => 0 },
    memberships: { expiringBetween: async (from, to) => (in7 >= from && in7 < to ? [{ entitlementId: 'e1', email: 'a@b.vn', name: 'An', locale: 'vi', expiresAt: in7 }] : []) },
    mailer: { send: async (m) => { sent.push(m.to); return true; } }, log: log(), urls,
  });
  assert.deepEqual(await jobs.remindMemberships(now), { reminded: 1 });
  assert.deepEqual(await jobs.remindMemberships(now), { reminded: 0 });
});
