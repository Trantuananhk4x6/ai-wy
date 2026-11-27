import { DomainError } from '@/shared/lib/errors';
import type { Role } from '@/modules/identity/domain/user';
import { can, type Permission } from '@/modules/backoffice/domain/permissions';
import {
  bankAccountLast4, canTransition, evaluateRefundEligibility, isRefundReason, normalizeBankAccount, resolveApprovedVnd,
  type RefundReason, type RefundStatus,
} from '../domain/refund';
import type { AuditWriter, OrderRepository, RefundRepository, RefundRequestRecord, RefundUow, RefundUsageReader, SecretCipher } from './ports';

export interface RefundActor { id: string; email: string; role: Role }

export interface RefundRequestInput {
  orderCode: string;
  reason: string;
  reasonDetail: string;
  bankAccount: string;
  bankName: string;
}

/**
 * Use case hoàn tiền (FR-COM-15, UC-16).
 *
 * Luồng: học viên gửi yêu cầu → hệ thống kiểm tra điều kiện tự động → CSKH tiếp nhận
 * → Admin duyệt (có thể hoàn một phần) → kế toán chuyển trả NGOÀI hệ thống rồi nhập
 * mã giao dịch → đơn REFUNDED + thu hồi entitlement trong cùng một transaction.
 *
 * Thao tác quản trị tự kiểm tra quyền bằng `can(role, permission)` và ghi `audit_logs`,
 * không dựa vào giao diện.
 */
