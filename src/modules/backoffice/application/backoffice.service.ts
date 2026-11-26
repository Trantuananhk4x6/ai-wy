import { DomainError } from '@/shared/lib/errors';
import type { OrderStatus } from '@/modules/commerce/domain/order';
import { can, type Permission } from '../domain/permissions';
import type { Actor, AdminUow, BackofficeRepository, PaymentQueries, SkillInput } from './ports';

/** Use case quản trị: kiểm tra quyền ở tầng nghiệp vụ (không chỉ ở giao diện) + ghi nhật ký */
export function makeBackofficeService(d: { repo: BackofficeRepository; uow: AdminUow; payments: PaymentQueries; onPaid?: (orderId: string) => Promise<void> }) {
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
      const safe: SkillInput = {
        ...input,
        status: can(a.role, 'content.publish') ? input.status : 'REVIEW',
        priceVnd: can(a.role, 'pricing.edit') ? input.priceVnd : current?.priceVnd ?? input.priceVnd,
      };
      const id = await d.repo.saveSkill(safe);
      await d.repo.audit(a.id, input.id ? 'SKILL_UPDATE' : 'SKILL_CREATE', 'skill', id, { status: safe.status });
      return id;
    },
  };
}
export type BackofficeService = ReturnType<typeof makeBackofficeService>;
