import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_BUNDLE_RULE, diffBundleMembers, matchesBundleRule, resolveBundleMembers,
  type BundleCandidate, type BundleRule,
} from './bundle-rule';

const item = (over: Partial<BundleCandidate> & { productId: string }): BundleCandidate => ({
  itemType: 'SKILL', itemId: `s-${over.productId}`, name: over.productId,
  categoryKey: 'office', level: 'BEGINNER', professions: ['office'], goals: ['reporting'],
  priceVnd: 199_000, isActive: true, isFree: false, ...over,
});

const rule = (over: Partial<BundleRule> = {}): BundleRule => ({ ...EMPTY_BUNDLE_RULE, mode: 'RULE', ...over });

test('tiêu chí rỗng = không lọc, không phải không khớp gì', () => {
  assert.equal(matchesBundleRule(item({ productId: 'p1' }), rule()), true);
});

test('trong cùng tiêu chí là HOẶC, giữa các tiêu chí là VÀ', () => {
  const r = rule({ categoryKeys: ['office', 'sales'], levels: ['BEGINNER'] });
  assert.equal(matchesBundleRule(item({ productId: 'p1', categoryKey: 'sales' }), r), true);
  assert.equal(matchesBundleRule(item({ productId: 'p2', categoryKey: 'legal' }), r), false, 'khác nhóm → loại');
  assert.equal(matchesBundleRule(item({ productId: 'p3', categoryKey: 'office', level: 'ADVANCED' }), r), false, 'đúng nhóm nhưng sai cấp → loại');
});

test('nghề và mục tiêu khớp khi có ít nhất một giá trị trùng', () => {
  const r = rule({ professions: ['accountant'], goals: ['tax'] });
  assert.equal(matchesBundleRule(item({ productId: 'p1', professions: ['office', 'accountant'], goals: ['tax'] }), r), true);
  assert.equal(matchesBundleRule(item({ productId: 'p2', professions: ['office'], goals: ['tax'] }), r), false);
});

test('skill miễn phí kéo khách mặc định không vào combo', () => {
  const free = item({ productId: 'free', isFree: true, priceVnd: 0 });
  assert.equal(matchesBundleRule(free, rule()), false);
  assert.equal(matchesBundleRule(free, rule({ includeFree: true })), true);
});

test('món tắt hoặc bị loại đích danh thì không vào combo', () => {
  assert.equal(matchesBundleRule(item({ productId: 'p1', isActive: false }), rule()), false);
  assert.equal(matchesBundleRule(item({ productId: 'p1' }), rule({ excludeProductIds: ['p1'] })), false);
});

// Đây là cách diễn đạt "cả nhóm TRỪ bộ mẫu thương hiệu"
test('luật cả nhóm trừ một món: thêm skill mới vào nhóm thì combo tự đủ', () => {
  const all = [item({ productId: 'ppt' }), item({ productId: 'word' }), item({ productId: 'brand-kit' })];
  const r = rule({ categoryKeys: ['office'], excludeProductIds: ['brand-kit'] });
  assert.deepEqual(resolveBundleMembers(all, r).map((m) => m.productId).sort(), ['ppt', 'word']);

  const withNew = [...all, item({ productId: 'excel' })];
  assert.deepEqual(resolveBundleMembers(withNew, r).map((m) => m.productId).sort(), ['excel', 'ppt', 'word'],
    'thêm skill văn phòng mới là combo tự có, không phải sửa combo');
});

test('mode MANUAL chỉ lấy món chọn tay; mode RULE bỏ qua món chọn tay', () => {
  const all = [item({ productId: 'a' }), item({ productId: 'b' })];
  assert.deepEqual(resolveBundleMembers(all, rule({ mode: 'MANUAL' }), ['a']).map((m) => m.productId), ['a']);
  assert.deepEqual(resolveBundleMembers(all, rule({ mode: 'RULE' }), ['a']).map((m) => m.productId).sort(), ['a', 'b']);
});

test('mode BOTH giữ món chọn tay dù không khớp luật', () => {
  const all = [item({ productId: 'office1' }), item({ productId: 'legal1', categoryKey: 'legal' })];
  const members = resolveBundleMembers(all, rule({ mode: 'BOTH', categoryKeys: ['office'] }), ['legal1']);
  assert.deepEqual(members.map((m) => m.productId).sort(), ['legal1', 'office1'], 'admin chọn tay là có chủ ý, luật không gạt đi');
});

test('loại đích danh thắng cả món chọn tay', () => {
  const all = [item({ productId: 'a' })];
  const members = resolveBundleMembers(all, rule({ mode: 'BOTH', excludeProductIds: ['a'] }), ['a']);
  assert.deepEqual(members, []);
});

test('món trùng chỉ xuất hiện một lần', () => {
  const all = [item({ productId: 'a' })];
  assert.equal(resolveBundleMembers(all, rule({ mode: 'BOTH' }), ['a', 'a']).length, 1);
});

test('maxItems cắt theo thứ tự xác định, hai lần đồng bộ ra cùng kết quả', () => {
  const all = [
    item({ productId: 'cheap', priceVnd: 99_000 }),
    item({ productId: 'mid', priceVnd: 249_000 }),
    item({ productId: 'exp', priceVnd: 499_000 }),
  ];
  const top2 = resolveBundleMembers(all, rule({ maxItems: 2, sortBy: 'PRICE_DESC' }));
  assert.deepEqual(top2.map((m) => m.productId), ['exp', 'mid']);
  assert.deepEqual(resolveBundleMembers([...all].reverse(), rule({ maxItems: 2, sortBy: 'PRICE_DESC' })).map((m) => m.productId), ['exp', 'mid']);

  assert.deepEqual(resolveBundleMembers(all, rule({ maxItems: 2, sortBy: 'PRICE_ASC' })).map((m) => m.productId), ['cheap', 'mid']);
  assert.deepEqual(resolveBundleMembers(all, rule({ maxItems: 0 })), []);
});

test('xem trước chênh lệch trước khi đồng bộ', () => {
  const current = [{ itemType: 'SKILL' as const, itemId: 's-a' }, { itemType: 'SKILL' as const, itemId: 's-gone' }];
  const next = [item({ productId: 'a' }), item({ productId: 'new' })];
  const d = diffBundleMembers(current, next);
  assert.deepEqual(d.added.map((m) => m.itemId), ['s-new']);
  assert.deepEqual(d.removed.map((m) => m.itemId), ['s-gone']);
  assert.equal(d.unchanged, 1);
});
