import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeContentAdminService } from './content.service';
import type { ContentRepository, ProductInput } from './ports';

const admin = { id: 'a', email: 'a@x', role: 'ADMIN' as const };
const editor = { id: 'e', email: 'e@x', role: 'EDITOR' as const };
function setup() {
  const saved: unknown[] = [];
  const content = {
    async saveProduct(i: ProductInput) { saved.push(i); return 'p1'; },
    async couponExists(c: string) { return c === 'TONTAI'; },
    async createCoupon() { return 'c1'; },
    async courseForEdit() { return { priceVnd: 299000 } as never; },
    async saveCourse(i: unknown) { saved.push(i); return 'c1'; },
  } as unknown as ContentRepository;
  return { svc: makeContentAdminService({ content, audit: async () => {} }), saved };
}
const combo = (o: Partial<ProductInput> = {}): ProductInput => ({ type: 'COMBO', priceVnd: 499000, salePriceVnd: null, saleEndsAt: null, accessDays: null, isActive: true, isFeatured: false, sortOrder: 0, items: [{ type: 'SKILL', id: 's1' }, { type: 'COURSE', id: 'c1' }], texts: { vi: { name: 'Combo', slug: '', description: '' } }, ...o });

test('combo cần ≥ 2 thành phần; giá KM phải thấp hơn giá gốc', async () => {
  const { svc } = setup();
  await assert.rejects(svc.saveProduct(admin, combo({ items: [{ type: 'SKILL', id: 's1' }] })), { code: 'COMBO_NEEDS_2_ITEMS' });
  await assert.rejects(svc.saveProduct(admin, combo({ salePriceVnd: 600000 })), { code: 'INVALID_PRICE' });
  assert.equal(await svc.saveProduct(admin, combo()), 'p1');
});
test('biên tập viên không được sửa giá/combo/mã giảm giá', async () => {
  const { svc } = setup();
  await assert.rejects(svc.saveProduct(editor, combo()), { code: 'FORBIDDEN' });
  await assert.rejects(svc.coupons(editor), { code: 'FORBIDDEN' });
});
test('biên tập viên sửa khóa học → giữ giá cũ, trạng thái REVIEW', async () => {
  const { svc, saved } = setup();
  await svc.saveCourse(editor, { id: 'c1', categoryId: null, level: 'BEGINNER', durationMin: 60, isProLibrary: true, includeSkills: true, teaserId: null, status: 'PUBLISHED', priceVnd: 1, skillIds: [], texts: { vi: { title: 'K', slug: '', subtitle: '', description: '', outcomes: [] } } });
  assert.deepEqual([(saved[0] as { status: string }).status, (saved[0] as { priceVnd: number }).priceVnd], ['REVIEW', 299000]);
});
test('mã giảm giá: chuẩn hóa IN HOA, chặn trùng, chặn dữ liệu sai', async () => {
  const { svc } = setup();
  const base = { percentOff: 20, amountOff: null, minSubtotalVnd: 0, maxUses: null, onePerUser: true, validFrom: null, validTo: null, note: null };
  assert.equal(await svc.createCoupon(admin, { ...base, code: ' sv20 ' }), 'c1');
  await assert.rejects(svc.createCoupon(admin, { ...base, code: 'tontai' }), { code: 'COUPON_EXISTS' });
  await assert.rejects(svc.createCoupon(admin, { ...base, code: 'X', percentOff: 200 }), { code: 'INVALID_COUPON' });
});
