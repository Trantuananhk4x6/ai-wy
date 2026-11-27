export type LocaleCode = 'vi' | 'en';

export type SecurityBlockedReason =
  | 'EMPTY'
  | 'TOO_LONG'
  | 'PROMPT_INJECTION'
  | 'CONTEXT_INJECTION'
  | 'SECRET_PROBE'
  | 'PRIVILEGE_BYPASS';

export interface SecurityInspection {
  ok: boolean;
  sanitized: string;
  blockedReason?: SecurityBlockedReason;
  matchedRule?: string;
}

export type CatalogItemKind = 'SKILL' | 'COURSE' | 'COMBO' | 'MEMBERSHIP' | 'RESOURCE';

/** Public-only catalog summary. Never carries promptBody, videoId, setupGuide, or driveUrl. */
export interface PublicCatalogProduct {
  productId: string;
  kind: CatalogItemKind;
  slug: string;
  title: string;
  subtitle: string;
  priceVnd: number;
  listPriceVnd: number;
  isFree: boolean;
  isFeatured?: boolean;
  accessDays?: number | null;
  categoryKey?: string | null;
  categoryName?: string | null;
  goals?: string[];
  aiTools?: string[];
  href: string;
}

export interface CartItemView {
  productId: string;
  type: CatalogItemKind;
  name: string;
  priceVnd: number;
  listPriceVnd: number;
  owned: boolean;
}

export interface OrderDraftView {
  items: CartItemView[];
  subtotalVnd: number;
  discountVnd: number;
  totalVnd: number;
  couponCode: string | null;
  couponError: string | null;
  requiresLogin: boolean;
  canCheckout: boolean;
}

export interface OrderPaymentView {
  code: string;
  status: string;
  totalVnd: number;
  subtotalVnd: number;
  discountVnd: number;
  couponCode: string | null;
  free: boolean;
  expiresAt: string;
  qrUrl: string | null;
  bank: string;
  accountNo: string;
  accountName: string;
  checkoutHref: string;
  libraryHref: string;
  items: { name: string; priceVnd: number }[];
}

export interface GuideLink {
  label: string;
  href: string;
}

export interface AssistantReply {
  reply: string;
  locale: LocaleCode;
  securityBlocked?: boolean;
  blockedReason?: SecurityBlockedReason;
  recommendations: PublicCatalogProduct[];
  orderDraft?: OrderDraftView | null;
  payment?: OrderPaymentView | null;
  quickLinks: GuideLink[];
  suggestions: string[];
  mode: 'llm' | 'concierge' | 'guard';
}

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}
