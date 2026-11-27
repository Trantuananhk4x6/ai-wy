import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDomainError } from '@/shared/lib/errors';
import { EMPTY_BUNDLE_RULE, type BundleCandidate, type BundleItemType, type BundleRule } from '@/modules/catalog/domain/bundle-rule';
import { DEFAULT_PRICING_RULE, type PricingRule } from '@/modules/catalog/domain/pricing-rule';
import { makeBundleAdminService } from './bundle.service';
import type { Actor, BundleRepository, PriceTierRecord } from './ports';

const ADMIN: Actor = { id: 'u-admin', email: 'admin@wyskil.com', role: 'ADMIN' };
const SUPPORT: Actor = { id: 'u-cskh', email: 'cskh@wyskil.com', role: 'SUPPORT' };
const EDITOR: Actor = { id: 'u-bt', email: 'bt@wyskil.com', role: 'EDITOR' };

const cand = (over: Partial<BundleCandidate> & { productId: string }): BundleCandidate => ({
  itemType: 'SKILL', itemId: `s-${over.productId}`, name: over.productId,
  categoryKey: 'office', level: 'BEGINNER', professions: ['office'], goals: ['reporting'],
  priceVnd: 199_000, isActive: true, isFree: false, ...over,
});

const rule = (over: Partial<BundleRule> = {}): BundleRule => ({ ...EMPTY_BUNDLE_RULE, ...over });
const pricing = (over: Partial<PricingRule> = {}): PricingRule => ({ ...DEFAULT_PRICING_RULE, ...over });

/** Fake trong bộ nhớ – không cần database */
function fakes(opts: {
  candidates?: BundleCandidate[];
  rule?: BundleRule;
  pricing?: PricingRule;
  priceVnd?: number;
  members?: { itemType: BundleItemType; itemId: string }[];
  tiers?: PriceTierRecord[];
} = {}) {
  const candidates = opts.candidates ?? [
    cand({ productId: 'ppt', priceVnd: 299_000 }),
    cand({ productId: 'word', priceVnd: 199_000 }),
    cand({ productId: 'excel', priceVnd: 249_000 }),
    cand({ productId: 'brand', priceVnd: 1_000_000 }),
    cand({ productId: 'free-slide', priceVnd: 0, isFree: true }),
    cand({ productId: 'legal', categoryKey: 'legal', priceVnd: 399_000 }),
  ];
  let members = opts.members ?? [];
  let priceVnd = opts.priceVnd ?? 0;
  let savedRule = opts.rule ?? rule();
  let savedPricing = opts.pricing ?? pricing();
  let tiers = opts.tiers ?? [];
  let syncedAt: Date | null = null;
  let syncedCount = 0;
  const audits: { action: string; entityId: string; data: unknown }[] = [];

  const cfg = () => ({
    productId: 'combo-office', nameVi: 'Combo Văn phòng AI', priceVnd,
    rule: savedRule, pricing: savedPricing, lastSyncedAt: syncedAt, lastSyncedCount: syncedCount,
  });

  const repo: BundleRepository = {
    async candidates() { return candidates; },
    async facets() { return { categoryKeys: [{ key: 'office', name: 'Văn phòng' }], professions: ['office'], goals: ['reporting'] }; },
    async bundles() { return [cfg()]; },
    async bundleConfig(id) { return id === 'combo-office' ? cfg() : null; },
    async saveBundleConfig(_id, r, p) { savedRule = r; savedPricing = p; },
    async currentMembers() { return members; },
    async replaceMembers(_id, next, at) { members = [...next]; syncedAt = at; syncedCount = next.length; return next.length; },
    async setProductPrice(_id, p) { priceVnd = p; },
    async priceTiers() { return tiers; },
    async savePriceTier(input) {
      const id = input.id ?? `t${tiers.length + 1}`;
      const row: PriceTierRecord = {
        id, key: input.key, minVnd: input.minVnd, maxVnd: input.maxVnd, sortOrder: input.sortOrder,
        isActive: input.isActive, nameVi: input.texts.vi?.name ?? '', nameEn: input.texts.en?.name ?? '',
        audienceVi: input.texts.vi?.audience ?? '', audienceEn: input.texts.en?.audience ?? '', productCount: 0,
      };
      tiers = [...tiers.filter((t) => t.id !== id), row];
      return id;
    },
    async deletePriceTier(id) { tiers = tiers.filter((t) => t.id !== id); },
    async tierForProduct() { return null; },
    async setProductTier() {},
  };

  const service = makeBundleAdminService({
    repo,
    audit: async (actorId, action, _entity, entityId, data) => { void actorId; audits.push({ action, entityId, data }); },
  });

  return { service, audits, read: { members: () => members, priceVnd: () => priceVnd, rule: () => savedRule, tiers: () => tiers, syncedAt: () => syncedAt } };
}

