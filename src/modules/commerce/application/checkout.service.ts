import { DomainError } from '@/shared/lib/errors';
import { isExpired, newOrderCode, productKey } from '../domain/order';
import { fulfillOrder } from './fulfillment';
import type { CartStore, OrderRepository, OwnershipReader, UnitOfWork } from './ports';

type Deps = {
  orders: OrderRepository; uow: UnitOfWork; cart: CartStore; ownership: OwnershipReader;
  config: () => { codePrefix: string; ttlMinutes: number };
};

export function makeCheckoutService(d: Deps) {
  async function lines(locale: string, userId?: string | null) {
    const ids = await d.cart.read();
    if (!ids.length) return [];
    const [products, owned] = await Promise.all([d.orders.productsForCart(ids, locale), userId ? d.ownership.ownedKeys(userId) : Promise.resolve(new Set<string>())]);
    // Membership luôn mua được (để gia hạn); món đã sở hữu không tính tiền (FR-COM-06)
    return products.map((p) => ({ ...p, owned: p.type !== 'MEMBERSHIP' && owned.has(productKey(p.ref)) }));
  }

  return {
    cartLines: lines,
    async cartCount() { return (await d.cart.read()).length; },
    async add(productId: string) { if (productId) await d.cart.write([...(await d.cart.read()), productId]); },
    async remove(productId: string) { await d.cart.write((await d.cart.read()).filter((x) => x !== productId)); },

    /** UC-06: tạo đơn PENDING từ giỏ, khóa giá; tổng 0đ → cấp quyền ngay */
    async placeOrder(userId: string, locale: string) {
      const payable = (await lines(locale, userId)).filter((l) => !l.owned);
      if (!payable.length) throw new DomainError('EMPTY_CART');
      const subtotal = payable.reduce((a, l) => a + l.price, 0);
      const { codePrefix, ttlMinutes } = d.config();
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const order = await d.uow(async (r) => {
            const o = await r.orders.create({
              code: newOrderCode(codePrefix), userId, subtotalVnd: subtotal, totalVnd: subtotal, locale,
              status: 'PENDING', paidAt: null, expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
            }, payable.map((l) => ({ productId: l.productId, productType: l.type, nameSnapshot: l.name, unitPriceVnd: l.price })));
            if (subtotal === 0) await fulfillOrder(r, o.id, 0);
            return o;
          });
          await d.cart.write([]);
          return order;
        } catch (e) {
          if (/unique|duplicate/i.test(String(e))) continue; // trùng mã đơn → sinh mã khác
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
