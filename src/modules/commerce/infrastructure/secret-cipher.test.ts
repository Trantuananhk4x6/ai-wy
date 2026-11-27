import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDomainError } from '@/shared/lib/errors';
import { makeSecretCipher } from './secret-cipher';

const KEY_HEX = 'a'.repeat(64);
const KEY_B64 = Buffer.alloc(32, 7).toString('base64');

const code = (fn: () => unknown) => {
  try { fn(); return 'NO_ERROR'; } catch (e) { return isDomainError(e) ? e.code : `THROWN:${String(e)}`; }
};

test('mã hóa rồi giải mã lại đúng số tài khoản, khóa hex hoặc base64 đều được', () => {
  for (const key of [KEY_HEX, KEY_B64]) {
    const c = makeSecretCipher(() => key);
    const blob = c.encrypt('0359123456');
    assert.match(blob, /^v1:[^:]+:[^:]+:[^:]+$/);
    assert.equal(blob.includes('0359123456'), false);
    assert.equal(c.decrypt(blob), '0359123456');
  }
});

test('mỗi lần mã hóa ra chuỗi khác (iv ngẫu nhiên)', () => {
  const c = makeSecretCipher(() => KEY_HEX);
  assert.notEqual(c.encrypt('0359123456'), c.encrypt('0359123456'));
});

test('dữ liệu bị sửa hoặc khóa sai → lỗi, không trả về rác', () => {
  const c = makeSecretCipher(() => KEY_HEX);
  const blob = c.encrypt('0359123456');
  const parts = blob.split(':');
  const tampered = [parts[0], parts[1], parts[2], Buffer.from('999').toString('base64')].join(':');
  assert.equal(code(() => c.decrypt(tampered)), 'REFUND_CIPHER_INVALID');
  assert.equal(code(() => c.decrypt('rac')), 'REFUND_CIPHER_INVALID');
  assert.equal(code(() => makeSecretCipher(() => KEY_B64).decrypt(blob)), 'REFUND_CIPHER_INVALID');
});

test('chưa cấu hình khóa → lỗi rõ ràng, không bao giờ lưu dạng thô', () => {
  assert.equal(code(() => makeSecretCipher(() => undefined).encrypt('0359123456')), 'REFUND_ENCRYPTION_KEY_MISSING');
  assert.equal(code(() => makeSecretCipher(() => '   ').encrypt('0359123456')), 'REFUND_ENCRYPTION_KEY_MISSING');
  assert.equal(code(() => makeSecretCipher(() => 'khoa-qua-ngan').encrypt('0359123456')), 'REFUND_ENCRYPTION_KEY_INVALID');
});
