import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeContentAdminService } from './content.service';
import type { ContentRepository, PostInput, ProductInput } from './ports';

const admin = { id: 'a', email: 'a@x', role: 'ADMIN' as const };
const editor = { id: 'e', email: 'e@x', role: 'EDITOR' as const };
function setup() {
  const saved: unknown[] = [];
  const audits: string[] = [];
  const deleted: string[] = [];
  const content = {
    async saveProduct(i: ProductInput) { saved.push(i); return 'p1'; },
    async couponExists(c: string) { return c === 'TONTAI'; },
    async createCoupon() { return 'c1'; },
    async courseForEdit() { return { priceVnd: 299000 } as never; },
    async saveCourse(i: unknown) { saved.push(i); return 'c1'; },
    async savePost(i: PostInput) { saved.push(i); return i.id ?? 'post1'; },
    async deletePost(id: string) { deleted.push(id); },
  } as unknown as ContentRepository;
  return { svc: makeContentAdminService({ content, audit: async (_actor, action) => { audits.push(action); } }), saved, audits, deleted };
}
const combo = (o: Partial<ProductInput> = {}): ProductInput => ({ type: 'COMBO', priceVnd: 499000, salePriceVnd: null, saleEndsAt: null, accessDays: null, isActive: true, isFeatured: false, sortOrder: 0, items: [{ type: 'SKILL', id: 's1' }, { type: 'COURSE', id: 'c1' }], texts: { vi: { name: 'Combo', slug: '', description: '' } }, ...o });
const post = (o: Partial<PostInput> = {}): PostInput => ({
  categoryId: null, goal: 'slide-ppt', coverUrl: null, tags: ['ai'], readingMin: 5, isFeatured: false, relatedSkillId: null,
  status: 'PUBLISHED', texts: { vi: { title: 'Bài viết AI', slug: '', excerpt: 'Tóm tắt', content: '# Nội dung', metaTitle: null, metaDesc: null } }, ...o,
});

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
  await svc.saveCourse(editor, { id: 'c1', categoryId: null, level: 'BEGINNER', durationMin: 60, isProLibrary: true, includeSkills: true, teaserId: null, driveUrl: null, driveFileId: null, driveFileName: null, status: 'PUBLISHED', priceVnd: 1, skillIds: [], texts: { vi: { title: 'K', slug: '', subtitle: '', description: '', outcomes: [] } } });
  assert.deepEqual([(saved[0] as { status: string }).status, (saved[0] as { priceVnd: number }).priceVnd], ['REVIEW', 299000]);
});
test('mã giảm giá: chuẩn hóa IN HOA, chặn trùng, chặn dữ liệu sai', async () => {
  const { svc } = setup();
  const base = { percentOff: 20, amountOff: null, minSubtotalVnd: 0, maxUses: null, onePerUser: true, validFrom: null, validTo: null, note: null };
  assert.equal(await svc.createCoupon(admin, { ...base, code: ' sv20 ' }), 'c1');
  await assert.rejects(svc.createCoupon(admin, { ...base, code: 'tontai' }), { code: 'COUPON_EXISTS' });
  await assert.rejects(svc.createCoupon(admin, { ...base, code: 'X', percentOff: 200 }), { code: 'INVALID_COUPON' });
});

test('bài viết: EDITOR bị ép trạng thái REVIEW, tự gán authorId khi tạo, cần tiêu đề tiếng Việt', async () => {
  const { svc, saved, audits } = setup();
  await assert.rejects(svc.savePost(admin, post({ texts: {} })), { code: 'VI_TITLE_REQUIRED' });
  const id = await svc.savePost(editor, post());
  assert.equal(id, 'post1');
  const created = saved[0] as PostInput;
  assert.equal(created.status, 'REVIEW');
  assert.equal(created.authorId, 'e');

  await svc.savePost(admin, post({ id: 'post1', status: 'PUBLISHED' }));
  assert.equal((saved[1] as PostInput).status, 'PUBLISHED');
  assert.deepEqual(audits, ['POST_CREATE', 'POST_UPDATE']);
});

test('xóa bài viết chỉ cho phép ADMIN (content.publish) và ghi nhật ký', async () => {
  const { svc, deleted, audits } = setup();
  await assert.rejects(svc.deletePost(editor, 'post1'), { code: 'FORBIDDEN' });
  await svc.deletePost(admin, 'post1');
  assert.deepEqual(deleted, ['post1']);
  assert.deepEqual(audits, ['POST_DELETE']);
});
