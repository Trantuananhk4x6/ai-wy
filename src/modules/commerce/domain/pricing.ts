// Quy tắc giá thuần – dùng chung cho catalog (hiển thị) và commerce (tính tiền)
export interface Priced { priceVnd: number; salePriceVnd: number | null; saleEndsAt: Date | null }

/** Giá áp dụng: giá khuyến mãi khi còn hạn, ngược lại giá niêm yết */
export function effectivePrice(p: Priced, now = new Date()): number {
  if (p.salePriceVnd != null && (!p.saleEndsAt || p.saleEndsAt > now)) return p.salePriceVnd;
  return p.priceVnd;
}

/** % tiết kiệm của combo so với tổng giá lẻ (0 nếu không rẻ hơn) */
export function savingsPercent(bundlePrice: number, retailSum: number): number {
  return retailSum > bundlePrice && retailSum > 0 ? Math.round((1 - bundlePrice / retailSum) * 100) : 0;
}
