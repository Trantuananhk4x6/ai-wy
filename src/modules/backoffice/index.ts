import 'server-only';
import { getDb, transaction } from '@/shared/db/client';
import { commerceRepos, driveDeliveryService, fulfillOrder, orderEvents } from '@/modules/commerce';
import { paymentRepository, paymentRepositoryFor } from '@/modules/payments';
import { makeBackofficeService } from './application/backoffice.service';
import { makeAdminTxHelper, makeBackofficeRepository } from './infrastructure/backoffice.repository';
import { makeContentAdminService } from './application/content.service';
import { makeContentRepository } from './infrastructure/content.repository';
import { makeBundleAdminService } from './application/bundle.service';
import { makeBundleRepository } from './infrastructure/bundle.repository';
import { makeApiTokenService } from './application/api-token.service';
import { makeApiTokenRepository, tokenCrypto } from './infrastructure/api-token.repository';

const repo = makeBackofficeRepository(getDb);

export const backofficeService = makeBackofficeService({
  repo,
  payments: paymentRepository,
  onPaid: orderEvents.paid,
  onRetryDrive: (id) => driveDeliveryService.deliverForOrder(id),
  uow: (fn) => transaction((tx) => {
    const db = () => Promise.resolve(tx);
    const c = commerceRepos(db);
    const p = paymentRepositoryFor(db);
    const adminTx = makeAdminTxHelper(db);
    return fn({
      findOrderById: c.orders.findById,
      findOrderByCode: c.orders.findByCode,
      fulfill: (id, paid) => fulfillOrder(c, id, paid),
      refundOrder: adminTx.refundOrder,
      setPartial: c.orders.setPartial,
      setNote: c.orders.setNote,
      findPayment: p.findById,
      resolvePayment: p.resolve,
    });
  }),
});

export const contentAdmin = makeContentAdminService({ content: makeContentRepository(getDb), audit: repo.audit });

/** Đóng gói combo bằng luật + định giá theo quy tắc (cấu hình trong DB, không hard-code) */
export const bundleAdmin = makeBundleAdminService({ repo: makeBundleRepository(getDb), audit: repo.audit });

/**
 * Token cho máy gọi vào API (AI tự thêm bài, thêm gói, tải ảnh).
 * Token thô chỉ hiện một lần lúc tạo; database chỉ giữ băm SHA-256.
 */
export const apiTokenService = makeApiTokenService({
  repo: makeApiTokenRepository(getDb),
  crypto: tokenCrypto,
  audit: repo.audit,
});

export { API_SCOPE_LIST, DEFAULT_TOKEN_DAYS, MAX_TOKEN_DAYS } from './domain/api-token';
export type { ApiScope } from './domain/api-token';
export type { Actor, ApiTokenRecord } from './application/ports';
export type { IssuedToken } from './application/api-token.service';
export type { BundleConfigRecord, BundleFacets, PriceTierInput, PriceTierRecord } from './application/ports';
export type { BundlePreview } from './application/bundle.service';
