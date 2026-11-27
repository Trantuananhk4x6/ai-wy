import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SepayApiTransaction } from '../domain/reconciliation';
import { makeReconciliationService } from './reconciliation.service';
import { applySepayTransaction, makeSepayProcessor } from './sepay.processor';
import type { PayableOrder, PaymentRecordInput, PaymentRepos, ReconciliationFinishInput } from './ports';

/** Bộ giả lập trong bộ nhớ – test đối soát không cần database lẫn mạng */
function fakes(api: SepayApiTransaction[][]) {
  const orders = new Map<string, PayableOrder>([
    ['WYS00000001', { id: 'o1', code: 'WYS00000001', status: 'PENDING', totalVnd: 49000, paidVnd: 0, expiresAt: new Date(Date.now() + 60_000) }],
  ]);
  const events = new Map<string, boolean>();
  const payments: PaymentRecordInput[] = [];
  const fulfilled: string[] = [];
  const paidEvents: string[] = [];
  const notes: string[] = [];
  const runs: ({ id: string; fromCursor: string | null } & Partial<ReconciliationFinishInput>)[] = [];
  let pages = [...api];
  let calls = 0;

  const repos: PaymentRepos = {
    orders: {
      async findByCode(c) { return orders.get(c) ?? null; },
      async setPartial(id, paid) { for (const o of orders.values()) if (o.id === id) Object.assign(o, { status: 'PARTIAL', paidVnd: paid }); },
    },
    payments: {
      async findEvent(_p, id) { return events.has(id) ? { verdict: events.get(id)! } : null; },
      async recordEvent(_p, id, v) { events.set(id, v); },
      async savePayment(p) {
        if (payments.some((x) => x.providerTxnId === p.providerTxnId)) return; // unique provider_txn_id
        payments.push(p);
      },
    },
    async fulfill(id, paid) {
      for (const o of orders.values()) if (o.id === id && o.status !== 'PAID') { Object.assign(o, { status: 'PAID', paidVnd: paid }); fulfilled.push(id); return true; }
      return false;
    },
  };

  const deps = { events: repos.payments, uow: <T>(fn: (r: PaymentRepos) => Promise<T>) => fn(repos), expectedAccount: () => '0000000000' };

  const service = makeReconciliationService({
    api: {
      async listTransactions({ sinceId }) {
        calls++;
        const batch = pages.shift() ?? [];
        return sinceId ? batch.filter((t) => Number(t.id) > Number(sinceId)) : batch;
      },
    },
    runs: {
      async lastCursor() { return [...runs].reverse().find((r) => r.toCursor)?.toCursor ?? null; },
      async start(fromCursor) { const id = `r${runs.length + 1}`; runs.push({ id, fromCursor }); return id; },
      async finish(id, r) { Object.assign(runs.find((x) => x.id === id)!, r); },
    },
    apply: (p) => applySepayTransaction(deps, p),
    notifier: { notify: async (t) => { notes.push(t); } },
    onPaid: async (id) => { paidEvents.push(id); },
    pageSize: 2,
  });

  const webhook = makeSepayProcessor({ ...deps, notifier: { notify: async () => {} } });
  return { service, webhook, orders, payments, fulfilled, paidEvents, notes, runs, refill: (p: SepayApiTransaction[][]) => { pages = [...p]; }, apiCalls: () => calls };
}

const txn = (id: number, amountIn: number, over: Partial<SepayApiTransaction> = {}): SepayApiTransaction => ({
  id: String(id), transactionDate: '2026-11-26 10:00:00', accountNumber: '0000000000', subAccount: null,
  code: 'WYS00000001', content: 'WYS00000001', amountIn, amountOut: 0, referenceCode: `FT${id}`, gateway: 'MBBank', ...over,
});

test('bắt khoản webhook bị lỡ: đơn sang PAID, cấp quyền đúng một lần', async () => {
  const f = fakes([[txn(10, 49000)]]);
  const s = await f.service.run();
  assert.equal(s.status, 'OK');
  assert.deepEqual([s.fetched, s.inserted, s.matched, s.unmatched], [1, 1, 1, 0]);
  assert.equal(s.toCursor, '10');
  assert.equal(f.orders.get('WYS00000001')!.status, 'PAID');
  assert.deepEqual(f.fulfilled, ['o1']);
  assert.deepEqual(f.paidEvents, ['o1']); // email + Drive sau khi commit
  assert.equal(f.payments[0].providerTxnId, 'SEPAY:10');
});

