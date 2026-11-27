import { DomainError } from '@/shared/lib/errors';
import { isExpired, newOrderCode, productKey } from '../domain/order';
import { evaluateCoupon, normalizeCode } from '../domain/coupon';
import { fulfillOrder } from './fulfillment';
import type { CartStore, CouponRepository, OrderEvents, OrderRepository, OwnershipReader, UnitOfWork } from './ports';

type Deps = {
  orders: OrderRepository; coupons: CouponRepository; uow: UnitOfWork; cart: CartStore; ownership: OwnershipReader;
  events: OrderEvents; config: () => { codePrefix: string; ttlMinutes: number };
};

export function makeCheckoutService(d: Deps) {
  async function lines(locale: string, userId?: string | null) {
    const ids = await d.cart.read();
    if (!ids.length) return [];
    const [products, owned] = await Promise.all([d.orders.productsForCart(ids, locale), userId ? d.ownership.ownedKeys(userId) : Promise.resolve(new Set<string>())]);
    // Membership luôn mua được (để gia hạn); món đã sở hữu không tính tiền (FR-COM-06)
    return products.map((p) => ({ ...p, owned: p.type !== 'MEMBERSHIP' && owned.has(productKey(p.ref)) }));
  }

  async function quote(code: string | null, subtotal: number, userId?: string | null) {
    if (!code) return null;
    const c = await d.coupons.findByCode(code);
    const used = c && userId ? await d.coupons.usedByUser(c.id, userId) : false;
    const r = evaluateCoupon(c, subtotal, used, userId ?? null);
    return r.ok ? { code, discount: r.discount, error: null } : { code, discount: 0, error: r.error };
  }

  return {
    cartLines: lines,
    async cartCount() { return (await d.cart.read()).length; },
    async add(productId: string) { if (productId) await d.cart.write([...(await d.cart.read()), productId]); },
    async remove(productId: string) { await d.cart.write((await d.cart.read()).filter((x) => x !== productId)); },

    /** Giỏ hàng kèm mã giảm giá đang áp và tổng tiền */
    async summary(locale: string, userId?: string | null) {
      const items = await lines(locale, userId);
      const subtotal = items.filter((l) => !l.owned).reduce((a, l) => a + l.price, 0);
      const coupon = await quote(await d.cart.readCoupon(), subtotal, userId);
      return { items, subtotal, coupon, total: subtotal - (coupon?.discount ?? 0) };
    },

    async applyCoupon(raw: string, locale: string, userId?: string | null) {
      const code = normalizeCode(raw);
      if (!code) throw new DomainError('COUPON_NOT_FOUND');
      const items = await lines(locale, userId);
      const q = await quote(code, items.filter((l) => !l.owned).reduce((a, l) => a + l.price, 0), userId);
      if (q?.error) throw new DomainError(q.error);
      await d.cart.writeCoupon(code);
    },
    async removeCoupon() { await d.cart.writeCoupon(null); },

    /** UC-06: tạo đơn PENDING từ giỏ, khóa giá, áp mã (trừ lượt trong cùng transaction); tổng 0đ → cấp quyền ngay */
    async placeOrder(userId: string, locale: string) {
      const payable = (await lines(locale, userId)).filter((l) => !l.owned);
      if (!payable.length) throw new DomainError('EMPTY_CART');
      const subtotal = payable.reduce((a, l) => a + l.price, 0);
      const couponCode = await d.cart.readCoupon();
      const { codePrefix, ttlMinutes } = d.config();

      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const order = await d.uow(async (r) => {
            let discount = 0;
            let coupon: { id: string } | null = null;
            if (couponCode) {
              const c = await r.coupons.findByCode(couponCode);
              const v = evaluateCoupon(c, subtotal, c ? await r.coupons.usedByUser(c.id, userId) : false, userId);
              if (!v.ok) throw new DomainError(v.error);
              discount = v.discount; coupon = c;
            }
            const total = subtotal - discount;
            const o = await r.orders.create({
              code: newOrderCode(codePrefix), userId, subtotalVnd: subtotal, discountVnd: discount, couponCode: coupon ? couponCode : null,
              totalVnd: total, locale, status: 'PENDING', paidAt: null, expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
            }, payable.map((l) => ({ productId: l.productId, productType: l.type, nameSnapshot: l.name, unitPriceVnd: l.price })));
            if (coupon && !(await r.coupons.redeem(coupon.id, userId, o.id))) throw new DomainError('COUPON_USED_UP');
            if (total === 0) await fulfillOrder(r, o.id, 0);
            return { ...o, free: total === 0 };
          });
          await d.cart.write([]);
          await d.cart.writeCoupon(null);
          if (order.free) await d.events.paid(order.id); else await d.events.placed(order.id);
          return order;
        } catch (e) {
          if (/unique|duplicate/i.test(String(e)) && !(e instanceof DomainError)) continue; // trùng mã đơn → sinh mã khác
          if (e instanceof DomainError && e.code.startsWith('COUPON_')) await d.cart.writeCoupon(null);
          throw e;
        }
      }
      throw new DomainError('ORDER_CODE_EXHAUSTED');
    },

    /** Đơn của chính người dùng; tự chuyển EXPIRED khi quá hạn */
    async orderForUser(code: string, userId: string) {
      const o = await d.orders.findByCode(code);
      if (!o || o.userId !== userId) return null;
      if (isExpired(o)) { await d.orders.expire(o.id); return { ...o, status: 'EXPIRED' as const }; }
      return o;
    },
    async orderItems(orderId: string) { return d.orders.items(orderId); },
    async ordersForUser(userId: string) { return d.orders.listForUser(userId, 20); },
  };
}
export type CheckoutService = ReturnType<typeof makeCheckoutService>;
