import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TOKEN_DAYS, TOKEN_PREFIX, checkToken, expiryFromDays, isPlausibleToken,
  normalizeScopes, tokenPrefixOf, validateTokenName,
} from './api-token';

const NOW = new Date('2026-11-27T10:00:00Z');
const later = (d: number) => new Date(NOW.getTime() + d * 86_400_000);

test('token hợp lệ phải có tiền tố và đủ dài', () => {
  assert.equal(isPlausibleToken(`${TOKEN_PREFIX}${'a'.repeat(43)}`), true);
  assert.equal(isPlausibleToken(`${TOKEN_PREFIX}abc`), false, 'quá ngắn');
  assert.equal(isPlausibleToken('a'.repeat(50)), false, 'thiếu tiền tố');
  assert.equal(isPlausibleToken(`${TOKEN_PREFIX}${'a'.repeat(40)}!!!`), false, 'ký tự lạ');
  assert.equal(isPlausibleToken(''), false);
});

test('tiền tố hiển thị không lộ phần bí mật', () => {
  const raw = `${TOKEN_PREFIX}SECRETSECRETSECRETSECRETSECRETSECRET`;
  const p = tokenPrefixOf(raw);
  assert.equal(p.length, TOKEN_PREFIX.length + 4);
  assert.ok(raw.startsWith(p));
  assert.ok(p.length < 12, 'chỉ đủ để nhận ra, không đủ để đoán');
});

test('phạm vi: bỏ giá trị lạ, viết được thì tự có quyền đọc', () => {
  assert.deepEqual(normalizeScopes(['content:write']), ['content:read', 'content:write']);
  assert.deepEqual(normalizeScopes(['CATALOG:WRITE', ' media:write ']), ['catalog:write', 'media:write']);
  assert.deepEqual(normalizeScopes(['admin:all', 'xoa-het', '']), [], 'phạm vi bịa ra bị loại hết');
  assert.deepEqual(normalizeScopes(['content:read', 'content:read']), ['content:read'], 'không trùng lặp');
});

test('token đủ quyền thì dùng được', () => {
  const s = { scopes: ['content:read', 'content:write'], expiresAt: later(30), revokedAt: null };
  assert.deepEqual(checkToken(s, 'content:write', NOW), { ok: true });
});

// Token viết bài KHÔNG được đổi giá – đây là lý do có phạm vi
test('thiếu phạm vi thì bị từ chối dù token còn hạn', () => {
  const s = { scopes: ['content:read', 'content:write'], expiresAt: later(30), revokedAt: null };
  assert.deepEqual(checkToken(s, 'catalog:write', NOW), { ok: false, reason: 'MISSING_SCOPE' });
});

test('hết hạn và thu hồi đều bị chặn; thu hồi báo trước hạn dùng', () => {
  const base = { scopes: ['catalog:write'], expiresAt: later(30), revokedAt: null };
  assert.deepEqual(checkToken({ ...base, expiresAt: later(-1) }, 'catalog:write', NOW), { ok: false, reason: 'EXPIRED' });
  assert.deepEqual(checkToken({ ...base, revokedAt: later(-5) }, 'catalog:write', NOW), { ok: false, reason: 'REVOKED' });
  // đã thu hồi VÀ hết hạn VÀ thiếu quyền → vẫn báo REVOKED để người đọc log không hiểu nhầm
  assert.deepEqual(
    checkToken({ scopes: [], expiresAt: later(-10), revokedAt: later(-10) }, 'catalog:write', NOW),
    { ok: false, reason: 'REVOKED' },
  );
  assert.deepEqual(checkToken(null, 'content:read', NOW), { ok: false, reason: 'NOT_FOUND' });
});

test('hết hạn đúng thời khắc cũng là hết hạn', () => {
  const s = { scopes: ['content:read'], expiresAt: NOW, revokedAt: null };
  assert.deepEqual(checkToken(s, 'content:read', NOW), { ok: false, reason: 'EXPIRED' });
});

test('không cho token vĩnh viễn', () => {
  assert.equal(expiryFromDays(90, NOW)?.toISOString(), later(90).toISOString());
  assert.equal(expiryFromDays('30', NOW)?.toISOString(), later(30).toISOString());
  assert.equal(expiryFromDays(MAX_TOKEN_DAYS, NOW)?.toISOString(), later(MAX_TOKEN_DAYS).toISOString());
  for (const bad of [0, -1, 1.5, MAX_TOKEN_DAYS + 1, 99999, 'mãi mãi', '', null, undefined, NaN]) {
    assert.equal(expiryFromDays(bad, NOW), null, `phải loại: ${JSON.stringify(bad)}`);
  }
});

test('tên token phải đặt được cho người sau còn hiểu', () => {
  assert.equal(validateTokenName('Claude viết blog'), null);
  assert.equal(validateTokenName('ab'), 'TOKEN_NAME_TOO_SHORT');
  assert.equal(validateTokenName('  '), 'TOKEN_NAME_TOO_SHORT');
  assert.equal(validateTokenName('x'.repeat(61)), 'TOKEN_NAME_TOO_LONG');
});
