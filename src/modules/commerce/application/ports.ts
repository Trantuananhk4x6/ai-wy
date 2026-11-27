import type { GrantType, OrderStatus, ProductRef, ProductType } from '../domain/order';
import type { CouponRule } from '../domain/coupon';
import type { RefundContentUsage, RefundEligibility, RefundReason, RefundStatus } from '../domain/refund';
import type { DeliveredDriveLink } from './drive-delivery.service';

export interface OrderRecord { id: string; code: string; userId: string; status: OrderStatus; subtotalVnd: number; discountVnd: number; couponCode: string | null; totalVnd: number; paidVnd: number; expiresAt: Date; createdAt: Date; paidAt: Date | null; note: string | null; locale: string }
export interface CartProduct { productId: string; type: ProductType; name: string; price: number; listPrice: number; ref: ProductRef }
export interface OrderItemRecord { id: string; productId: string; nameSnapshot: string; unitPriceVnd: number; product: ProductRef }

export interface OrderRepository {
  productsForCart(productIds: string[], locale: string): Promise<CartProduct[]>;
  create(order: {
    code: string; userId: string; subtotalVnd: number; discountVnd: number; couponCode: string | null;
    totalVnd: number; locale: string; status: OrderStatus; expiresAt: Date; paidAt: Date | null;
    /** Đơn mua ghế doanh nghiệp (UC-18); null = đơn cá nhân */
    organizationId?: string | null;
    /** Thông tin xuất hóa đơn điện tử (FR-COM-16) */
    invoiceInfo?: Record<string, unknown> | null;
  },
    items: { productId: string; productType: ProductType; nameSnapshot: string; unitPriceVnd: number }[]): Promise<OrderRecord>;
  findByCode(code: string): Promise<OrderRecord | null>;
  findById(id: string): Promise<OrderRecord | null>;
  listForUser(userId: string, limit: number): Promise<OrderRecord[]>;
  items(orderId: string): Promise<OrderItemRecord[]>;
  /**
   * Cập nhật có điều kiện → PAID; trả userId nếu chính lần gọi này đổi trạng thái (chống cấp quyền 2 lần).
   * `organizationId` khác null = đơn mua ghế của doanh nghiệp: quyền thuộc về nhân viên nhận ghế,
   * không phải người đứng tên đặt đơn.
   */
  markPaidIfPayable(orderId: string, paidVnd: number): Promise<{ userId: string; organizationId: string | null } | null>;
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

// ---------- Hoàn tiền (FR-COM-15, UC-16) ----------

/**
 * Một yêu cầu hoàn tiền như tầng trên được thấy.
 * KHÔNG chứa `bankAccountEnc`: số tài khoản nhận lại chỉ rời repository qua
 * `refundService.payoutAccount` (có kiểm tra quyền + ghi audit).
 */
export interface RefundRequestRecord {
  id: string; orderId: string; orderCode: string; userId: string; status: RefundStatus; reason: RefundReason;
  reasonDetail: string | null; requestedVnd: number; approvedVnd: number | null;
  bankAccountLast4: string | null; bankName: string | null; hasBankAccount: boolean;
  eligibility: RefundEligibility | null;
  reviewedBy: string | null; reviewedAt: Date | null; reviewNote: string | null;
  refundedAt: Date | null; refundTxnRef: string | null; createdAt: Date; updatedAt: Date;
}

export interface RefundCreateInput {
  orderId: string; userId: string; reason: RefundReason; reasonDetail: string | null; requestedVnd: number;
  bankAccountEnc: string; bankAccountLast4: string; bankName: string | null; eligibility: RefundEligibility;
}

export interface RefundStatusPatch {
  status: RefundStatus; reviewedBy?: string | null; reviewNote?: string | null; approvedVnd?: number | null;
  refundTxnRef?: string | null; refundedAt?: Date | null;
  /** Xóa hẳn `bank_account_enc` (bắt buộc khi đã hoàn xong hoặc đã từ chối) */
  clearBankAccount?: boolean;
}

export interface RefundRepository {
  create(input: RefundCreateInput): Promise<RefundRequestRecord>;
  findById(id: string): Promise<RefundRequestRecord | null>;
  /** Yêu cầu đang mở của một đơn – mỗi đơn chỉ được một cái */
  openForOrder(orderId: string): Promise<RefundRequestRecord | null>;
  listForUser(userId: string, limit?: number): Promise<RefundRequestRecord[]>;
  listByStatus(status?: RefundStatus, limit?: number): Promise<RefundRequestRecord[]>;
  /** Đổi trạng thái có điều kiện (chỉ khi đang ở `from`); null = người khác đã xử lý trước */
  transition(id: string, from: RefundStatus, patch: RefundStatusPatch): Promise<RefundRequestRecord | null>;
  /** Số tài khoản nhận lại ở dạng mã hóa – chỉ dùng cho người có quyền hoàn tiền */
  bankAccountCipher(id: string): Promise<string | null>;
}

/** Đếm mức tiêu thụ nội dung của một đơn để kiểm tra điều kiện tự động */
export interface RefundUsageReader { usageForOrder(orderId: string): Promise<RefundContentUsage> }

/** Mã hóa dữ liệu nhạy cảm (số tài khoản) – adapter dùng node:crypto AES-256-GCM */
export interface SecretCipher { encrypt(plain: string): string; decrypt(cipher: string): string }

/** Ghi nhật ký quản trị (`audit_logs`) */
export interface AuditWriter { write(actorId: string | null, action: string, entity: string, entityId: string, data?: unknown): Promise<void> }

export interface RefundTxRepos {
  refunds: RefundRepository;
  /** Đơn → REFUNDED + thu hồi entitlement (đặt `revoked_at`), cùng một transaction */
  refundOrder(orderId: string, note: string): Promise<boolean>;
}
export type RefundUow = <T>(fn: (r: RefundTxRepos) => Promise<T>) => Promise<T>;
