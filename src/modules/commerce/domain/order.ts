// Quy tắc đơn hàng thuần (không IO) – SRS mục 5.7
export type OrderStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED';
export type ProductType = 'SKILL' | 'COURSE' | 'RESOURCE' | 'COMBO' | 'MEMBERSHIP';
export type GrantType = 'SKILL' | 'COURSE' | 'RESOURCE' | 'PACKAGE' | 'MEMBERSHIP';

export interface ProductRef { id: string; type: ProductType; skillId: string | null; courseId: string | null; resourceId: string | null; accessDays: number | null }

/** Mã đơn = tiền tố + 8 chữ số cố định, khớp “cấu trúc mã thanh toán” trên SePay */
export function newOrderCode(prefix: string, rand: () => number = Math.random): string {
  return prefix.toUpperCase() + String(Math.floor(rand() * 1e8)).padStart(8, '0');
}

/** Sản phẩm → loại quyền + id tài nguyên được cấp */
export function grantTarget(p: ProductRef): { type: GrantType; id: string } {
  switch (p.type) {
    case 'SKILL': return { type: 'SKILL', id: p.skillId! };
    case 'COURSE': return { type: 'COURSE', id: p.courseId! };
    case 'RESOURCE': return { type: 'RESOURCE', id: p.resourceId! };
    case 'COMBO': return { type: 'PACKAGE', id: p.id };
    default: return { type: 'MEMBERSHIP', id: p.id };
  }
}
export const productKey = (p: ProductRef) => { const g = grantTarget(p); return `${g.type}:${g.id}`; };

/** Hạn quyền: membership cộng dồn từ max(hạn cũ, hôm nay); sản phẩm khác tính từ hôm nay; null = trọn đời */
export function grantExpiry(p: ProductRef, now: Date, currentMembershipEnd: Date | null): Date | null {
  if (!p.accessDays) return null;
  const base = p.type === 'MEMBERSHIP' && currentMembershipEnd && currentMembershipEnd > now ? currentMembershipEnd : now;
  return new Date(base.getTime() + p.accessDays * 86_400_000);
}

export const PAYABLE: OrderStatus[] = ['PENDING', 'PARTIAL'];

/** Một khoản tiền về có trả đủ đơn không */
export function paymentVerdict(order: { status: OrderStatus; totalVnd: number; paidVnd: number; expiresAt: Date } | null, amount: number, now = new Date()):
  { ok: true; paid: number } | { ok: false; reason: 'NO_ORDER' | 'ALREADY_PAID' | 'NOT_PAYABLE' | 'EXPIRED' | 'PARTIAL'; paid?: number } {
  if (!order) return { ok: false, reason: 'NO_ORDER' };
  if (order.status === 'PAID') return { ok: false, reason: 'ALREADY_PAID' };
  if (!PAYABLE.includes(order.status)) return { ok: false, reason: 'NOT_PAYABLE' };
  if (order.status === 'PENDING' && order.expiresAt < now) return { ok: false, reason: 'EXPIRED' };
  const paid = order.paidVnd + amount;
  if (paid < order.totalVnd) return { ok: false, reason: 'PARTIAL', paid };
  return { ok: true, paid };
}

export const isExpired = (o: { status: OrderStatus; expiresAt: Date }, now = new Date()) => o.status === 'PENDING' && o.expiresAt < now;
