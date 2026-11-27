import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRICING_RULE, checkPriceTier, roundUpVnd, suggestBundlePrice, tierFor,
  type PriceTier, type PricingRule,
} from './pricing-rule';

const r = (over: Partial<PricingRule> = {}): PricingRule => ({ ...DEFAULT_PRICING_RULE, strategy: 'DISCOUNT_FROM_SUM', ...over });

test('làm tròn LÊN bội số cho ra số dễ đọc', () => {
  assert.equal(roundUpVnd(687_000, 10_000), 690_000);
  assert.equal(roundUpVnd(690_000, 10_000), 690_000);
  assert.equal(roundUpVnd(1, 50_000), 50_000);
  assert.equal(roundUpVnd(0, 10_000), 0);
  assert.equal(roundUpVnd(123_456, 0), 123_456, 'step 0 = không làm tròn');
});

test('giảm 40% so với mua lẻ rồi làm tròn nghìn', () => {
  // 199 + 199 + 299 + 299 + 99 = 1.095.000 → giảm 40% = 657.000 → tròn chục nghìn = 660.000
  const p = suggestBundlePrice([199_000, 199_000, 299_000, 299_000, 99_000], r({ discountPercent: 40 }));
  assert.equal(p.sumOfPartsVnd, 1_095_000);
  assert.equal(p.suggestedVnd, 660_000);
  assert.equal(p.savePercent, 39);
  assert.equal(p.itemCount, 5);
  assert.ok(p.notes.includes('ROUNDED'));
});

// Đây là điểm chính: đổi một con số, mọi combo tự tính lại
test('đổi % giảm là giá đổi theo, không phải sửa từng sản phẩm', () => {
  const parts = [299_000, 199_000, 149_000];
  assert.equal(suggestBundlePrice(parts, r({ discountPercent: 40 })).suggestedVnd, 390_000);
  assert.equal(suggestBundlePrice(parts, r({ discountPercent: 25 })).suggestedVnd, 490_000);
  assert.equal(suggestBundlePrice(parts, r({ discountPercent: 0 })).suggestedVnd, 647_000);
});

test('thêm thành viên vào combo thì giá đề xuất tự tăng', () => {
  const before = suggestBundlePrice([299_000, 199_000], r());
  const after = suggestBundlePrice([299_000, 199_000, 249_000], r());
  assert.ok(after.suggestedVnd > before.suggestedVnd);
  assert.equal(after.itemCount, 3);
});

test('sàn chặn combo rẻ bất thường', () => {
  // 3 món 149k = 447k, giảm 40% = 268k → dưới sàn 290k nên nâng lên sàn
  const p = suggestBundlePrice([149_000, 149_000, 149_000], r({ discountPercent: 40, floorVnd: 290_000 }));
  assert.equal(p.suggestedVnd, 290_000);
  assert.ok(p.notes.includes('FLOOR_APPLIED'));
});

test('combo quá ít thành viên: sàn bị vô hiệu và báo ra cho admin biết', () => {
  const p = suggestBundlePrice([99_000], r({ discountPercent: 40, floorVnd: 290_000 }));
  assert.equal(p.suggestedVnd, 99_000, 'không được đắt hơn mua lẻ, luật này thắng sàn');
  assert.ok(p.notes.includes('FLOOR_APPLIED'));
  assert.ok(p.notes.includes('CAPPED_TO_SUM'), 'phải nói rõ sàn đang bị vô hiệu');
});

test('trần chặn giá vượt bậc', () => {
  const p = suggestBundlePrice(Array(20).fill(299_000), r({ discountPercent: 40, capVnd: 990_000 }));
  assert.equal(p.suggestedVnd, 990_000);
  assert.ok(p.notes.includes('CAP_APPLIED'));
});

test('combo không bao giờ đắt hơn mua lẻ, kể cả khi sàn đặt quá cao', () => {
  const p = suggestBundlePrice([99_000, 99_000], r({ discountPercent: 10, floorVnd: 5_000_000 }));
  assert.equal(p.suggestedVnd, 198_000, 'kẹp về đúng tổng giá lẻ');
  assert.equal(p.savePercent, 0);
  assert.ok(p.notes.includes('CAPPED_TO_SUM'));
});

