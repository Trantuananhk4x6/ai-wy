import 'server-only';
import { getDb, transaction, type DbProvider } from '@/shared/db/client';
import { env } from '@/shared/config/env';
import { resendMailer } from '@/shared/infrastructure/mailer';
import { googleDriveClient } from '@/shared/infrastructure/google-drive';
import { localizedPath, siteUrl } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';
import { accessService } from '@/modules/access';
import { referralService } from '@/modules/growth';
import { makeB2bOrderService } from './application/b2b-order.service';
import { makeCheckoutService } from './application/checkout.service';
import { makeDriveDeliveryService, type DeliveredDriveLink, type DriveGrantRecord } from './application/drive-delivery.service';
import { makeCommerceJobs, makeOrderEvents } from './application/notifications';
import { makeRefundService } from './application/refund.service';
import type { CommerceRepos, RefundUow, UnitOfWork } from './application/ports';
import { makeEntitlementWriter, makeMembershipReader, makeNotificationLog, makeOrderMailReader, makeOrderRepository } from './infrastructure/order.repository';
import { makeCouponRepository } from './infrastructure/coupon.repository';
import { makeDriveGrantRepository } from './infrastructure/drive-grant.repository';
import { makeAuditWriter, makeRefundOrderWriter, makeRefundRepository, makeRefundUsageReader } from './infrastructure/refund.repository';
import { makeSecretCipher } from './infrastructure/secret-cipher';
import { cookieCart } from './infrastructure/cookie-cart';

/** Repository của commerce gắn với một kết nối/transaction – để module khác (payments, backoffice) dùng trong UoW */
export const commerceRepos = (db: DbProvider): CommerceRepos => ({ orders: makeOrderRepository(db), entitlements: makeEntitlementWriter(db), coupons: makeCouponRepository(db) });

export const commerceUow: UnitOfWork = (fn) => transaction((tx) => fn(commerceRepos(() => Promise.resolve(tx))));

const loc = (l: string) => (l === 'en' ? 'en' : 'vi') as Locale;
const urls = {
  checkout: (l: string, code: string) => siteUrl() + localizedPath(loc(l), { pathname: '/checkout/[code]', params: { code } }),
  library: (l: string) => siteUrl() + localizedPath(loc(l), '/account'),
  pricing: (l: string) => siteUrl() + localizedPath(loc(l), '/pricing'),
};
const log = makeNotificationLog(getDb);

export const driveDeliveryService = makeDriveDeliveryService({
  repo: makeDriveGrantRepository(getDb),
  drive: googleDriveClient,
});

/** Sự kiện đơn hàng (cấp quyền Drive + email + thưởng giới thiệu) – module khác gọi orderEvents.paid(orderId) sau khi thanh toán xong */
export const orderEvents = makeOrderEvents({
  reader: makeOrderMailReader(getDb),
  mailer: resendMailer,
  log,
  urls,
  drive: driveDeliveryService,
  // FR-GRW-01: đơn đầu của người được giới thiệu thành PAID → trả thưởng cho người giới thiệu.
  // `onOrderPaid` tự kiểm điều kiện và idempotent, nên webhook gửi lại không thưởng trùng.
  onPaid: [(orderId) => referralService.onOrderPaid(orderId)],
});

export const checkoutService = makeCheckoutService({
  orders: makeOrderRepository(getDb),
  coupons: makeCouponRepository(getDb),
  uow: commerceUow,
  cart: cookieCart,
  ownership: accessService,
  events: orderEvents,
  config: () => ({ codePrefix: env().ORDER_CODE_PREFIX, ttlMinutes: env().ORDER_TTL_MINUTES }),
});

export const commerceJobs = makeCommerceJobs({ orders: makeOrderRepository(getDb), memberships: makeMembershipReader(getDb), mailer: resendMailer, log, urls, drive: driveDeliveryService });

/** Unit of Work của hoàn tiền: đơn → REFUNDED và thu hồi entitlement cùng commit */
const refundUow: RefundUow = (fn) => transaction((tx) => {
  const db = () => Promise.resolve(tx);
  return fn({ refunds: makeRefundRepository(db), refundOrder: makeRefundOrderWriter(db) });
});

/** Hoàn tiền (FR-COM-15, UC-16) */
export const refundService = makeRefundService({
  refunds: makeRefundRepository(getDb),
  usage: makeRefundUsageReader(getDb),
  orders: makeOrderRepository(getDb),
  uow: refundUow,
  cipher: makeSecretCipher(),
  audit: makeAuditWriter(getDb),
});

/** UC-18 bước 3: ADMIN tạo đơn mua ghế cho doanh nghiệp (kèm thông tin hóa đơn) */
export const b2bOrderService = makeB2bOrderService({
  orders: makeOrderRepository(getDb),
  audit: makeAuditWriter(getDb),
  config: () => ({ codePrefix: env().ORDER_CODE_PREFIX, ttlMinutes: env().ORDER_TTL_MINUTES }),
});

export { fulfillOrder } from './application/fulfillment';
export { MAX_SEATS_PER_ORDER, normalizeInvoiceInfo, normalizeSeatCount } from './domain/b2b-order';
export type { B2bActor, PlaceOrganizationOrderInput } from './application/b2b-order.service';
export type { CommerceRepos, OrderRecord, RefundRequestRecord } from './application/ports';
export type { RefundActor, RefundRequestInput } from './application/refund.service';
export type { DriveGrantRecord, DeliveredDriveLink };
