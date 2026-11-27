import type { ChatTurnInput, LocaleCode, PublicCatalogProduct } from '../domain/types';

export type AssistantUser = {
  id: string;
  name: string;
} | null;

export interface AssistantCatalogReader {
  listPublicProducts(locale: LocaleCode): Promise<PublicCatalogProduct[]>;
}

export interface AssistantCommercePort {
  cartSummary(
    locale: LocaleCode,
    userId?: string | null,
  ): Promise<{
    items: {
      productId: string;
      type: 'SKILL' | 'COURSE' | 'RESOURCE' | 'COMBO' | 'MEMBERSHIP';
      name: string;
      price: number;
      listPrice: number;
      owned: boolean;
    }[];
    subtotal: number;
    coupon: { code: string; discount: number; error: string | null } | null;
    total: number;
  }>;
  addToCart(productId: string): Promise<void>;
  removeFromCart(productId: string): Promise<void>;
  applyCoupon(code: string, locale: LocaleCode, userId?: string | null): Promise<void>;
  removeCoupon(): Promise<void>;
  placeOrder(
    userId: string,
    locale: LocaleCode,
  ): Promise<{
    id: string;
    code: string;
    status: string;
    subtotalVnd: number;
    discountVnd: number;
    couponCode: string | null;
    totalVnd: number;
    expiresAt: Date;
    free: boolean;
  }>;
  orderItems(orderId: string): Promise<{ nameSnapshot: string; unitPriceVnd: number }[]>;
  recentOrders(userId: string): Promise<{ code: string; status: string; totalVnd: number; createdAt: Date }[]>;
}

/**
 * Thư viện của người dùng: những gì họ ĐÃ có quyền xem.
 *
 * Trợ lý cần biết cái này vì hai lý do: trả lời được "tôi đã mua khóa nào",
 * và không chào bán lại thứ người ta đã có — chào bán trùng là cách nhanh nhất
 * làm khách mất lòng tin vào lời tư vấn.
 */
export interface AssistantLibraryPort {
  owned(userId: string, locale: LocaleCode): Promise<{
    courses: { id: string; title: string; slug: string }[];
    skills: { id: string; title: string; slug: string }[];
    resources: { id: string; title: string; slug: string }[];
    membershipUntil: Date | null;
  }>;
}

export interface AssistantPaymentPort {
  qrImage(orderCode: string, amountVnd: number): Promise<string>;
  bankInfo(): { bank: string; accountNo: string; accountName: string };
}

export interface AssistantLlmPort {
  isEnabled(): boolean;
  complete(input: {
    systemPrompt: string;
    wrappedUserMessage: string;
    contextJson: string;
    history: ChatTurnInput[];
  }): Promise<unknown | null>;
}

export interface AssistantRateLimiter {
  allow(key: string): boolean;
}

export interface AssistantUrlBuilder {
  checkout(locale: LocaleCode, code: string): string;
  library(locale: LocaleCode): string;
  login(locale: LocaleCode, nextPath: string): string;
  staticPaths(locale: LocaleCode): {
    skills: string;
    courses: string;
    pricing: string;
    cart: string;
    needAi: string;
    account: string;
  };
}

export interface SecurityLogger {
  warn(message: string, meta?: Record<string, unknown>): void;
}
