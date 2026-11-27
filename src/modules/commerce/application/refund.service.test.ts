import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDomainError } from '@/shared/lib/errors';
import type { RefundStatus } from '../domain/refund';
import { makeRefundService, type RefundActor } from './refund.service';
import type { OrderRecord, RefundCreateInput, RefundRepository, RefundRequestRecord, RefundStatusPatch, RefundTxRepos } from './ports';

const ADMIN: RefundActor = { id: 'u-admin', email: 'admin@wyskil.com', role: 'ADMIN' };
const SUPPORT: RefundActor = { id: 'u-cskh', email: 'cskh@wyskil.com', role: 'SUPPORT' };
const MEMBER: RefundActor = { id: 'u1', email: 'hv@wyskil.com', role: 'MEMBER' };

const order = (over: Partial<OrderRecord> = {}): OrderRecord => ({
  id: 'o1', code: 'WYS00000001', userId: 'u1', status: 'PAID', subtotalVnd: 500_000, discountVnd: 0, couponCode: null,
  totalVnd: 500_000, paidVnd: 500_000, expiresAt: new Date(), createdAt: new Date(), paidAt: new Date(Date.now() - 86_400_000),
  note: null, locale: 'vi', ...over,
});

/** Bộ giả lập trong bộ nhớ – test nghiệp vụ hoàn tiền không cần database */
function fakes(opts: { order?: OrderRecord; usage?: { lessonsDone: number; lessonsTotal: number; hasDownloaded: boolean } } = {}) {
  const orders = new Map<string, OrderRecord>([[(opts.order ?? order()).code, opts.order ?? order()]]);
  const rows = new Map<string, RefundRequestRecord & { bankAccountEnc: string | null }>();
  const audits: { actorId: string | null; action: string; entityId: string; data: unknown }[] = [];
  const revoked: string[] = [];
  let seq = 0;

  const read = (id: string): RefundRequestRecord | null => {
    const r = rows.get(id);
    if (!r) return null;
    const { bankAccountEnc, ...rest } = r;
    return { ...rest, hasBankAccount: bankAccountEnc !== null };
  };

  const refunds: RefundRepository = {
    async create(input: RefundCreateInput) {
      const id = `rf${++seq}`;
      rows.set(id, {
        id, orderId: input.orderId, orderCode: orders.get('WYS00000001')!.code, userId: input.userId, status: 'REQUESTED',
        reason: input.reason, reasonDetail: input.reasonDetail, requestedVnd: input.requestedVnd, approvedVnd: null,
        bankAccountLast4: input.bankAccountLast4, bankName: input.bankName, hasBankAccount: true, eligibility: input.eligibility,
        reviewedBy: null, reviewedAt: null, reviewNote: null, refundedAt: null, refundTxnRef: null,
        createdAt: new Date(), updatedAt: new Date(), bankAccountEnc: input.bankAccountEnc,
      });
      return read(id)!;
    },
    async findById(id) { return read(id); },
    async openForOrder(orderId) {
      for (const r of rows.values()) if (r.orderId === orderId && !['REJECTED', 'REFUNDED'].includes(r.status)) return read(r.id);
      return null;
    },
    async listForUser(userId) { return [...rows.values()].filter((r) => r.userId === userId).map((r) => read(r.id)!); },
    async listByStatus(status) { return [...rows.values()].filter((r) => !status || r.status === status).map((r) => read(r.id)!); },
    async transition(id, from, patch: RefundStatusPatch) {
      const r = rows.get(id);
      if (!r || r.status !== from) return null;
      Object.assign(r, {
        status: patch.status, updatedAt: new Date(),
        ...(patch.reviewedBy !== undefined ? { reviewedBy: patch.reviewedBy, reviewedAt: new Date() } : {}),
        ...(patch.reviewNote !== undefined ? { reviewNote: patch.reviewNote } : {}),
        ...(patch.approvedVnd !== undefined ? { approvedVnd: patch.approvedVnd } : {}),
        ...(patch.refundTxnRef !== undefined ? { refundTxnRef: patch.refundTxnRef } : {}),
        ...(patch.refundedAt !== undefined ? { refundedAt: patch.refundedAt } : {}),
        ...(patch.clearBankAccount ? { bankAccountEnc: null } : {}),
      });
      return read(id);
    },
    async bankAccountCipher(id) { return rows.get(id)?.bankAccountEnc ?? null; },
  };

  const txRepos: RefundTxRepos = {
    refunds,
    async refundOrder(orderId, note) {
      for (const o of orders.values()) {
        if (o.id !== orderId) continue;
        if (o.status !== 'PAID') return false;
        o.status = 'REFUNDED';
        o.note = `Hoàn tiền: ${note}`;
        revoked.push(orderId); // thu hồi entitlement cùng transaction
        return true;
      }
      return false;
    },
  };

  const service = makeRefundService({
    refunds,
    usage: { async usageForOrder() { return opts.usage ?? { lessonsDone: 0, lessonsTotal: 10, hasDownloaded: false }; } },
    orders: {
      async findByCode(code) { return orders.get(code.toUpperCase()) ?? null; },
      async findById(id) { return [...orders.values()].find((o) => o.id === id) ?? null; },
    },
    uow: (fn) => fn(txRepos),
    cipher: { encrypt: (p) => `enc(${p})`, decrypt: (c) => c.replace(/^enc\(|\)$/g, '') },
    audit: { async write(actorId, action, _entity, entityId, data) { audits.push({ actorId, action, entityId, data }); } },
  });

  return { service, orders, rows, audits, revoked, raw: (id: string) => rows.get(id)! };
}

