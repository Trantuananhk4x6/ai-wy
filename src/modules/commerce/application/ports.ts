import type { GrantType, OrderStatus, ProductRef, ProductType } from '../domain/order';
import type { CouponRule } from '../domain/coupon';
import type { DeliveredDriveLink } from './drive-delivery.service';

export interface OrderRecord { id: string; code: string; userId: string; status: OrderStatus; subtotalVnd: number; discountVnd: number; couponCode: string | null; totalVnd: number; paidVnd: number; expiresAt: Date; createdAt: Date; paidAt: Date | null; note: string | null; locale: string }
export interface CartProduct { productId: string; type: ProductType; name: string; price: number; listPrice: number; ref: ProductRef }
export interface OrderItemRecord { id: string; productId: string; nameSnapshot: string; unitPriceVnd: number; product: ProductRef }

export interface OrderRepository {
  productsForCart(productIds: string[], locale: string): Promise<CartProduct[]>;
  create(order: { code: string; userId: string; subtotalVnd: number; discountVnd: number; couponCode: string | null; totalVnd: number; locale: string; status: OrderStatus; expiresAt: Date; paidAt: Date | null },
    items: { productId: string; productType: ProductType; nameSnapshot: string; unitPriceVnd: number }[]): Promise<OrderRecord>;
  findByCode(code: string): Promise<OrderRecord | null>;
  findById(id: string): Promise<OrderRecord | null>;
  listForUser(userId: string, limit: number): Promise<OrderRecord[]>;
  items(orderId: string): Promise<OrderItemRecord[]>;
  /** Cập nhật có điều kiện → PAID; trả userId nếu chính lần gọi này đổi trạng thái (chống cấp quyền 2 lần) */
  markPaidIfPayable(orderId: string, paidVnd: number): Promise<{ userId: string } | null>;
  setPartial(orderId: string, paidVnd: number): Promise<void>;
  expire(orderId: string): Promise<void>;
  /** Hết hạn hàng loạt đơn PENDING quá giờ; trả số đơn đã đổi */
  expireStale(now: Date): Promise<number>;
  setNote(orderId: string, note: string): Promise<void>;
}

export interface EntitlementWriter {
  currentMembershipEnd(userId: string): Promise<Date | null>;
  grant(input: { userId: string; type: GrantType; resourceId: string; orderItemId: string; expiresAt: Date | null }): Promise<void>;
}

export interface CouponRepository {
  findByCode(code: string): Promise<(CouponRule & { id: string }) | null>;
  usedByUser(couponId: string, userId: string): Promise<boolean>;
  /** Trừ một lượt có điều kiện (used < maxUses) + ghi lượt dùng; false nếu đã hết lượt (chống tranh chấp) */
  redeem(couponId: string, userId: string, orderId: string): Promise<boolean>;
}

export interface CommerceRepos { orders: OrderRepository; entitlements: EntitlementWriter; coupons: CouponRepository }
/** Chạy nhiều thao tác ghi trong một transaction */
export type UnitOfWork<R = CommerceRepos> = <T>(fn: (repos: R) => Promise<T>) => Promise<T>;

export interface CartStore {
  read(): Promise<string[]>; write(productIds: string[]): Promise<void>;
  readCoupon(): Promise<string | null>; writeCoupon(code: string | null): Promise<void>;
}

/** Sự kiện sau khi đặt/thanh toán đơn (gửi email…) – lỗi gửi không làm hỏng đơn */
export interface OrderEvents { placed(orderId: string): Promise<void>; paid(orderId: string): Promise<void> }
export interface OwnershipReader { ownedKeys(userId: string): Promise<Set<string>> }

export interface MailSender { send(m: { to: string; subject: string; html: string; text: string }): Promise<boolean> }
export interface OrderMailReader {
  orderForMail(orderId: string): Promise<{ code: string; email: string; name: string; locale: string; totalVnd: number; expiresAt: Date; items: { name: string; price: number }[] } | null>;
}
/** Ghi khóa đã gửi; trả false nếu khóa đã tồn tại (đã gửi trước đó) */
export interface NotificationLog { tryMark(key: string): Promise<boolean> }
export interface MembershipReader {
  expiringBetween(from: Date, to: Date): Promise<{ entitlementId: string; email: string; name: string; locale: string; expiresAt: Date }[]>;
}
export interface DriveDeliverer {
  deliverForOrder(orderId: string): Promise<DeliveredDriveLink[]>;
  retryFailed?(limit?: number): Promise<{ retried: number; granted: number; failed: number }>;
}
