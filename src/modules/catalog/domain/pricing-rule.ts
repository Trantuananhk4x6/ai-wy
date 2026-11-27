/**
 * Quy tắc giá – thuần, không IO. Tiền là số nguyên VND.
 *
 * Mục đích: không ai phải ngồi tính "combo này nên bán bao nhiêu". Khai báo
 * "rẻ hơn mua lẻ 40%, làm tròn nghìn" một lần, hệ thống tự tính cho mọi combo;
 * đổi 40% thành 35% là toàn bộ bảng giá đổi theo, không phải sửa từng sản phẩm.
 *
 * Bậc giá (price tier) KHÔNG phải hằng số trong code: nó là dữ liệu admin sửa được,
 * các hàm ở đây nhận bậc giá qua tham số. Nhờ vậy đổi chiến lược giá không cần deploy.
 */

export type PriceStrategy = 'MANUAL' | 'DISCOUNT_FROM_SUM' | 'FIXED_PER_ITEM';

export interface PricingRule {
  strategy: PriceStrategy;
  /** % rẻ hơn tổng giá mua lẻ (0–90) – dùng cho DISCOUNT_FROM_SUM */
  discountPercent: number;
  /** Giá mỗi món – dùng cho FIXED_PER_ITEM */
  perItemVnd: number;
  /** Làm tròn lên bội số này cho số đẹp (1.000 / 10.000 / 50.000); 0 = không làm tròn */
  roundToVnd: number;
  /** Sàn và trần, chặn combo rẻ bất thường khi thiếu thành viên hoặc đắt quá bậc giá */
  floorVnd: number | null;
  capVnd: number | null;
}

export const DEFAULT_PRICING_RULE: PricingRule = {
  strategy: 'MANUAL', discountPercent: 40, perItemVnd: 0, roundToVnd: 10_000, floorVnd: null, capVnd: null,
};

/**
 * Làm tròn LÊN bội số gần nhất để ra số dễ đọc (687.000 → 690.000).
 * Làm tròn lên chứ không xuống: đã giảm giá theo % rồi, không tự giảm thêm.
 */
export function roundUpVnd(value: number, step: number): number {
  if (step <= 0) return Math.max(0, Math.round(value));
  return Math.ceil(Math.max(0, value) / step) * step;
}

export interface PriceSuggestion {
  /** Tổng giá nếu mua lẻ từng món */
  sumOfPartsVnd: number;
  /** Giá đề xuất sau khi áp quy tắc, làm tròn, kẹp sàn/trần */
  suggestedVnd: number;
  /** % tiết kiệm thực tế so với mua lẻ (làm tròn xuống, không nói quá) */
  savePercent: number;
  itemCount: number;
  /** Quy tắc nào đã can thiệp – để giao diện giải thích con số, không phải hộp đen */
  notes: ('ROUNDED' | 'FLOOR_APPLIED' | 'CAP_APPLIED' | 'CAPPED_TO_SUM' | 'NO_ITEMS' | 'MANUAL')[];
}

/**
 * Giá đề xuất cho một combo từ giá các thành viên.
 * `MANUAL` vẫn trả về tổng giá lẻ và % tiết kiệm để admin thấy mình đang bán rẻ/đắt bao nhiêu.
 */
export function suggestBundlePrice(memberPricesVnd: readonly number[], rule: PricingRule, manualVnd = 0): PriceSuggestion {
  const prices = memberPricesVnd.filter((p) => Number.isFinite(p) && p > 0);
  const sumOfPartsVnd = prices.reduce((a, p) => a + p, 0);
  const notes: PriceSuggestion['notes'] = [];

  if (prices.length === 0) {
    notes.push('NO_ITEMS');
    const fallback = rule.strategy === 'MANUAL' ? Math.max(0, Math.round(manualVnd)) : Math.max(0, rule.floorVnd ?? 0);
    return { sumOfPartsVnd: 0, suggestedVnd: fallback, savePercent: 0, itemCount: 0, notes };
  }

  let raw: number;
  if (rule.strategy === 'MANUAL') {
    notes.push('MANUAL');
    raw = Math.max(0, Math.round(manualVnd));
  } else if (rule.strategy === 'FIXED_PER_ITEM') {
    raw = Math.max(0, Math.round(rule.perItemVnd)) * prices.length;
  } else {
    const pct = Math.min(90, Math.max(0, rule.discountPercent));
    raw = sumOfPartsVnd * (1 - pct / 100);
  }

  let suggested = raw;
  if (rule.strategy !== 'MANUAL' && rule.roundToVnd > 0) {
    const rounded = roundUpVnd(suggested, rule.roundToVnd);
    if (rounded !== suggested) notes.push('ROUNDED');
    suggested = rounded;
  } else {
    suggested = Math.max(0, Math.round(suggested));
  }

  if (rule.floorVnd != null && suggested < rule.floorVnd) { suggested = rule.floorVnd; notes.push('FLOOR_APPLIED'); }
  if (rule.capVnd != null && suggested > rule.capVnd) { suggested = rule.capVnd; notes.push('CAP_APPLIED'); }

  /*
   * Không bao giờ để combo đắt hơn mua lẻ: khách tự cộng ra được và mất lòng tin.
   * Luật này thắng cả sàn giá. Khi nó phải can thiệp thì nghĩa là combo chưa đủ
   * thành viên để đáng mức sàn đang đặt – báo ra `CAPPED_TO_SUM` để admin biết sàn
   * đang bị vô hiệu, chứ không im lặng.
   */
  if (suggested > sumOfPartsVnd) { suggested = sumOfPartsVnd; notes.push('CAPPED_TO_SUM'); }

  const savePercent = sumOfPartsVnd > 0 ? Math.floor(((sumOfPartsVnd - suggested) / sumOfPartsVnd) * 100) : 0;
  return { sumOfPartsVnd, suggestedVnd: suggested, savePercent, itemCount: prices.length, notes };
}

// ---------- Bậc giá ----------

/** Một bậc giá, đọc từ bảng `price_tiers` (admin sửa được, không nằm trong code) */
export interface PriceTier {
  key: string;
  minVnd: number;
  /** null = không có trần (bậc cao nhất) */
  maxVnd: number | null;
  sortOrder: number;
}

/** Bậc mà một mức giá rơi vào; không bậc nào chứa → null */
export function tierFor(priceVnd: number, tiers: readonly PriceTier[]): PriceTier | null {
  const sorted = [...tiers].sort((a, b) => a.sortOrder - b.sortOrder || a.minVnd - b.minVnd);
  return sorted.find((t) => priceVnd >= t.minVnd && (t.maxVnd == null || priceVnd <= t.maxVnd)) ?? null;
}

export type PriceWarning =
  | { code: 'BELOW_TIER'; tierKey: string; minVnd: number }
  | { code: 'ABOVE_TIER'; tierKey: string; maxVnd: number }
  | { code: 'NO_TIER' };

/**
 * Cảnh báo khi giá lệch khỏi bậc admin đã gán. Chỉ CẢNH BÁO, không chặn:
 * luôn có trường hợp đặc biệt cần bán ngoài bậc, chặn cứng chỉ làm admin bó tay.
 */
export function checkPriceTier(priceVnd: number, tier: PriceTier | null): PriceWarning | null {
  if (!tier) return { code: 'NO_TIER' };
  if (priceVnd < tier.minVnd) return { code: 'BELOW_TIER', tierKey: tier.key, minVnd: tier.minVnd };
  if (tier.maxVnd != null && priceVnd > tier.maxVnd) return { code: 'ABOVE_TIER', tierKey: tier.key, maxVnd: tier.maxVnd };
  return null;
}