const input = (over: Partial<{ orderCode: string; reason: string; reasonDetail: string; bankAccount: string; bankName: string }> = {}) =>
  ({ orderCode: 'WYS00000001', reason: 'BOUGHT_BY_MISTAKE', reasonDetail: '', bankAccount: '0359 123 456', bankName: 'MBBank', ...over });

const code = async (fn: () => Promise<unknown>) => {
  try { await fn(); return 'NO_ERROR'; } catch (e) { return isDomainError(e) ? e.code : `THROWN:${String(e)}`; }
};

test('gửi yêu cầu: lưu ảnh chụp điều kiện, mã hóa số tài khoản, chỉ giữ 4 số cuối để hiển thị', async () => {
  const f = fakes();
  const r = await f.service.request('u1', input());
  assert.equal(r.status, 'REQUESTED');
  assert.equal(r.requestedVnd, 500_000);
  assert.equal(r.eligibility!.autoVerdict, 'ELIGIBLE');
  assert.equal(r.bankAccountLast4, '3456');
  assert.equal(r.hasBankAccount, true);
  assert.equal(f.raw(r.id).bankAccountEnc, 'enc(0359123456)');
  assert.equal(JSON.stringify(r).includes('0359123456'), false); // số tài khoản không lọt ra ngoài
  assert.deepEqual(f.audits.map((a) => a.action), ['REFUND_REQUEST']);
});

test('đã xem quá 30% → vẫn nhận yêu cầu nhưng NEEDS_REVIEW', async () => {
  const f = fakes({ usage: { lessonsDone: 8, lessonsTotal: 10, hasDownloaded: true } });
  const r = await f.service.request('u1', input());
  assert.equal(r.eligibility!.autoVerdict, 'NEEDS_REVIEW');
  assert.deepEqual(r.eligibility!.failedRules, ['CONTENT_CONSUMED', 'FILE_DOWNLOADED']);
});

// UC-16 luồng thay thế 2a: quá hạn thì yêu cầu VẪN được tạo, CSKH từ chối kèm lý do,
// học viên còn được phản hồi lại. Không chặn thẳng ở tầng gửi yêu cầu.
test('quá 7 ngày: vẫn tạo được yêu cầu, nhưng kết luận tự động là INELIGIBLE để CSKH xử lý', async () => {
  const f = fakes({ order: order({ paidAt: new Date(Date.now() - 9 * 86_400_000) }) });
  const r = await f.service.request('u1', input());
  assert.equal(r.status, 'REQUESTED');
  assert.equal(r.eligibility!.withinWindow, false);
  assert.equal(r.eligibility!.autoVerdict, 'INELIGIBLE');
  assert.ok(r.eligibility!.failedRules.length > 0, 'phải nêu rõ quy tắc nào không đạt');

  // CSKH từ chối được, và từ chối thì xóa số tài khoản đã mã hóa
  assert.equal((await f.service.reject(SUPPORT, r.id, 'Quá thời hạn 7 ngày theo chính sách')).status, 'REJECTED');
});

