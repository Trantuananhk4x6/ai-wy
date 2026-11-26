import 'server-only';
import { getDb, transaction, type DbProvider } from '@/shared/db/client';
import { env } from '@/shared/config/env';
import { accessService } from '@/modules/access';
import { makeCheckoutService } from './application/checkout.service';
import type { CommerceRepos, UnitOfWork } from './application/ports';
import { makeEntitlementWriter, makeOrderRepository } from './infrastructure/order.repository';
import { cookieCart } from './infrastructure/cookie-cart';

/** Repository của commerce gắn với một kết nối/transaction – để module khác (payments, backoffice) dùng trong UoW */
export const commerceRepos = (db: DbProvider): CommerceRepos => ({ orders: makeOrderRepository(db), entitlements: makeEntitlementWriter(db) });

export const commerceUow: UnitOfWork = (fn) => transaction((tx) => fn(commerceRepos(() => Promise.resolve(tx))));

export const checkoutService = makeCheckoutService({
  orders: makeOrderRepository(getDb),
  uow: commerceUow,
  cart: cookieCart,
  ownership: accessService,
  config: () => ({ codePrefix: env().ORDER_CODE_PREFIX, ttlMinutes: env().ORDER_TTL_MINUTES }),
});

export { fulfillOrder } from './application/fulfillment';
export type { CommerceRepos, OrderRecord } from './application/ports';
