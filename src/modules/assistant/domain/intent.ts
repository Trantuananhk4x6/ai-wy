import { stripDiacritics } from '@/shared/lib/format';
import type { PublicCatalogProduct } from './types';

export type UserIntent =
  | 'CREATE_ORDER'
  | 'ADD_TO_CART'
  | 'APPLY_COUPON'
  | 'CHECK_CART'
  | 'CHECK_ORDERS'
  | 'CHECK_LIBRARY'
  | 'GUIDE'
  | 'RECOMMEND'
  | 'GREETING';

export interface ParsedIntent {
  intent: UserIntent;
  couponCode: string | null;
  confirmPhrase: boolean;
  wantsFreeOnly: boolean;
}

const STOP_WORDS = new Set([
  'toi', 'minh', 'ban', 'cho', 'muon', 'can', 'tim', 'xem', 'mua', 'dat', 'chot', 'don',
  'hang', 'ngay', 'luon', 'giup', 'voi', 'nhe', 'nha', 've', 'cua', 'cac', 'nhung', 'mot',
  'goi', 'nay', 'kia', 'la', 'gi', 'nao', 'hay', 'khong', 'duoc', 'them', 'vao', 'gio',
  'the', 'for', 'me', 'want', 'need', 'buy', 'order', 'checkout', 'add', 'cart', 'please',
  'about', 'how', 'with', 'and', 'this', 'that', 'help', 'show', 'find', 'a', 'an', 'to',
]);

