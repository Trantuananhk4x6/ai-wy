import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSepayProcessor } from './sepay.processor';
import type { PayableOrder, PaymentRecordInput, PaymentRepos } from './ports';

/** Bộ giả lập trong bộ nhớ – test nghiệp vụ thanh toán không cần database */
function fakes() {
  const orders = new Map<string, PayableOrder>([['WYS00000001', { id: 'o1', code: 'WYS00000001', status: 'PENDING', totalVnd: 49000, paidVnd: 0, expiresAt: new Date(Date.now() + 60_000) }]]);
  const events = new Map<string, boolean>();
  const payments: PaymentRecordInput[] = [];
  const fulfilled: string[] = [];
  const notes: string[] = [];
  const repos: PaymentRepos = {
    orders: {
      async findByCode(c) { return orders.get(c) ?? null; },
      async setPartial(id, paid) { for (const o of orders.values()) if (o.id === id) Object.assign(o, { status: 'PARTIAL', paidVnd: paid }); },
    },
    payments: {
      async findEvent(_p, id) { return events.has(id) ? { verdict: events.get(id)! } : null; },
      async recordEvent(_p, id, v) { events.set(id, v); },
      async savePayment(p) { payments.push(p); },
    },
    async fulfill(id, paid) {
      for (const o of orders.values()) if (o.id === id && o.status !== 'PAID') { Object.assign(o, { status: 'PAID', paidVnd: paid }); fulfilled.push(id); return true; }
      return false;
    },
  };
  const process = makeSepayProcessor({ events: repos.payments, uow: (fn) => fn(repos), notifier: { notify: async (t) => { notes.push(t); } }, expectedAccount: () => '0000000000' });
  return { process, orders, payments, fulfilled, notes };
}
const tx = (id: number, amount: number, extra: object = {}) => ({ id, gateway: 'MB', transactionDate: '2026-11-26 10:00:00', accountNumber: '0000000000', code: 'WYS00000001', content: 'WYS00000001', transferType: 'in' as const, transferAmount: amount, ...extra });

test('đủ tiền → PAID, cấp quyền đúng 1 lần dù SePay gửi lại', async () => {
  const f = fakes();
  assert.equal(await f.process(tx(1, 49000)), true);
  assert.equal(await f.process(tx(1, 49000)), true); // gửi lại
  assert.deepEqual(f.fulfilled, ['o1']);
  assert.equal(f.payments.length, 1);
});
test('chuyển thiếu rồi chuyển nốt → PARTIAL rồi PAID', async () => {
  const f = fakes();
  assert.equal(await f.process(tx(2, 40000)), false);
  assert.equal(f.orders.get('WYS00000001')!.status, 'PARTIAL');
  assert.equal(await f.process(tx(3, 9000)), true);
  assert.equal(f.orders.get('WYS00000001')!.status, 'PAID');
});
test('không có mã / sai tài khoản / tiền ra → không cấp quyền, lưu để người xử lý', async () => {
  const f = fakes();
  assert.equal(await f.process(tx(4, 49000, { code: null })), false);
  assert.equal(await f.process(tx(5, 49000, { accountNumber: '999' })), false);
  assert.equal(await f.process(tx(6, 49000, { transferType: 'out' })), false);
  assert.deepEqual(f.fulfilled, []);
  assert.deepEqual(f.payments.map((p) => p.note), ['NO_CODE', 'WRONG_ACCOUNT', 'NOT_INCOMING']);
  assert.equal(f.payments[0].accountNumber, '****0000');
});
test('đơn hết hạn → không tự cấp quyền', async () => {
  const f = fakes();
  f.orders.get('WYS00000001')!.expiresAt = new Date(0);
  assert.equal(await f.process(tx(7, 49000)), false);
  assert.equal(f.payments[0].note, 'EXPIRED');
});
