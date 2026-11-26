import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RegisterInput, sessionsToEvict } from './user';

test('mật khẩu cần ≥ 8 ký tự, có chữ và số', () => {
  assert.equal(RegisterInput.safeParse({ name: 'An', email: 'a@b.vn', password: 'abcdefgh' }).success, false);
  assert.equal(RegisterInput.safeParse({ name: 'An', email: 'A@B.VN ', password: 'abcd1234' }).data?.email, 'a@b.vn');
});
test('vượt 3 thiết bị → hủy phiên cũ nhất', () => {
  const s = [3, 1, 2].map((n) => ({ id: n, createdAt: new Date(2026, 0, n) }));
  assert.deepEqual(sessionsToEvict(s, 3).map((x) => x.id), [1]);
  assert.deepEqual(sessionsToEvict(s.slice(0, 1), 3), []);
});
