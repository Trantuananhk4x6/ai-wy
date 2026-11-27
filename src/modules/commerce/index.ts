import 'server-only';
import { getDb, transaction, type DbProvider } from '@/shared/db/client';
import { env } from '@/shared/config/env';
import { resendMailer } from '@/shared/infrastructure/mailer';
import { googleDriveClient } from '@/shared/infrastructure/google-drive';
import { localizedPath, siteUrl } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';
import { accessService } from '@/modules/access';
import { makeCheckoutService } from './application/checkout.service';
import { makeDriveDeliveryService, type DeliveredDriveLink, type DriveGrantRecord } from './application/drive-delivery.service';
import { makeCommerceJobs, makeOrderEvents } from './application/notifications';
import type { CommerceRepos, UnitOfWork } from './application/ports';
import { makeEntitlementWriter, makeMembershipReader, makeNotificationLog, makeOrderMailReader, makeOrderRepository } from './infrastructure/order.repository';
import { makeCouponRepository } from './infrastructure/coupon.repository';
import { makeDriveGrantRepository } from './infrastructure/drive-grant.repository';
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

/** Sự kiện đơn hàng (cấp quyền Drive + email) – module khác gọi orderEvents.paid(orderId) sau khi thanh toán xong */
export const orderEvents = makeOrderEvents({ reader: makeOrderMailReader(getDb), mailer: resendMailer, log, urls, drive: driveDeliveryService });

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

export { fulfillOrder } from './application/fulfillment';
export type { CommerceRepos, OrderRecord } from './application/ports';
export type { DriveGrantRecord, DeliveredDriveLink };