test('chặn yêu cầu không hợp lệ: đơn người khác, đơn chưa trả, trùng yêu cầu, số tài khoản sai, lý do sai', async () => {
  assert.equal(await code(() => fakes().service.request('u-khac', input())), 'NOT_FOUND');
  assert.equal(await code(() => fakes().service.request('u1', input({ orderCode: 'WYS99999999' }))), 'NOT_FOUND');
  assert.equal(await code(() => fakes({ order: order({ status: 'PENDING', paidAt: null }) }).service.request('u1', input())), 'ORDER_NOT_REFUNDABLE');
  assert.equal(await code(() => fakes().service.request('u1', input({ bankAccount: '123' }))), 'BANK_ACCOUNT_INVALID');
  assert.equal(await code(() => fakes().service.request('u1', input({ reason: 'KHONG_THICH' }))), 'REFUND_REASON_INVALID');
  assert.equal(await code(() => fakes().service.request('u1', input({ reason: 'OTHER', reasonDetail: 'ngắn' }))), 'REFUND_REASON_DETAIL_REQUIRED');

  const f = fakes();
  await f.service.request('u1', input());
  assert.equal(await code(() => f.service.request('u1', input())), 'REFUND_ALREADY_REQUESTED');
});

test('luồng đủ: CSKH tiếp nhận → Admin duyệt → kế toán nhập mã giao dịch → đơn REFUNDED + thu hồi quyền + xóa số tài khoản', async () => {
  const f = fakes();
  const r = await f.service.request('u1', input());
  assert.equal((await f.service.startReview(SUPPORT, r.id, 'Đã gọi xác nhận')).status, 'REVIEWING');
  assert.equal((await f.service.approve(ADMIN, r.id, { note: 'Đồng ý hoàn đủ' })).status, 'APPROVED');

  const done = await f.service.markRefunded(ADMIN, r.id, 'FT260001');
  assert.equal(done.status, 'REFUNDED');
  assert.equal(done.approvedVnd, 500_000);
  assert.equal(done.refundTxnRef, 'FT260001');
  assert.equal(done.hasBankAccount, false);
  assert.equal(f.raw(r.id).bankAccountEnc, null); // PHẢI xóa sau khi hoàn xong
  assert.equal(f.orders.get('WYS00000001')!.status, 'REFUNDED');
  assert.deepEqual(f.revoked, ['o1']); // entitlement bị thu hồi cùng transaction
  assert.deepEqual(f.audits.map((a) => a.action), ['REFUND_REQUEST', 'REFUND_REVIEW', 'REFUND_APPROVE', 'REFUND_MARK_REFUNDED']);
});

test('hoàn một phần: approved_vnd nhỏ hơn requested_vnd', async () => {
  const f = fakes();
  const r = await f.service.request('u1', input());
  await f.service.startReview(SUPPORT, r.id, 'Đã xem tiến độ học');
  const approved = await f.service.approve(ADMIN, r.id, { approvedVnd: 200_000, note: 'Đã dùng dở combo' });
  assert.equal(approved.approvedVnd, 200_000);
  const done = await f.service.markRefunded(ADMIN, r.id, 'FT260002');
  assert.equal(done.approvedVnd, 200_000);
  assert.match(f.orders.get('WYS00000001')!.note!, /200\.000đ/);
});

test('hoàn quá số đã trả bị chặn; yêu cầu không tồn tại → NOT_FOUND', async () => {
  const f = fakes();
  const r = await f.service.request('u1', input());
  await f.service.startReview(SUPPORT, r.id, 'tiếp nhận');
  assert.equal(await code(() => f.service.approve(ADMIN, r.id, { approvedVnd: 9_000_000, note: 'hoàn vượt' })), 'REFUND_AMOUNT_INVALID');
  assert.equal(await code(() => f.service.approve(ADMIN, 'rf-khong-co', { note: 'duyệt' })), 'NOT_FOUND');
  assert.equal(f.raw(r.id).status, 'REVIEWING');
});