const code = async (fn: () => Promise<unknown>) => {
  try { await fn(); return 'NO_ERROR'; } catch (e) { return isDomainError(e) ? e.code : `THROWN:${String(e)}`; }
};

test('xem trước không ghi gì: thành viên vẫn trống sau khi preview', async () => {
  const f = fakes({ rule: rule({ mode: 'RULE', categoryKeys: ['office'] }), pricing: pricing({ strategy: 'DISCOUNT_FROM_SUM' }) });
  const p = await f.service.preview(ADMIN, 'combo-office');
  assert.deepEqual(p.members.map((m) => m.productId).sort(), ['brand', 'excel', 'ppt', 'word']);
  assert.equal(p.diff.added.length, 4);
  assert.equal(p.diff.removed.length, 0);
  assert.deepEqual(f.read.members(), [], 'preview phải không ghi gì');
  assert.deepEqual(f.audits, [], 'preview không ghi audit');
});

test('luật cả nhóm trừ một món, skill miễn phí không vào combo', async () => {
  const f = fakes({ rule: rule({ mode: 'RULE', categoryKeys: ['office'], excludeProductIds: ['brand'] }) });
  const p = await f.service.preview(ADMIN, 'combo-office');
  assert.deepEqual(p.members.map((m) => m.productId).sort(), ['excel', 'ppt', 'word']);
  assert.ok(!p.members.some((m) => m.isFree), 'skill kéo khách phải nằm ngoài combo');
});

test('đồng bộ kết tinh luật xuống thành viên và ghi dấu thời điểm', async () => {
  const f = fakes({ rule: rule({ mode: 'RULE', categoryKeys: ['office'], excludeProductIds: ['brand'] }) });
  const r = await f.service.sync(ADMIN, 'combo-office');
  assert.equal(r.count, 3);
  assert.deepEqual(f.read.members().map((m) => m.itemId).sort(), ['s-excel', 's-ppt', 's-word']);
  assert.ok(f.read.syncedAt() instanceof Date);
  assert.deepEqual(f.audits.map((a) => a.action), ['BUNDLE_SYNC']);
});

// Đây là điểm chính của cả cơ chế
test('thêm skill mới vào nhóm: đồng bộ lại là combo tự đủ, không sửa combo', async () => {
  const base = [cand({ productId: 'ppt', priceVnd: 299_000 }), cand({ productId: 'word', priceVnd: 199_000 })];
  const f1 = fakes({ candidates: base, rule: rule({ mode: 'RULE', categoryKeys: ['office'] }) });
  assert.equal((await f1.service.sync(ADMIN, 'combo-office')).count, 2);

  // Lần sau: combo ĐÃ đồng bộ 2 món, danh mục vừa có thêm skill văn phòng thứ 3
  const f2 = fakes({
    candidates: [...base, cand({ productId: 'excel', priceVnd: 249_000 })],
    rule: rule({ mode: 'RULE', categoryKeys: ['office'] }),
    members: [{ itemType: 'SKILL', itemId: 's-ppt' }, { itemType: 'SKILL', itemId: 's-word' }],
  });
  const r = await f2.service.sync(ADMIN, 'combo-office');
  assert.equal(r.count, 3);
  assert.deepEqual(r.diff.added.map((m) => m.productId), ['excel'], 'chỉ skill mới là thay đổi');
  assert.deepEqual(r.diff.removed, []);
  assert.equal(r.diff.unchanged, 2);
});

test('đặt luôn giá đề xuất khi đồng bộ, và giá tự tăng khi combo có thêm món', async () => {
  const f = fakes({
    rule: rule({ mode: 'RULE', categoryKeys: ['office'], excludeProductIds: ['brand'] }),
    pricing: pricing({ strategy: 'DISCOUNT_FROM_SUM', discountPercent: 40, roundToVnd: 10_000 }),
  });
  // 299 + 199 + 249 = 747.000 → giảm 40% = 448.200 → tròn chục nghìn = 450.000
  const r = await f.service.sync(ADMIN, 'combo-office', { applyPrice: true });
  assert.equal(r.price.sumOfPartsVnd, 747_000);
  assert.equal(r.appliedPriceVnd, 450_000);
  assert.equal(f.read.priceVnd(), 450_000);
});

test('chiến lược đặt giá tay thì đồng bộ không được tự đổi giá', async () => {
  const f = fakes({ rule: rule({ mode: 'RULE', categoryKeys: ['office'] }), pricing: pricing({ strategy: 'MANUAL' }), priceVnd: 690_000 });
  const r = await f.service.sync(ADMIN, 'combo-office', { applyPrice: true });
  assert.equal(r.appliedPriceVnd, null);
  assert.equal(f.read.priceVnd(), 690_000);
});

