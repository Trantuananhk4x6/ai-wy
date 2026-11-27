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

test('orderEvents.paid chạy Drive delivery trước khi gửi email và vẫn gửi email nếu Drive lỗi', async () => {
  const sentHtml: string[] = [];
  const evOk = makeOrderEvents({
    reader: { orderForMail: async () => ({ code: 'WYS2', email: 'a@b.vn', name: 'An', locale: 'vi', totalVnd: 1000, expiresAt: new Date(), items: [] }) },
    mailer: { send: async (m) => { sentHtml.push(m.html); return true; } },
    log: log(),
    urls,
    drive: {
      deliverForOrder: async () => [{ title: 'Tài liệu A', fileName: 'a.pdf', url: 'https://drive.google.com/file/d/1234567890ab/view', status: 'GRANTED' }],
    },
  });
  await evOk.paid('o2');
  assert.equal(sentHtml.length, 1);
  assert.match(sentHtml[0]!, /Tài liệu A/);

  const sentOnError: string[] = [];
  const evErr = makeOrderEvents({
    reader: { orderForMail: async () => ({ code: 'WYS3', email: 'a@b.vn', name: 'An', locale: 'vi', totalVnd: 1000, expiresAt: new Date(), items: [] }) },
    mailer: { send: async (m) => { sentOnError.push(m.subject); return true; } },
    log: log(),
    urls,
    drive: {
      deliverForOrder: async () => { throw new Error('drive down'); },
    },
  });
  await evErr.paid('o3');
  assert.equal(sentOnError.length, 1);
});

test('commerceJobs.retryDriveGrants gọi drive.retryFailed(50)', async () => {
  let receivedLimit = 0;
  const jobs = makeCommerceJobs({
    orders: { expireStale: async () => 0 },
    memberships: { expiringBetween: async () => [] },
    mailer: { send: async () => true },
    log: log(),
    urls,
    drive: {
      deliverForOrder: async () => [],
      retryFailed: async (limit = 50) => {
        receivedLimit = limit;
        return { retried: 2, granted: 1, failed: 1 };
      },
    },
  });
  assert.deepEqual(await jobs.retryDriveGrants(), { retried: 2, granted: 1, failed: 1 });
  assert.equal(receivedLimit, 50);
});
