import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fulfillOrder } from './fulfillment';
import type { CommerceRepos, OrderItemRecord } from './ports';

/**
 * Fake trong bộ nhớ cho CommerceRepos – chỉ những hàm fulfillOrder dùng tới.
 * Các hàm còn lại không được gọi; nếu gọi là test đổ, đúng như mong muốn.
 */
function fakes(order: { status: string; userId: string; organizationId: string | null }) {
  const granted: { userId: string; type: string; resourceId: string }[] = [];
  let paidCalls = 0;

  const items: OrderItemRecord[] = [{
    id: 'oi1', productId: 'p1', nameSnapshot: 'Skill viết email', unitPriceVnd: 49000,
    product: { id: 'p1', type: 'SKILL', skillId: 's1', courseId: null, resourceId: null, accessDays: null },
  }];

  const repos = {
    orders: {
      async markPaidIfPayable(_orderId: string, _paidVnd: number) {
        paidCalls++;
        // Cập nhật có điều kiện: chỉ đổi được khi còn ở trạng thái trả tiền được.
        if (!['PENDING', 'PARTIAL', 'EXPIRED'].includes(order.status)) return null;
        order.status = 'PAID';
        return { userId: order.userId, organizationId: order.organizationId };
      },
      async items() { return items; },
    },
    entitlements: {
      async currentMembershipEnd() { return null; },
      async grant(i: { userId: string; type: string; resourceId: string }) {
        granted.push({ userId: i.userId, type: i.type, resourceId: i.resourceId });
      },
    },
  } as unknown as CommerceRepos;

  return { repos, granted, order, paidCalls: () => paidCalls };
}

test('đơn cá nhân: thành PAID và cấp quyền cho người mua', async () => {
  const f = fakes({ status: 'PENDING', userId: 'u1', organizationId: null });
  assert.equal(await fulfillOrder(f.repos, 'o1', 49000), true);
  assert.equal(f.order.status, 'PAID');
  assert.deepEqual(f.granted, [{ userId: 'u1', type: 'SKILL', resourceId: 's1' }]);
});

test('đơn mua ghế doanh nghiệp: vẫn thành PAID nhưng KHÔNG cấp quyền cá nhân cho người đặt', async () => {
  const f = fakes({ status: 'PENDING', userId: 'u-admin-cong-ty', organizationId: 'org1' });
  assert.equal(await fulfillOrder(f.repos, 'o2', 4900000), true, 'tiền vẫn phải được ghi nhận');
  assert.equal(f.order.status, 'PAID');
  assert.deepEqual(f.granted, [], 'quyền thuộc nhân viên nhận ghế, không phải người đứng tên đơn');
});

test('đơn đã PAID: gọi lại không cấp quyền lần hai', async () => {
  const f = fakes({ status: 'PAID', userId: 'u1', organizationId: null });
  assert.equal(await fulfillOrder(f.repos, 'o1', 49000), false);
  assert.deepEqual(f.granted, []);
});