export function makeRefundService(d: {
  refunds: RefundRepository;
  usage: RefundUsageReader;
  orders: Pick<OrderRepository, 'findByCode' | 'findById'>;
  uow: RefundUow;
  cipher: SecretCipher;
  audit: AuditWriter;
}) {
  const assert = (a: RefundActor, p: Permission) => { if (!can(a.role, p)) throw new DomainError('FORBIDDEN', `${a.role} thiếu quyền ${p}`); };
  const cleanNote = (note: string, min = 3) => {
    const v = (note || '').trim();
    if (v.length < min) throw new DomainError('NOTE_REQUIRED');
    return v;
  };

  /** Đổi trạng thái có điều kiện + ghi audit; chặn hai người xử lý cùng lúc */
  async function move(a: RefundActor, id: string, to: RefundStatus, action: string, patch: Parameters<RefundRepository['transition']>[2], data?: unknown): Promise<RefundRequestRecord> {
    const current = await d.refunds.findById(id);
    if (!current) throw new DomainError('NOT_FOUND');
    if (!canTransition(current.status, to)) throw new DomainError('REFUND_STATUS_INVALID', `${current.status} → ${to}`);
    const updated = await d.refunds.transition(id, current.status, patch);
    if (!updated) throw new DomainError('REFUND_RACE');
    await d.audit.write(a.id, action, 'refund_request', id, data);
    return updated;
  }

  return {
    /** Học viên gửi yêu cầu hoàn tiền cho đơn của chính mình */
    async request(userId: string, input: RefundRequestInput): Promise<RefundRequestRecord> {
      if (!isRefundReason(input.reason)) throw new DomainError('REFUND_REASON_INVALID');
      const reason: RefundReason = input.reason;
      const detail = (input.reasonDetail || '').trim();
      if (reason === 'OTHER' && detail.length < 10) throw new DomainError('REFUND_REASON_DETAIL_REQUIRED');

      const order = await d.orders.findByCode(input.orderCode);
      if (!order || order.userId !== userId) throw new DomainError('NOT_FOUND');
      if (order.status !== 'PAID') throw new DomainError('ORDER_NOT_REFUNDABLE');
      if (await d.refunds.openForOrder(order.id)) throw new DomainError('REFUND_ALREADY_REQUESTED');

      const account = normalizeBankAccount(input.bankAccount);
      if (!account) throw new DomainError('BANK_ACCOUNT_INVALID');

      const usage = await d.usage.usageForOrder(order.id);
      const eligibility = evaluateRefundEligibility({ ...usage, paidAt: order.paidAt });
      // UC-16 luồng thay thế 2a: không đủ điều kiện thì VẪN tạo yêu cầu rồi để CSKH
      // từ chối kèm lý do (học viên còn được phản hồi lại). Chặn thẳng ở đây là
      // cắt mất quyền khiếu nại và CSKH không thấy trường hợp ngoại lệ nào cả.
      // `eligibility.autoVerdict` = 'INELIGIBLE' là tín hiệu để CSKH xử lý nhanh.

      const created = await d.refunds.create({
        orderId: order.id,
        userId,
        reason,
        reasonDetail: detail || null,
        requestedVnd: order.paidVnd > 0 ? order.paidVnd : order.totalVnd,
        bankAccountEnc: d.cipher.encrypt(account),
        bankAccountLast4: bankAccountLast4(account),
        bankName: (input.bankName || '').trim() || null,
        eligibility,
      });
      await d.audit.write(userId, 'REFUND_REQUEST', 'refund_request', created.id, {
        orderCode: order.code, reason, autoVerdict: eligibility.autoVerdict, failedRules: eligibility.failedRules,
      });
      return created;
    },

    /** Yêu cầu của chính học viên (không bao giờ trả số tài khoản) */
    myRequests(userId: string, limit = 20): Promise<RefundRequestRecord[]> {
      return d.refunds.listForUser(userId, limit);
    },

    async queue(a: RefundActor, status?: RefundStatus): Promise<RefundRequestRecord[]> {
      assert(a, 'orders.view');
      return d.refunds.listByStatus(status, 200);
    },

    async detail(a: RefundActor, id: string): Promise<RefundRequestRecord> {
      assert(a, 'orders.view');
      const r = await d.refunds.findById(id);
      if (!r) throw new DomainError('NOT_FOUND');
      return r;
    },

    /** CSKH tiếp nhận yêu cầu (REQUESTED → REVIEWING) */
    async startReview(a: RefundActor, id: string, note: string) {
      assert(a, 'orders.confirm');
      const reviewNote = cleanNote(note);
      return move(a, id, 'REVIEWING', 'REFUND_REVIEW', { status: 'REVIEWING', reviewedBy: a.id, reviewNote }, { note: reviewNote });
    },

    /** Admin duyệt (REVIEWING → APPROVED); `approvedVnd` nhỏ hơn yêu cầu = hoàn một phần */
    async approve(a: RefundActor, id: string, input: { approvedVnd?: number | null; note: string }) {
      assert(a, 'orders.refund');
      const reviewNote = cleanNote(input.note);
      const current = await d.refunds.findById(id);
      if (!current) throw new DomainError('NOT_FOUND');
      const amount = resolveApprovedVnd(current.requestedVnd, input.approvedVnd);
      if (!amount.ok) throw new DomainError(amount.error);
      return move(a, id, 'APPROVED', 'REFUND_APPROVE', { status: 'APPROVED', reviewedBy: a.id, reviewNote, approvedVnd: amount.amount }, { approvedVnd: amount.amount, note: reviewNote });
    },

    /** Từ chối (REQUESTED | REVIEWING → REJECTED); xóa luôn số tài khoản vì không còn dùng */
    async reject(a: RefundActor, id: string, note: string) {
      assert(a, 'orders.confirm');
      const reviewNote = cleanNote(note);
      return move(a, id, 'REJECTED', 'REFUND_REJECT', { status: 'REJECTED', reviewedBy: a.id, reviewNote, clearBankAccount: true }, { note: reviewNote });
    },

    /**
     * Kế toán đã chuyển trả ngoài hệ thống và nhập mã giao dịch (APPROVED → REFUNDED).
     * Trong cùng một transaction: đơn → REFUNDED, entitlement bị thu hồi (`revoked_at`),
     * yêu cầu đóng lại và `bank_account_enc` bị xóa.
     */
    async markRefunded(a: RefundActor, id: string, txnRef: string) {
      assert(a, 'orders.refund');
      const ref = (txnRef || '').trim();
      if (ref.length < 3) throw new DomainError('REFUND_TXN_REF_REQUIRED');

      const done = await d.uow(async (r) => {
        const current = await r.refunds.findById(id);
        if (!current) throw new DomainError('NOT_FOUND');
        if (!canTransition(current.status, 'REFUNDED')) throw new DomainError('REFUND_STATUS_INVALID', `${current.status} → REFUNDED`);
        const amount = current.approvedVnd ?? current.requestedVnd;
        const ok = await r.refundOrder(current.orderId, `${amount.toLocaleString('vi-VN')}đ, mã giao dịch ${ref} (${a.email})`);
        if (!ok) throw new DomainError('ORDER_NOT_REFUNDABLE');
        const updated = await r.refunds.transition(id, 'APPROVED', {
          status: 'REFUNDED', approvedVnd: amount, refundTxnRef: ref, refundedAt: new Date(), clearBankAccount: true,
        });
        if (!updated) throw new DomainError('REFUND_RACE');
        return updated;
      });

      await d.audit.write(a.id, 'REFUND_MARK_REFUNDED', 'refund_request', id, { txnRef: ref, approvedVnd: done.approvedVnd, orderId: done.orderId });
      return done;
    },

    /** Số tài khoản nhận lại cho kế toán – giải mã đúng lúc cần, luôn ghi audit */
    async payoutAccount(a: RefundActor, id: string): Promise<{ bankAccount: string; bankName: string | null }> {
      assert(a, 'orders.refund');
      const record = await d.refunds.findById(id);
      if (!record) throw new DomainError('NOT_FOUND');
      const cipher = await d.refunds.bankAccountCipher(id);
      if (!cipher) throw new DomainError('BANK_ACCOUNT_CLEARED');
      const bankAccount = d.cipher.decrypt(cipher);
      await d.audit.write(a.id, 'REFUND_VIEW_ACCOUNT', 'refund_request', id, { last4: record.bankAccountLast4 });
      return { bankAccount, bankName: record.bankName };
    },
  };
}
export type RefundService = ReturnType<typeof makeRefundService>;
