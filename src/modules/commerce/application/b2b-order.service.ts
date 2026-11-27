import { DomainError } from '@/shared/lib/errors';
import type { Role } from '@/modules/identity/domain/user';
import { can } from '@/modules/backoffice/domain/permissions';
import { newOrderCode } from '../domain/order';
import { MAX_SEATS_PER_ORDER, normalizeInvoiceInfo, normalizeSeatCount } from '../domain/b2b-order';
import type { AuditWriter, OrderRecord, OrderRepository } from './ports';

export interface B2bActor { id: string; email: string; role: Role }

export interface PlaceOrganizationOrderInput {
  organizationId: string;
  /** Người đứng tên đơn – thường là quản trị viên của doanh nghiệp khách hàng */
  buyerUserId: string;
  productId: string;
  seats: number;
  locale?: string;
  /** Tên, mã số thuế, địa chỉ, email nhận hóa đơn (FR-COM-16) */
  invoiceInfo?: Record<string, unknown> | null;
}

/**
 * UC-18 bước 3: đội kinh doanh báo giá xong, ADMIN tạo đơn mua ghế cho doanh nghiệp.
 *
 * Khác đơn cá nhân ở hai điểm:
 * - Đơn mang `organization_id`, nên `fulfillOrder` KHÔNG cấp quyền cá nhân cho người
 *   đứng tên; ghế được cấp cho từng nhân viên khi họ nhận lời mời (`teams.claimSeat`).
 * - Mỗi ghế là một dòng trong `order_items` (bảng không có cột số lượng), nên số dòng
 *   chính là số ghế đã mua và kế toán đối chiếu được từng ghế.
 *
 * Thanh toán vẫn đi qua đúng luồng đơn hàng có sẵn (VietQR + SePay, hoặc admin duyệt tay).
 */
export function makeB2bOrderService(d: {
  orders: OrderRepository;
  audit: AuditWriter;
  config: () => { codePrefix: string; ttlMinutes: number };
}) {
  return {
    async placeOrganizationOrder(actor: B2bActor, input: PlaceOrganizationOrderInput): Promise<OrderRecord> {
      if (!can(actor.role, 'orders.b2b')) throw new DomainError('FORBIDDEN');

      const seats = normalizeSeatCount(input.seats);
      if (seats === null) throw new DomainError('SEATS_INVALID');
      if (!input.organizationId.trim()) throw new DomainError('ORGANIZATION_REQUIRED');
      if (!input.buyerUserId.trim()) throw new DomainError('BUYER_REQUIRED');

      const locale = input.locale || 'vi';
      const [product] = await d.orders.productsForCart([input.productId], locale);
      if (!product) throw new DomainError('PRODUCT_NOT_FOUND');

      const unit = product.price;
      const subtotal = unit * seats;
      const { codePrefix, ttlMinutes } = d.config();

      // Mã đơn trùng là chuyện ngẫu nhiên hiếm: sinh lại chứ không báo lỗi cho người dùng.
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const order = await d.orders.create({
            code: newOrderCode(codePrefix),
            userId: input.buyerUserId,
            organizationId: input.organizationId,
            invoiceInfo: normalizeInvoiceInfo(input.invoiceInfo),
            subtotalVnd: subtotal,
            discountVnd: 0,
            couponCode: null,
            totalVnd: subtotal,
            locale,
            status: 'PENDING',
            paidAt: null,
            expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
          }, Array.from({ length: seats }, () => ({
            productId: product.productId,
            productType: product.type,
            nameSnapshot: product.name,
            unitPriceVnd: unit,
          })));

          await d.audit.write(actor.id, 'B2B_ORDER_CREATE', 'order', order.id, {
            organizationId: input.organizationId, productId: product.productId, seats, totalVnd: subtotal,
          });
          return order;
        } catch (e) {
          if (/unique|duplicate/i.test(String(e)) && !(e instanceof DomainError)) continue;
          throw e;
        }
      }
      throw new DomainError('ORDER_CODE_EXHAUSTED');
    },

    /** Trần số ghế mỗi đơn, để tầng trình bày nói rõ giới hạn cho người nhập */
    maxSeatsPerOrder: MAX_SEATS_PER_ORDER,
  };
}

export type B2bOrderService = ReturnType<typeof makeB2bOrderService>;