test('chạy lại không nhân đôi: cùng giao dịch → không thêm dòng payments, không cấp quyền lần hai', async () => {
  const f = fakes([[txn(10, 49000)]]);
  await f.service.run();
  f.refill([[txn(10, 49000)]]); // SePay trả lại đúng giao dịch cũ
  const again = await f.service.run();
  assert.deepEqual([again.inserted, again.matched, again.unmatched], [0, 0, 0]);
  assert.equal(f.payments.length, 1);
  assert.deepEqual(f.fulfilled, ['o1']);
  assert.deepEqual(f.paidEvents, ['o1']);
});

test('webhook đã xử lý rồi → đối soát coi là trùng, không ghi gì thêm', async () => {
  const f = fakes([[txn(10, 49000)]]);
  assert.equal(await f.webhook({ id: 10, gateway: 'MBBank', transactionDate: '2026-11-26 10:00:00', accountNumber: '0000000000', code: 'WYS00000001', content: 'WYS00000001', transferType: 'in', transferAmount: 49000 }), true);
  const s = await f.service.run();
  assert.deepEqual([s.fetched, s.inserted, s.matched], [1, 0, 0]);
  assert.equal(f.payments.length, 1);
  assert.deepEqual(f.fulfilled, ['o1']);
});

test('không khớp mã → UNMATCHED, tuyệt đối không cấp quyền; tiền ra bị bỏ qua', async () => {
  const f = fakes([[txn(11, 49000, { code: null, content: 'ai do chuyen tien' }), txn(12, 50000, { amountIn: 0, amountOut: 50000 })]]);
  const s = await f.service.run();
  assert.deepEqual([s.fetched, s.inserted, s.matched, s.unmatched], [2, 1, 0, 1]);
  assert.deepEqual(f.fulfilled, []);
  assert.deepEqual(f.paidEvents, []);
  assert.equal(f.payments.length, 1);
  assert.equal(f.payments[0].matched, false);
  assert.equal(f.payments[0].note, 'NO_CODE');
});

test('xử lý theo id tăng dần: chuyển thiếu rồi chuyển nốt → PARTIAL rồi PAID', async () => {
  const f = fakes([[txn(21, 9000), txn(20, 40000)]]);
  const s = await f.service.run();
  assert.equal(f.orders.get('WYS00000001')!.status, 'PAID');
  assert.deepEqual([s.matched, s.unmatched], [1, 1]);
  assert.equal(s.toCursor, '21');
});

test('nhiều trang: đi tiếp khi trang đầy, con trỏ tiến dần', async () => {
  const f = fakes([[txn(30, 1000, { code: null }), txn(31, 1000, { code: null })], [txn(32, 1000, { code: null })]]);
  const s = await f.service.run();
  assert.deepEqual([s.fetched, s.inserted, s.unmatched], [3, 3, 0 + 3]);
  assert.equal(s.toCursor, '32');
  assert.equal(f.apiCalls(), 2);
});

test('API lỗi → ghi lần chạy FAILED, giữ con trỏ cũ để lần sau làm lại', async () => {
  const f = fakes([[txn(10, 49000)]]);
  await f.service.run();
  const broken = makeReconciliationService({
    api: { async listTransactions() { throw new Error('HTTP 500'); } },
    runs: { async lastCursor() { return '10'; }, async start() { return 'r9'; }, async finish(_id, r) { f.runs.push({ id: 'r9', fromCursor: '10', ...r }); } },
    apply: async () => ({ verdict: false, note: 'X', orderId: null, duplicate: false }),
    notifier: { notify: async (t) => { f.notes.push(t); } },
  });
  const s = await broken.run();
  assert.equal(s.status, 'FAILED');
  assert.equal(s.error, 'HTTP 500');
  assert.equal(s.toCursor, '10');
  assert.equal(f.runs.at(-1)!.status, 'FAILED');
  assert.match(f.notes.at(-1)!, /Đối soát SePay lỗi/);
});

test('mỗi lần chạy ghi đúng một dòng reconciliation_runs với con trỏ trước/sau', async () => {
  const f = fakes([[txn(10, 49000)]]);
  await f.service.run();
  f.refill([[txn(13, 1000, { code: null })]]);
  await f.service.run();
  assert.equal(f.runs.length, 2);
  assert.deepEqual(f.runs.map((r) => [r.fromCursor, r.toCursor, r.status]), [[null, '10', 'OK'], ['10', '13', 'OK']]);
});
