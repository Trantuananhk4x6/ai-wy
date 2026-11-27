import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  REFERRAL_CODE_ALPHABET, REFERRAL_CODE_LENGTH, generateInvitedCouponCode, generateReferralCode,
  isValidReferralCode, normalizeReferralCode, referralInvitePath,
} from './referral-code';

/** Nguồn ngẫu nhiên tiền định: lặp lại dãy đã cho */
const seq = (values: number[]) => { let i = 0; return () => values[i++ % values.length]; };

test('mã giới thiệu: IN HOA, đủ 8 ký tự, chỉ dùng bộ ký tự an toàn', () => {
  const code = generateReferralCode(seq([0, 0.5, 0.99, 0.1, 0.42, 0.73, 0.2, 0.88]));
  assert.equal(code.length, REFERRAL_CODE_LENGTH);
  assert.equal(code, code.toUpperCase());
  for (const ch of code) assert.ok(REFERRAL_CODE_ALPHABET.includes(ch), `ký tự lạ: ${ch}`);
  assert.ok(isValidReferralCode(code));
});

test('mã không bao giờ chứa ký tự dễ nhầm 0/O/1/I/L', () => {
  for (const bad of ['0', 'O', '1', 'I', 'L']) assert.ok(!REFERRAL_CODE_ALPHABET.includes(bad), bad);
  // quét toàn dải random để chắc chắn không rơi ra ngoài bộ ký tự
  for (let i = 0; i <= 100; i++) {
    const ch = generateReferralCode(() => i / 100, 1);
    assert.ok(REFERRAL_CODE_ALPHABET.includes(ch));
  }
});

test('cùng nguồn ngẫu nhiên → cùng mã; nguồn khác → mã khác', () => {
  assert.equal(generateReferralCode(seq([0.3])), generateReferralCode(seq([0.3])));
  assert.notEqual(generateReferralCode(seq([0.3])), generateReferralCode(seq([0.6])));
});

test('chuẩn hóa mã người dùng dán vào', () => {
  assert.equal(normalizeReferralCode(' wys-k3n9 '), 'WYSK3N9');
  assert.equal(normalizeReferralCode('abc def'), 'ABCDEF');
  assert.equal(normalizeReferralCode(''), '');
});

test('mã sai dạng bị chặn trước khi gọi DB', () => {
  assert.ok(!isValidReferralCode('ABC'));            // quá ngắn
  assert.ok(!isValidReferralCode('ABCDEFGHJKMNP'));  // quá dài
  assert.ok(!isValidReferralCode('ABCDEF0O'));       // chứa 0 và O
  assert.ok(!isValidReferralCode('ABCDEF1I'));       // chứa 1 và I
  assert.ok(!isValidReferralCode('abcdefgh'));       // chữ thường (phải chuẩn hóa trước)
  assert.ok(isValidReferralCode('ABCDEF'));
});

test('mã giảm giá tặng bạn mới hợp quy tắc mã của commerce', () => {
  const code = generateInvitedCouponCode(seq([0.1, 0.2, 0.3, 0.4, 0.5, 0.6]));
  assert.ok(code.startsWith('BANMOI'));
  assert.ok(/^[A-Z0-9_-]{3,30}$/.test(code), code);
});

test('đường dẫn mời bạn', () => assert.equal(referralInvitePath('K3N9PQRS'), '/register?ref=K3N9PQRS'));
