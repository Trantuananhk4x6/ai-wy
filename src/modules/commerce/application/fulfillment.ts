import { grantExpiry, grantTarget } from '../domain/order';
import type { CommerceRepos } from './ports';

/**
 * Chuyển đơn sang PAID (có điều kiện) và cấp quyền cho mọi dòng.
 * PHẢI gọi bên trong UnitOfWork để việc đổi trạng thái và cấp quyền cùng commit.
 * Trả true nếu chính lần gọi này làm đơn thành PAID.
 */
export async function fulfillOrder(repos: CommerceRepos, orderId: string, paidVnd: number, now = new Date()): Promise<boolean> {
  const changed = await repos.orders.markPaidIfPayable(orderId, paidVnd);
  if (!changed) return false;
  for (const item of await repos.orders.items(orderId)) {
    const target = grantTarget(item.product);
    const membershipEnd = item.product.type === 'MEMBERSHIP' ? await repos.entitlements.currentMembershipEnd(changed.userId) : null;
    await repos.entitlements.grant({
      userId: changed.userId, type: target.type, resourceId: target.id, orderItemId: item.id,
      expiresAt: grantExpiry(item.product, now, membershipEnd),
    });
  }
  return true;
}
