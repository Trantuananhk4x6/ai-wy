// Quy tắc sinh/chuẩn hóa mã giới thiệu thuần (FR-GRW-01) – không IO, không framework

/**
 * Bộ ký tự dùng để sinh mã: IN HOA, bỏ hẳn các ký tự dễ đọc sai khi người dùng
 * đọc cho nhau hoặc gõ lại: 0/O, 1/I/L. Còn 31 ký tự → 8 ký tự ≈ 8.5e11 tổ hợp.
 */
export const REFERRAL_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const REFERRAL_CODE_LENGTH = 8;
const CODE_RE = new RegExp(`^[${REFERRAL_CODE_ALPHABET}]{6,12}$`);

/** Tiền tố mã giảm giá riêng tặng bạn mới (xem domain/assigned-coupon.ts) */
export const INVITED_COUPON_PREFIX = 'BANMOI';
export const INVITED_COUPON_SUFFIX_LENGTH = 6;

const pick = (random: () => number) =>
  REFERRAL_CODE_ALPHABET[Math.min(REFERRAL_CODE_ALPHABET.length - 1, Math.max(0, Math.floor(random() * REFERRAL_CODE_ALPHABET.length)))];

/** Mã giới thiệu mới: IN HOA, ngắn, không chứa ký tự dễ nhầm. `random` tiêm vào để test tiền định. */
export function generateReferralCode(random: () => number = Math.random, length = REFERRAL_CODE_LENGTH): string {
  let out = '';
  for (let i = 0; i < length; i++) out += pick(random);
  return out;
}

/** Mã giảm giá riêng cho bạn mới: `BANMOI` + 6 ký tự, vẫn hợp lệ với quy tắc mã của commerce (`^[A-Z0-9_-]{3,30}$`) */
export function generateInvitedCouponCode(random: () => number = Math.random): string {
  return INVITED_COUPON_PREFIX + generateReferralCode(random, INVITED_COUPON_SUFFIX_LENGTH);
}

/** Người dùng dán mã kèm dấu cách, gạch nối, chữ thường → đưa về dạng chuẩn để tra cứu */
export function normalizeReferralCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Mã có đúng dạng do hệ thống sinh ra hay không (chặn tra cứu rác trước khi gọi DB) */
export function isValidReferralCode(code: string): boolean {
  return CODE_RE.test(code);
}

/** Đường dẫn mời bạn (tầng trình bày ghép với tên miền) – `/register?ref=CODE` */
export function referralInvitePath(code: string): string {
  return `/register?ref=${encodeURIComponent(code)}`;
}
