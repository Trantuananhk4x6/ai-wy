import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDomainError } from '@/shared/lib/errors';
import { makeB2bOrderService, type B2bActor } from './b2b-order.service';
import type { CartProduct, OrderRepository } from './ports';

const ADMIN: B2bActor = { id: 'u-admin', email: 'admin@wyskil.com', role: 'ADMIN' };
const SUPPORT: B2bActor = { id: 'u-cskh', email: 'cskh@wyskil.com', role: 'SUPPORT' };
const EDITOR: B2bActor = { id: 'u-bt', email: 'bientap@wyskil.com', role: 'EDITOR' };
const MEMBER: B2bActor = { id: 'u1', email: 'hv@wyskil.com', role: 'MEMBER' };

const PRO: CartProduct = {
  productId: 'p-pro', type: 'MEMBERSHIP', name: 'Wyskil Pro 1 năm', price: 1_200_000, listPrice: 1_500_000,
  ref: { id: 'p-pro', type: 'MEMBERSHIP', skillId: null, courseId: null, resourceId: null, accessDays: 365 },
};

/** Fake trong bộ nhớ – không cần database */
function fakes(products: CartProduct[] = [PRO]) {
  const created: { order: Record<string, unknown>; items: { productId: string; unitPriceVnd: number }[] }[] = [];
  const audits: { action: string; data: unknown }[] = [];

  const orders = {
    async productsForCart(ids: string[]) { return products.filter((p) => ids.includes(p.productId)); },
    async create(order: Record<string, unknown>, items: { productId: string; unitPriceVnd: number }[]) {
      created.push({ order, items });
      return { id: `o${created.length}`, ...order } as never;
    },
  } as unknown as OrderRepository;

  const service = makeB2bOrderService({
    orders,
    audit: { async write(_a, action, _e, _id, data) { audits.push({ action, data }); } },
    config: () => ({ codePrefix: 'WYS', ttlMinutes: 30 }),
  });

  return { service, created, audits };
}

const input = (over: Partial<Parameters<ReturnType<typeof fakes>['service']['placeOrganizationOrder']>[1]> = {}) =>
  ({ organizationId: 'org1', buyerUserId: 'u-chu-cong-ty', productId: 'p-pro', seats: 25, ...over });

const code = async (fn: () => Promise<unknown>) => {
  try { await fn(); return 'NO_ERROR'; } catch (e) { return isDomainError(e) ? e.code : `THROWN:${String(e)}`; }
};

test('ADMIN tạo đơn 25 ghế: mỗi ghế một dòng, tổng = giá × số ghế, đơn mang organization_id', async () => {
  const f = fakes();
  const order = await f.service.placeOrganizationOrder(ADMIN, input());

  assert.equal(f.created.length, 1);
  const { order: row, items } = f.created[0];
  assert.equal(items.length, 25, 'order_items không có cột số lượng nên số dòng chính là số ghế');
  assert.equal(row.organizationId, 'org1');
  assert.equal(row.subtotalVnd, 1_200_000 * 25);
  assert.equal(row.totalVnd, 1_200_000 * 25);
  assert.equal(row.discountVnd, 0);
  assert.equal(row.couponCode, null);
  assert.equal(row.status, 'PENDING');
  assert.match(String(row.code), /^WYS\d{8}$/);
  assert.ok(order.id);
  assert.deepEqual(f.audits.map((a) => a.action), ['B2B_ORDER_CREATE']);
});

test('chỉ ADMIN được tạo đơn B2B', async () => {
  for (const actor of [SUPPORT, EDITOR, MEMBER]) {
    assert.equal(await code(() => fakes().service.placeOrganizationOrder(actor, input())), 'FORBIDDEN', `phải chặn ${actor.role}`);
  }
});

test('thông tin hóa đơn chỉ giữ 4 trường cho phép, khóa lạ bị bỏ', async () => {
  const f = fakes();
  await f.service.placeOrganizationOrder(ADMIN, input({
    invoiceInfo: { companyName: ' Công ty ABC ', taxCode: '0312345678', role: 'ADMIN', seatsTotal: 9999 },
  }));
  assert.deepEqual(f.created[0].order.invoiceInfo, { companyName: 'Công ty ABC', taxCode: '0312345678' });
});

test('không có thông tin hóa đơn thì lưu null, không lưu object trống', async () => {
  const f = fakes();
  await f.service.placeOrganizationOrder(ADMIN, input({ invoiceInfo: { companyName: '  ' } }));
  assert.equal(f.created[0].order.invoiceInfo, null);
});

test('chặn dữ liệu sai: số ghế, tổ chức, người mua, sản phẩm không tồn tại', async () => {
  assert.equal(await code(() => fakes().service.placeOrganizationOrder(ADMIN, input({ seats: 0 }))), 'SEATS_INVALID');
  assert.equal(await code(() => fakes().service.placeOrganizationOrder(ADMIN, input({ seats: 1.5 }))), 'SEATS_INVALID');
  assert.equal(await code(() => fakes().service.placeOrganizationOrder(ADMIN, input({ seats: 100_000 }))), 'SEATS_INVALID');
  assert.equal(await code(() => fakes().service.placeOrganizationOrder(ADMIN, input({ organizationId: '  ' }))), 'ORGANIZATION_REQUIRED');
  assert.equal(await code(() => fakes().service.placeOrganizationOrder(ADMIN, input({ buyerUserId: '' }))), 'BUYER_REQUIRED');
  assert.equal(await code(() => fakes().service.placeOrganizationOrder(ADMIN, input({ productId: 'khong-co' }))), 'PRODUCT_NOT_FOUND');
});

test('mã đơn trùng thì sinh lại, không báo lỗi ra ngoài', async () => {
  const f = fakes();
  let lan = 0;
  const orders = {
    async productsForCart() { return [PRO]; },
    async create(order: Record<string, unknown>) {
      if (++lan === 1) throw new Error('UNIQUE constraint failed: orders.code');
      return { id: 'o1', ...order } as never;
    },
  } as unknown as OrderRepository;
  const service = makeB2bOrderService({
    orders,
    audit: { async write() {} },
    config: () => ({ codePrefix: 'WYS', ttlMinutes: 30 }),
  });
  assert.ok((await service.placeOrganizationOrder(ADMIN, input())).id);
  assert.equal(lan, 2, 'phải thử lại đúng một lần');
  void f;
});
