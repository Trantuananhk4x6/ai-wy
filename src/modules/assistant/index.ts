import 'server-only';
import { getDb } from '@/shared/db/client';
import type { Locale } from '@/shared/i18n/routing';
import { logger } from '@/shared/lib/logger';
import { localizedPath } from '@/shared/lib/seo';
import { accessService } from '@/modules/access';
import { catalogService } from '@/modules/catalog';
import { checkoutService } from '@/modules/commerce';
import { bankInfo, qrImage } from '@/modules/payments';
import { makeAssistantService } from './application/assistant.service';
import { makeAssistantCatalogReader } from './infrastructure/catalog.adapter';
import { makeLlmAdapter } from './infrastructure/llm.adapter';
import { makeSlidingRateLimiter } from './infrastructure/rate-limiter';

const toLoc = (l: string): Locale => (l === 'en' ? 'en' : 'vi');

export const assistantService = makeAssistantService({
  catalog: makeAssistantCatalogReader(getDb),
  commerce: {
    cartSummary: (locale, userId) => checkoutService.summary(locale, userId),
    addToCart: (productId) => checkoutService.add(productId),
    removeFromCart: (productId) => checkoutService.remove(productId),
    applyCoupon: (code, locale, userId) => checkoutService.applyCoupon(code, locale, userId),
    removeCoupon: () => checkoutService.removeCoupon(),
    placeOrder: (userId, locale) => checkoutService.placeOrder(userId, locale),
    orderItems: (orderId) => checkoutService.orderItems(orderId),
    recentOrders: (userId) => checkoutService.ordersForUser(userId),
  },
  /**
   * Thư viện của người dùng. Dùng lại `accessService.library` nên quyền ở đây luôn
   * khớp với quyền thật khi mở trang học – không có đường nào lệch nhau.
   */
  library: {
    async owned(userId, locale) {
      const lib = await accessService.library(userId);
      const { courses, skills, resources } = await catalogService.titlesByIds(
        toLoc(locale), lib.courseIds, lib.skillIds, lib.resourceIds,
      );
      return { courses, skills, resources, membershipUntil: lib.membership?.expiresAt ?? null };
    },
  },
  payments: {
    qrImage,
    bankInfo,
  },
  llm: makeLlmAdapter(),
  limiter: makeSlidingRateLimiter(30, 60_000),
  urls: {
    checkout: (locale, code) => localizedPath(toLoc(locale), { pathname: '/checkout/[code]', params: { code } }),
    library: (locale) => localizedPath(toLoc(locale), '/account'),
    login: (locale, nextPath) => `${localizedPath(toLoc(locale), '/login')}?next=${encodeURIComponent(nextPath)}`,
    staticPaths: (locale) => {
      const l = toLoc(locale);
      return {
        skills: localizedPath(l, '/skills'),
        courses: localizedPath(l, '/courses'),
        pricing: localizedPath(l, '/pricing'),
        cart: localizedPath(l, '/cart'),
        needAi: localizedPath(l, '/tools/need-ai'),
        account: localizedPath(l, '/account'),
      };
    },
  },
  logger: {
    warn: (msg, meta) => logger.warn(msg, meta),
  },
});

export type {
  AssistantReply,
  OrderDraftView,
  OrderPaymentView,
  PublicCatalogProduct,
} from './domain/types';
