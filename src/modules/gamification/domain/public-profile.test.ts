import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidPublicSlug, normalizePublicSlug, publicProfileView, type PublicProfileSource } from './public-profile';

const src = (over: Partial<PublicProfileSource> = {}): PublicProfileSource => ({
  name: 'Trần Văn A',
  publicProfile: true,
  publicSlug: 'tran-van-a',
  level: 'PROFICIENT',
  xp: 720,
  streakDays: 4,
  longestStreak: 9,
  badges: ['FIRST_PROMPT'],
  courses: [{ title: 'Viết content bằng AI', slug: 'viet-content-bang-ai' }],
  ...over,
});

test('bật hồ sơ công khai → trả dữ liệu, không có email', () => {
  const v = publicProfileView(src())!;
  assert.equal(v.slug, 'tran-van-a');
  assert.equal(v.name, 'Trần Văn A');
  assert.equal(v.xp, 720);
  assert.ok(!Object.keys(v).some((k) => /email/i.test(k)));
  assert.ok(!JSON.stringify(v).includes('@'));
});

test('tắt hồ sơ công khai → không trả gì', () => {
  assert.equal(publicProfileView(src({ publicProfile: false })), null);
});

test('chưa có slug hoặc không tìm thấy → không trả gì', () => {
  assert.equal(publicProfileView(src({ publicSlug: null })), null);
  assert.equal(publicProfileView(null), null);
});

test('chuẩn hóa slug: bỏ dấu, chữ thường, gạch nối', () => {
  assert.equal(normalizePublicSlug('Trần Văn Ạ'), 'tran-van-a');
  assert.equal(normalizePublicSlug('  Nguyễn  Đình Bảo  '), 'nguyen-dinh-bao');
  assert.equal(normalizePublicSlug('a@@@b'), 'a-b');
  assert.equal(normalizePublicSlug('***'), '');
});

test('slug hợp lệ: 3–32 ký tự a-z0-9 và gạch nối giữa', () => {
  assert.ok(isValidPublicSlug('abc'));
  assert.ok(isValidPublicSlug('tran-van-a'));
  assert.ok(!isValidPublicSlug('ab'));
  assert.ok(!isValidPublicSlug('-abc'));
  assert.ok(!isValidPublicSlug('abc-'));
  assert.ok(!isValidPublicSlug('Abc'));
  assert.ok(!isValidPublicSlug('a'.repeat(33)));
  assert.ok(isValidPublicSlug(normalizePublicSlug('Trần Văn Ạ')));
});