test('phân quyền: học viên và CSKH không được duyệt/xác nhận hoàn, CSKH không xem được số tài khoản', async () => {
  const f = fakes();
  const r = await f.service.request('u1', input());
  assert.equal(await code(() => f.service.startReview(MEMBER, r.id, 'tự duyệt')), 'FORBIDDEN');
  assert.equal(await code(() => f.service.approve(SUPPORT, r.id, { note: 'tự duyệt' })), 'FORBIDDEN');
  assert.equal(await code(() => f.service.markRefunded(SUPPORT, r.id, 'FT1')), 'FORBIDDEN');
  assert.equal(await code(() => f.service.payoutAccount(SUPPORT, r.id)), 'FORBIDDEN');
  assert.equal(await code(() => f.service.queue(MEMBER)), 'FORBIDDEN');
  assert.equal(f.audits.length, 1); // thao tác bị chặn không ghi audit
});

test('không nhảy tắt trạng thái, không hoàn hai lần', async () => {
  const f = fakes();
  const r = await f.service.request('u1', input());
  assert.equal(await code(() => f.service.approve(ADMIN, r.id, { note: 'duyệt luôn' })), 'REFUND_STATUS_INVALID');
  assert.equal(await code(() => f.service.markRefunded(ADMIN, r.id, 'FT1')), 'REFUND_STATUS_INVALID');
  await f.service.startReview(SUPPORT, r.id, 'tiếp nhận');
  await f.service.approve(ADMIN, r.id, { note: 'Duyệt hoàn đủ' });
  await f.service.markRefunded(ADMIN, r.id, 'FT260003');
  assert.equal(await code(() => f.service.markRefunded(ADMIN, r.id, 'FT260003')), 'REFUND_STATUS_INVALID');
  assert.equal(f.revoked.length, 1);
});

test('từ chối: ghi lý do, xóa số tài khoản, đơn giữ nguyên PAID; học viên được gửi lại', async () => {
  const f = fakes();
  const r = await f.service.request('u1', input());
  const rejected = await f.service.reject(SUPPORT, r.id, 'Đã học hết khóa');
  assert.equal(rejected.status, 'REJECTED');
  assert.equal(rejected.reviewNote, 'Đã học hết khóa');
  assert.equal(f.raw(r.id).bankAccountEnc, null);
  assert.equal(f.orders.get('WYS00000001')!.status, 'PAID');
  assert.equal(await code(() => f.service.reject(SUPPORT, r.id, 'lần nữa')), 'REFUND_STATUS_INVALID');
  assert.equal(await code(() => f.service.startReview(SUPPORT, r.id, '')), 'NOTE_REQUIRED');
  assert.equal((await f.service.request('u1', input())).status, 'REQUESTED'); // yêu cầu cũ đã chốt
});

test('kế toán lấy số tài khoản: giải mã đúng lúc cần, ghi audit; sau khi hoàn thì không còn', async () => {
  const f = fakes();
  const r = await f.service.request('u1', input());
  assert.deepEqual(await f.service.payoutAccount(ADMIN, r.id), { bankAccount: '0359123456', bankName: 'MBBank' });
  assert.equal(f.audits.at(-1)!.action, 'REFUND_VIEW_ACCOUNT');
  await f.service.startReview(SUPPORT, r.id, 'tiếp nhận');
  await f.service.approve(ADMIN, r.id, { note: 'Duyệt hoàn đủ' });
  await f.service.markRefunded(ADMIN, r.id, 'FT260004');
  assert.equal(await code(() => f.service.payoutAccount(ADMIN, r.id)), 'BANK_ACCOUNT_CLEARED');
});

test('hàng đợi của CSKH lọc theo trạng thái; học viên chỉ thấy yêu cầu của mình', async () => {
  const f = fakes();
  const r = await f.service.request('u1', input());
  await f.service.startReview(SUPPORT, r.id, 'tiếp nhận');
  assert.deepEqual((await f.service.queue(SUPPORT, 'REVIEWING' as RefundStatus)).map((x) => x.id), [r.id]);
  assert.deepEqual(await f.service.queue(SUPPORT, 'APPROVED' as RefundStatus), []);
  assert.equal((await f.service.myRequests('u1')).length, 1);
  assert.equal((await f.service.myRequests('u-khac')).length, 0);
});