test('giá cố định mỗi món', () => {
  const p = suggestBundlePrice([299_000, 199_000, 149_000], r({ strategy: 'FIXED_PER_ITEM', perItemVnd: 150_000, roundToVnd: 0 }));
  assert.equal(p.suggestedVnd, 450_000);
});

test('đặt giá tay vẫn cho biết đang bán rẻ hơn mua lẻ bao nhiêu', () => {
  const p = suggestBundlePrice([299_000, 199_000, 199_000], r({ strategy: 'MANUAL' }), 590_000);
  assert.equal(p.sumOfPartsVnd, 697_000);
  assert.equal(p.suggestedVnd, 590_000);
  assert.equal(p.savePercent, 15);
  assert.ok(p.notes.includes('MANUAL'));
});

test('combo rỗng: không chia cho 0, rơi về sàn hoặc giá tay', () => {
  const auto = suggestBundlePrice([], r({ floorVnd: 290_000 }));
  assert.equal(auto.suggestedVnd, 290_000);
  assert.equal(auto.savePercent, 0);
  assert.ok(auto.notes.includes('NO_ITEMS'));

  assert.equal(suggestBundlePrice([], r({ strategy: 'MANUAL' }), 490_000).suggestedVnd, 490_000);
  assert.equal(suggestBundlePrice([], r()).suggestedVnd, 0);
});

test('% giảm bị kẹp trong khoảng hợp lý, giá âm bị bỏ', () => {
  assert.equal(suggestBundlePrice([100_000], r({ discountPercent: 999, roundToVnd: 0 })).suggestedVnd, 10_000);
  assert.equal(suggestBundlePrice([100_000], r({ discountPercent: -50, roundToVnd: 0 })).suggestedVnd, 100_000);
  assert.equal(suggestBundlePrice([100_000, -5_000, 0, NaN], r({ discountPercent: 0, roundToVnd: 0 })).itemCount, 1);
});

// ---------- Bậc giá ----------

const TIERS: PriceTier[] = [
  { key: 'free', minVnd: 0, maxVnd: 0, sortOrder: 1 },
  { key: 'basic', minVnd: 99_000, maxVnd: 199_000, sortOrder: 2 },
  { key: 'deep', minVnd: 249_000, maxVnd: 499_000, sortOrder: 3 },
  { key: 'combo', minVnd: 590_000, maxVnd: 990_000, sortOrder: 4 },
  { key: 'repo', minVnd: 990_000, maxVnd: null, sortOrder: 5 },
];

test('tìm bậc giá theo mức giá', () => {
  assert.equal(tierFor(0, TIERS)?.key, 'free');
  assert.equal(tierFor(149_000, TIERS)?.key, 'basic');
  assert.equal(tierFor(299_000, TIERS)?.key, 'deep');
  assert.equal(tierFor(690_000, TIERS)?.key, 'combo');
  assert.equal(tierFor(4_990_000, TIERS)?.key, 'repo', 'bậc cao nhất không có trần');
  assert.equal(tierFor(50_000, TIERS), null, 'rơi vào khoảng trống giữa hai bậc');
});

test('cảnh báo khi giá lệch bậc đã gán – chỉ cảnh báo, không chặn', () => {
  const deep = TIERS[2];
  assert.equal(checkPriceTier(299_000, deep), null);
  assert.deepEqual(checkPriceTier(99_000, deep), { code: 'BELOW_TIER', tierKey: 'deep', minVnd: 249_000 });
  assert.deepEqual(checkPriceTier(900_000, deep), { code: 'ABOVE_TIER', tierKey: 'deep', maxVnd: 499_000 });
  assert.deepEqual(checkPriceTier(123_000, null), { code: 'NO_TIER' });
  assert.equal(checkPriceTier(9_000_000, TIERS[4]), null, 'bậc không trần thì bao nhiêu cũng hợp lệ');
});
