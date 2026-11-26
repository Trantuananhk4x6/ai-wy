import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideAccess, type EntitlementLite } from './access-rules';

const past = new Date(Date.now() - 86400000);
const future = new Date(Date.now() + 86400000);
const ent = (t: EntitlementLite['resourceType'], id: string, extra: Partial<EntitlementLite> = {}): EntitlementLite =>
  ({ resourceType: t, resourceId: id, startsAt: past, expiresAt: null, revokedAt: null, ...extra });

test('nội dung miễn phí luôn mở', () => {
  assert.equal(decideAccess({ type: 'SKILL', id: 's1', isFree: true }, { entitlements: [], packageItems: [] }), 'FREE');
});
test('mua lẻ skill A không mở skill B', () => {
  const ctx = { entitlements: [ent('SKILL', 'A')], packageItems: [] };
  assert.equal(decideAccess({ type: 'SKILL', id: 'A' }, ctx), 'DIRECT');
  assert.equal(decideAccess({ type: 'SKILL', id: 'B' }, ctx), 'NONE');
});
test('mua combo mở mọi thành phần', () => {
  const ctx = { entitlements: [ent('PACKAGE', 'combo1')], packageItems: [
    { productId: 'combo1', itemType: 'SKILL' as const, itemId: 'A' },
    { productId: 'combo1', itemType: 'COURSE' as const, itemId: 'C1' },
  ] };
  assert.equal(decideAccess({ type: 'SKILL', id: 'A' }, ctx), 'PACKAGE');
  assert.equal(decideAccess({ type: 'COURSE', id: 'C1' }, ctx), 'PACKAGE');
  assert.equal(decideAccess({ type: 'SKILL', id: 'Z' }, ctx), 'NONE');
});
test('skill đi kèm khóa đã mua (kể cả khóa trong combo)', () => {
  const ctx = { entitlements: [ent('PACKAGE', 'cb')], packageItems: [{ productId: 'cb', itemType: 'COURSE' as const, itemId: 'C1' }], coursesContainingSkill: ['C1'] };
  assert.equal(decideAccess({ type: 'SKILL', id: 'S' }, ctx), 'COURSE');
});
test('membership chỉ mở nội dung thuộc thư viện Pro', () => {
  const ctx = { entitlements: [ent('MEMBERSHIP', 'pro', { expiresAt: future })], packageItems: [] };
  assert.equal(decideAccess({ type: 'COURSE', id: 'C', isProLibrary: true }, ctx), 'MEMBERSHIP');
  assert.equal(decideAccess({ type: 'COURSE', id: 'C', isProLibrary: false }, ctx), 'NONE');
});
test('quyền hết hạn hoặc bị thu hồi không còn hiệu lực', () => {
  assert.equal(decideAccess({ type: 'SKILL', id: 'A' }, { entitlements: [ent('SKILL', 'A', { expiresAt: past })], packageItems: [] }), 'NONE');
  assert.equal(decideAccess({ type: 'SKILL', id: 'A' }, { entitlements: [ent('SKILL', 'A', { revokedAt: past })], packageItems: [] }), 'NONE');
});