export function extractCouponCode(text: string): string | null {
  const m = text.match(/\b(?:mã|ma|coupon|code|voucher)\s*[:#]?\s*([A-Za-z0-9_-]{4,30})\b/i);
  if (m) return m[1].toUpperCase();
  const upperToken = text.match(/\b([A-Z]{3,}[0-9]{1,4}[A-Z0-9]*)\b/);
  return upperToken ? upperToken[1] : null;
}

export function parseUserIntent(sanitizedText: string): ParsedIntent {
  const plain = stripDiacritics(sanitizedText);
  const couponCode = extractCouponCode(sanitizedText);
  const confirmPhrase = /\b(xac nhan|confirm|dong y dieu khoan|agree terms|tao ma qr|xuat ma qr|chot don ngay|dat hang ngay|place order)\b/.test(plain);
  const wantsFreeOnly = /\b(mien phi|free)\b/.test(plain) && !/\b(chot don|mua|thanh toan|pro|combo)\b/.test(plain);

  if (/^(hi|hello|hey|chao|xin chao|alo|helo)\b/.test(plain) && plain.split(/\s+/).length <= 5) {
    return { intent: 'GREETING', couponCode, confirmPhrase, wantsFreeOnly };
  }

  if (/\b(xem gio hang|gio hang|my cart|check cart|trong gio)\b/.test(plain) && !/\b(them|add|mua|chot|dat|thanh toan)\b/.test(plain)) {
    return { intent: 'CHECK_CART', couponCode, confirmPhrase, wantsFreeOnly };
  }

  if (/\b(don hang cua toi|kiem tra don|trang thai don|my orders|order status|lich su mua)\b/.test(plain)) {
    return { intent: 'CHECK_ORDERS', couponCode, confirmPhrase, wantsFreeOnly };
  }

  /*
   * "Tôi đã mua gì" khác "đơn hàng của tôi": người hỏi muốn biết mình học được gì,
   * không phải trạng thái thanh toán. Đặt SAU CHECK_ORDERS để "lịch sử mua" vẫn ra
   * danh sách đơn, và chặn trường hợp đang muốn MUA ("mua khóa nào thì tốt").
   */
  if (
    /\b(da mua|da so huu|khoa hoc cua toi|skill cua toi|thu vien cua toi|thu vien|hoc duoc gi|toi co gi|my library|my courses|purchased|i own|already bought)\b/.test(plain)
    && !/\b(nen mua|muon mua|can mua|chot don|thanh toan|gia bao nhieu|should buy|want to buy)\b/.test(plain)
  ) {
    return { intent: 'CHECK_LIBRARY', couponCode, confirmPhrase, wantsFreeOnly };
  }

  if (/\b(huong dan|cach dung|cach su dung|cach mua|cach hoc|lam sao|hoan tien|3 thiet bi|chinh sach|how to|guide|tutorial|co can ai)\b/.test(plain)) {
    return { intent: 'GUIDE', couponCode, confirmPhrase, wantsFreeOnly };
  }

  if (/\b(chot don|dat don|dat hang|thanh toan|checkout|place order|mua ngay|mua luon|tao qr|lay ma qr|vietqr)\b/.test(plain) || confirmPhrase) {
    return { intent: 'CREATE_ORDER', couponCode, confirmPhrase, wantsFreeOnly };
  }

  if (/\b(them vao gio|add to cart|bo vao gio|them san pham)\b/.test(plain)) {
    return { intent: 'ADD_TO_CART', couponCode, confirmPhrase, wantsFreeOnly };
  }

  if (couponCode && /\b(ap ma|nhap ma|dung ma|apply|coupon|voucher)\b/.test(plain)) {
    return { intent: 'APPLY_COUPON', couponCode, confirmPhrase, wantsFreeOnly };
  }

  return { intent: 'RECOMMEND', couponCode, confirmPhrase, wantsFreeOnly };
}

/** Score and rank public catalog products against a user query using Vietnamese diacritic-insensitive tokens. */
export function matchCatalogProducts(
  query: string,
  catalog: PublicCatalogProduct[],
  options: { limit?: number; includeFree?: boolean; paidOnly?: boolean } = {},
): PublicCatalogProduct[] {
  const limit = options.limit ?? 4;
  const plain = stripDiacritics(query);
  const tokens = plain
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));

  const wantsPro = /\b(pro|membership|tron doi|1 nam|3 thang|yearly|quarterly|lifetime)\b/.test(plain);
  const wantsCombo = /\b(combo|bundle|goi tiet kiem)\b/.test(plain);
  const wantsCourse = /\b(khoa hoc|course|video)\b/.test(plain);
  const wantsSkill = /\b(skill|prompt|cau lenh|ky nang)\b/.test(plain);

  const scored = catalog
    .filter((item) => (options.paidOnly ? !item.isFree && item.priceVnd > 0 : true))
    .filter((item) => (options.includeFree === false ? !item.isFree : true))
    .map((item) => {
      const hay = stripDiacritics(
        [
          item.title,
          item.subtitle,
          item.slug.replace(/-/g, ' '),
          item.categoryName ?? '',
          item.categoryKey ?? '',
          (item.goals ?? []).join(' '),
          (item.aiTools ?? []).join(' '),
        ].join(' '),
      );

      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += tok.length >= 4 ? 4 : 2;
      }

      if (wantsPro && item.kind === 'MEMBERSHIP') {
        score += 8;
        if (/\b(1 nam|yearly|365)\b/.test(plain) && item.accessDays === 365) score += 10;
        if (/\b(3 thang|quy|quarterly|90)\b/.test(plain) && item.accessDays === 90) score += 10;
        if (/\b(tron doi|lifetime)\b/.test(plain) && item.accessDays == null) score += 10;
        if (item.isFeatured) score += 2;
      }
      if (wantsCombo && item.kind === 'COMBO') score += 8;
      if (wantsCourse && item.kind === 'COURSE') score += 5;
      if (wantsSkill && item.kind === 'SKILL') score += 4;

      if (/\b(mien phi|free)\b/.test(plain) && item.isFree) score += 6;
      if (item.isFeatured && tokens.length === 0) score += 2;

      return { item, score };
    })
    .filter((x) => x.score > 0 || tokens.length === 0)
    .sort((a, b) => b.score - a.score || (b.item.isFeatured ? 1 : 0) - (a.item.isFeatured ? 1 : 0));

  return scored.slice(0, limit).map((x) => x.item);
}
