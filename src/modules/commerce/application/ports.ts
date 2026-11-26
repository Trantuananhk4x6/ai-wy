import type { GrantType, OrderStatus, ProductRef, ProductType } from '../domain/order';

export interface OrderRecord { id: string; code: string; userId: string; status: OrderStatus; subtotalVnd: number; totalVnd: number; paidVnd: number; expiresAt: Date; createdAt: Date; paidAt: Date | null; note: string | null; locale: string }
export interface CartProduct { productId: string; type: ProductType; name: string; price: number; listPrice: number; ref: ProductRef }
export interface OrderItemRecord { id: string; productId: string; nameSnapshot: string; unitPriceVnd: number; product: ProductRef }

export interface OrderRepository {
  productsForCart(productIds: string[], locale: string): Promise<CartProduct[]>;
  create(order: { code: string; userId: string; subtotalVnd: number; totalVnd: number; locale: string; status: OrderStatus; expiresAt: Date; paidAt: Date | null },
    items: { productId: string; productType: ProductType; nameSnapshot: string; unitPriceVnd: number }[]): Promise<OrderRecord>;
  findByCode(code: string): Promise<OrderRecord | null>;
  findById(id: string): Promise<OrderRecord | null>;
  listForUser(userId: string, limit: number): Promise<OrderRecord[]>;
  items(orderId: string): Promise<OrderItemRecord[]>;
  /** Cập nhật có điều kiện → PAID; trả userId nếu chính lần gọi này đổi trạng thái (chống cấp quyền 2 lần) */
  markPaidIfPayable(orderId: string, paidVnd: number): Promise<{ userId: string } | null>;
  setPartial(orderId: string, paidVnd: number): Promise<void>;
  expire(orderId: string): Promise<void>;
  setNote(orderId: string, note: string): Promise<void>;
}

export interface EntitlementWriter {
  currentMembershipEnd(userId: string): Promise<Date | null>;
  grant(input: { userId: string; type: GrantType; resourceId: string; orderItemId: string; expiresAt: Date | null }): Promise<void>;
}

export interface CommerceRepos { orders: OrderRepository; entitlements: EntitlementWriter }
/** Chạy nhiều thao tác ghi trong một transaction */
export type UnitOfWork<R = CommerceRepos> = <T>(fn: (repos: R) => Promise<T>) => Promise<T>;

export interface CartStore { read(): Promise<string[]>; write(productIds: string[]): Promise<void> }
export interface OwnershipReader { ownedKeys(userId: string): Promise<Set<string>> }
