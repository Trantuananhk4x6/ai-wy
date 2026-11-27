import { grantExpiry, grantTarget } from '../domain/order';
import type { CommerceRepos } from './ports';

/**
 * Chuyển đơn sang PAID (có điều kiện) và cấp quyền cho mọi dòng.
 * PHẢI gọi bên trong UnitOfWork để việc đổi trạng thái và cấp quyền cùng commit.
 * Trả true nếu chính lần gọi này làm đơn thành PAID.
 *
 * Đơn mua ghế của doanh nghiệp (UC-18) chỉ được ghi nhận đã trả tiền; quyền KHÔNG
 * cấp cho người đứng tên đặt đơn, mà cấp cho từng nhân viên khi họ nhận ghế
 * (`teams.claimSeat`). Nếu cấp ở đây thì người mua tự nhiên có thêm quyền cá nhân.
 */
export async function fulfillOrder(repos: CommerceRepos, orderId: string, paidVnd: number, now = new Date()): Promise<boolean> {
  const changed = await repos.orders.markPaidIfPayable(orderId, paidVnd);
  if (!changed) return false;
  if (changed.organizationId) return true;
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