test('combo rỗng thì từ chối đồng bộ, không xoá sạch thành viên đang có', async () => {
  const f = fakes({
    rule: rule({ mode: 'RULE', categoryKeys: ['khong-co-nhom-nay'] }),
    members: [{ itemType: 'SKILL', itemId: 's-ppt' }],
  });
  assert.equal(await code(() => f.service.sync(ADMIN, 'combo-office')), 'BUNDLE_EMPTY');
  assert.deepEqual(f.read.members(), [{ itemType: 'SKILL', itemId: 's-ppt' }], 'thành viên cũ phải còn nguyên');
});

test('đồng bộ tất cả: bỏ qua combo chọn tay, một combo lỗi không chặn combo khác', async () => {
  const f = fakes({ rule: rule({ mode: 'MANUAL' }) });
  assert.deepEqual(await f.service.syncAll(ADMIN), [], 'combo chọn tay không ai được tự sửa thành viên');

  const g = fakes({ rule: rule({ mode: 'RULE', categoryKeys: ['khong-co'] }) });
  const res = await g.service.syncAll(ADMIN);
  assert.equal(res.length, 1);
  assert.equal(res[0].error, 'BUNDLE_EMPTY');
});

test('lưu cấu hình: chặn % giảm, sàn cao hơn trần, maxItems âm', async () => {
  const f = fakes();
  assert.equal(await code(() => f.service.saveConfig(ADMIN, 'combo-office', rule(), pricing({ discountPercent: 95 }))), 'DISCOUNT_INVALID');
  assert.equal(await code(() => f.service.saveConfig(ADMIN, 'combo-office', rule(), pricing({ floorVnd: 900_000, capVnd: 500_000 }))), 'FLOOR_ABOVE_CAP');
  assert.equal(await code(() => f.service.saveConfig(ADMIN, 'combo-office', rule({ maxItems: -1 }), pricing())), 'MAX_ITEMS_INVALID');
  assert.equal(await code(() => f.service.saveConfig(ADMIN, 'khong-co', rule(), pricing())), 'NOT_FOUND');

  await f.service.saveConfig(ADMIN, 'combo-office', rule({ mode: 'RULE', categoryKeys: ['office'] }), pricing({ discountPercent: 30 }));
  assert.equal(f.read.rule().mode, 'RULE');
  assert.deepEqual(f.audits.map((a) => a.action), ['BUNDLE_CONFIG_SAVE']);
});

test('chỉ vai trò có quyền giá mới được xem và sửa gói', async () => {
  const f = fakes();
  for (const actor of [SUPPORT, EDITOR]) {
    assert.equal(await code(() => f.service.bundles(actor)), 'FORBIDDEN', `phải chặn ${actor.role}`);
    assert.equal(await code(() => f.service.sync(actor, 'combo-office')), 'FORBIDDEN');
    assert.equal(await code(() => f.service.priceTiers(actor)), 'FORBIDDEN');
  }
});

test('bậc giá: chặn mã sai, trùng mã, khoảng giá ngược', async () => {
  const f = fakes();
  const base = { minVnd: 99_000, maxVnd: 199_000, sortOrder: 2, isActive: true, texts: { vi: { name: 'Lẻ cơ bản', audience: 'Sinh viên' } } };
  assert.equal(await code(() => f.service.savePriceTier(ADMIN, { ...base, key: 'Bậc Lẻ!' })), 'TIER_KEY_INVALID');
  assert.equal(await code(() => f.service.savePriceTier(ADMIN, { ...base, key: 'basic', maxVnd: 1_000 })), 'TIER_RANGE_INVALID');
  assert.equal(await code(() => f.service.savePriceTier(ADMIN, { ...base, key: 'basic', texts: {} })), 'VI_TITLE_REQUIRED');

  await f.service.savePriceTier(ADMIN, { ...base, key: 'basic' });
  assert.equal(await code(() => f.service.savePriceTier(ADMIN, { ...base, key: 'BASIC' })), 'TIER_KEY_EXISTS', 'mã không phân biệt hoa thường');
  assert.equal(f.read.tiers().length, 1);
});

test('bậc không trần vẫn hợp lệ, và không xoá được bậc đang có sản phẩm gán', async () => {
  const f = fakes({
    tiers: [{
      id: 't-repo', key: 'repo', minVnd: 990_000, maxVnd: null, sortOrder: 5, isActive: true,
      nameVi: 'Repo', nameEn: 'Repo', audienceVi: 'Dev', audienceEn: 'Dev', productCount: 3,
    }],
  });
  assert.equal(await code(() => f.service.deletePriceTier(ADMIN, 't-repo')), 'TIER_IN_USE');
  assert.equal(await code(() => f.service.deletePriceTier(ADMIN, 'khong-co')), 'NOT_FOUND');

  const r = await f.service.checkPrice(ADMIN, 4_990_000, null);
  assert.equal(r.fallsInto?.key, 'repo');
  assert.deepEqual(r.warning, { code: 'NO_TIER' }, 'chưa gán bậc thì nhắc gán');
});
