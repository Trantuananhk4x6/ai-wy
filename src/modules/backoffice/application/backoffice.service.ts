import { DomainError } from '@/shared/lib/errors';
import type { Role } from '@/modules/identity/domain/user';
import type { OrderStatus } from '@/modules/commerce/domain/order';
import { normalizeDriveAsset } from '@/modules/commerce/domain/drive';
import { can, type Permission } from '../domain/permissions';
import type { Actor, AdminUow, BackofficeRepository, GrantEntitlementInput, PaymentQueries, SkillInput } from './ports';

/** Use case quản trị: kiểm tra quyền ở tầng nghiệp vụ (không chỉ ở giao diện) + ghi nhật ký */
export function makeBackofficeService(d: { repo: BackofficeRepository; uow: AdminUow; payments: PaymentQueries; onPaid?: (orderId: string) => Promise<void>; onRetryDrive?: (orderId: string) => Promise<unknown> }) {
  const assert = (a: Actor, p: Permission) => { if (!can(a.role, p)) throw new DomainError('FORBIDDEN', `${a.role} thiếu quyền ${p}`); };

  return {
    can,
    async dashboard(a: Actor) { assert(a, 'orders.view'); return d.repo.stats(); },
    async orders(a: Actor, status?: OrderStatus) { assert(a, 'orders.view'); return d.repo.orders(status); },
    async unmatchedPayments(a: Actor) { assert(a, 'payments.assign'); return d.payments.listUnmatched(200); },

    /** UC-11: xác nhận đã nhận tiền bằng tay – bắt buộc ghi chú */
    async confirmOrder(a: Actor, orderId: string, note: string) {
      assert(a, 'orders.confirm');
      if (note.trim().length < 3) throw new DomainError('NOTE_REQUIRED');
      const ok = await d.uow(async (r) => {
        const o = await r.findOrderById(orderId);
        if (!o) throw new DomainError('NOT_FOUND');
        const changed = await r.fulfill(o.id, o.totalVnd);
        if (changed) await r.setNote(o.id, `Duyệt tay: ${note.trim()}`);
        return changed;
      });
      await d.repo.audit(a.id, 'ORDER_CONFIRM_MANUAL', 'order', orderId, { note });
      if (ok) await d.onPaid?.(orderId);
      return ok;
    },

    /** Gán giao dịch chưa khớp vào đơn: đủ tiền → PAID, thiếu → PARTIAL (không bao giờ đoán theo số tiền + thời gian) */
    async assignPayment(a: Actor, paymentId: string, orderCode: string) {
      assert(a, 'payments.assign');
      const paidOrderId = await d.uow(async (r) => {
        const p = await r.findPayment(paymentId);
        const o = await r.findOrderByCode(orderCode);
        if (!p || p.matchStatus !== 'UNMATCHED') throw new DomainError('PAYMENT_NOT_ASSIGNABLE');
        if (!o) throw new DomainError('NOT_FOUND');
        const paid = o.paidVnd + p.amountVnd;
        const done = paid >= o.totalVnd ? await r.fulfill(o.id, paid) : (await r.setPartial(o.id, paid), false);
        await r.resolvePayment(paymentId, { orderId: o.id, note: `Gán tay bởi ${a.email}` });
        return done ? o.id : null;
      });
      if (paidOrderId) await d.onPaid?.(paidOrderId);
      await d.repo.audit(a.id, 'PAYMENT_ASSIGN', 'payment', paymentId, { orderCode });
    },

    async dismissPayment(a: Actor, paymentId: string) {
      assert(a, 'payments.assign');
      await d.uow((r) => r.resolvePayment(paymentId, { note: `Đã xử lý ngoài hệ thống (${a.email})` }));
      await d.repo.audit(a.id, 'PAYMENT_DISMISS', 'payment', paymentId);
    },

    async skills(a: Actor) { assert(a, 'content.edit'); return d.repo.skills(); },
    async skillForEdit(a: Actor, id: string) { assert(a, 'content.edit'); return id === 'new' ? null : d.repo.skillForEdit(id); },
    async categories(a: Actor) { assert(a, 'content.edit'); return d.repo.categories(); },

    /** UC-09: biên tập viên chỉ gửi duyệt; chỉ người có quyền xuất bản mới đặt trạng thái; giá chỉ người có quyền giá */
    async saveSkill(a: Actor, input: SkillInput) {
      assert(a, 'content.edit');
      if (!input.texts.vi?.title) throw new DomainError('VI_TITLE_REQUIRED');
      const current = input.id ? await d.repo.skillForEdit(input.id) : null;
      const drive = normalizeDriveAsset({ driveUrl: input.driveUrl, driveFileId: input.driveFileId, driveFileName: input.driveFileName });
      const safe: SkillInput = {
        ...input,
        ...drive,
        status: can(a.role, 'content.publish') ? input.status : 'REVIEW',
        priceVnd: can(a.role, 'pricing.edit') ? input.priceVnd : current?.priceVnd ?? input.priceVnd,
      };
      const id = await d.repo.saveSkill(safe);
      await d.repo.audit(a.id, input.id ? 'SKILL_UPDATE' : 'SKILL_CREATE', 'skill', id, { status: safe.status });
      return id;
    },

    async retryOrderDrive(a: Actor, orderId: string) {
      assert(a, 'orders.confirm');
      const res = await d.onRetryDrive?.(orderId);
      await d.repo.audit(a.id, 'ORDER_RETRY_DRIVE', 'order', orderId);
      return res;
    },

    async refundOrder(a: Actor, orderId: string, note: string) {
      assert(a, 'orders.refund');
      if (note.trim().length < 3) throw new DomainError('NOTE_REQUIRED');
      const cleanNote = note.trim();
      const ok = await d.uow((r) => r.refundOrder(orderId, cleanNote));
      if (ok) await d.repo.audit(a.id, 'ORDER_REFUND', 'order', orderId, { note: cleanNote });
      return ok;
    },

    async users(a: Actor, limit?: number) {
      assert(a, 'audit.view');
      return d.repo.users(limit);
    },

    async updateUserRole(a: Actor, userId: string, role: Role) {
      assert(a, 'audit.view');
      if (userId === a.id && role !== 'ADMIN') throw new DomainError('CANNOT_DEMOTE_SELF');
      await d.repo.updateUserRole(userId, role);
      await d.repo.audit(a.id, 'USER_ROLE_UPDATE', 'user', userId, { role });
    },

    async grantEntitlement(a: Actor, input: GrantEntitlementInput) {
      assert(a, 'orders.confirm');
      if (input.note.trim().length < 2) throw new DomainError('NOTE_REQUIRED');
      const cleanNote = input.note.trim();
      const id = await d.repo.grantEntitlement({ ...input, note: cleanNote });
      await d.repo.audit(a.id, 'ENTITLEMENT_GRANT', 'entitlement', id, {
        userId: input.userId,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        expiresAt: input.expiresAt,
        note: cleanNote,
      });
      return id;
    },

    async revokeEntitlement(a: Actor, entitlementId: string, note: string) {
      assert(a, 'orders.confirm');
      const cleanNote = note.trim() || `Thu hồi bởi ${a.email}`;
      await d.repo.revokeEntitlement(entitlementId, cleanNote);
      await d.repo.audit(a.id, 'ENTITLEMENT_REVOKE', 'entitlement', entitlementId, { note: cleanNote });
    },

    async auditLogs(a: Actor, limit?: number) {
      assert(a, 'audit.view');
      return d.repo.auditLogs(limit);
    },
  };
}
export type BackofficeService = ReturnType<typeof makeBackofficeService>;
