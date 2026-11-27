import { DomainError } from '@/shared/lib/errors';
import {
  diffBundleMembers, resolveBundleMembers, type BundleRule,
} from '@/modules/catalog/domain/bundle-rule';
import {
  checkPriceTier, suggestBundlePrice, tierFor, type PriceSuggestion, type PriceTier, type PriceWarning, type PricingRule,
} from '@/modules/catalog/domain/pricing-rule';
import { can, type Permission } from '../domain/permissions';
import type { Actor, BackofficeRepository, BundleRepository, PriceTierInput } from './ports';

/** Số bậc giá tối đa – đủ nhiều cho mọi chiến lược, đủ ít để bảng còn đọc được */
const MAX_TIERS = 20;
const TIER_KEY_RE = /^[a-z0-9][a-z0-9-]{1,30}$/;

/**
 * Use case đóng gói combo bằng luật và định giá theo quy tắc.
 *
 * Nguyên tắc: luật và quy tắc giá là DỮ LIỆU admin sửa được. Service này chỉ
 * kiểm quyền, gọi quy tắc thuần trong `catalog/domain`, rồi ghi kết quả.
 */
export function makeBundleAdminService(d: { repo: BundleRepository; audit: BackofficeRepository['audit'] }) {
  const assert = (a: Actor, p: Permission) => { if (!can(a.role, p)) throw new DomainError('FORBIDDEN', `${a.role} thiếu quyền ${p}`); };

  /** Danh sách thành viên luật sinh ra + chênh lệch so với đang lưu + giá đề xuất */
  async function compute(productId: string, locale: string, rule: BundleRule, pricing: PricingRule, manualPriceVnd: number) {
    const [candidates, current] = await Promise.all([d.repo.candidates(locale), d.repo.currentMembers(productId)]);
    const manualIds = rule.mode === 'RULE' ? [] : current.flatMap((c) => {
      // Món đang lưu được coi là "chọn tay" để mode MANUAL/BOTH không tự xoá lựa chọn cũ
      const match = candidates.find((x) => x.itemType === c.itemType && x.itemId === c.itemId);
      return match ? [match.productId] : [];
    });

    const members = resolveBundleMembers(candidates, rule, manualIds);
    const diff = diffBundleMembers(current, members);
    const price = suggestBundlePrice(members.map((m) => m.priceVnd), pricing, manualPriceVnd);
    return { members, diff, price, candidates };
  }

  return {
    async bundles(a: Actor, locale = 'vi') {
      assert(a, 'pricing.edit');
      return d.repo.bundles(locale);
    },

    async facets(a: Actor, locale = 'vi') {
      assert(a, 'content.edit');
      return d.repo.facets(locale);
    },

    /**
     * Xem trước TRƯỚC khi đồng bộ: thêm món nào, bớt món nào, giá đề xuất bao nhiêu.
     * Không ghi gì cả – đồng bộ là một hành động riêng người dùng phải bấm.
     */
    async preview(a: Actor, productId: string, locale = 'vi', override?: { rule?: BundleRule; pricing?: PricingRule }) {
      assert(a, 'pricing.edit');
      const cfg = await d.repo.bundleConfig(productId, locale);
      if (!cfg) throw new DomainError('NOT_FOUND');

      const rule = override?.rule ?? cfg.rule;
      const pricing = override?.pricing ?? cfg.pricing;
      const { members, diff, price } = await compute(productId, locale, rule, pricing, cfg.priceVnd);

      const tier = await d.repo.tierForProduct(productId);
      return {
        productId,
        nameVi: cfg.nameVi,
        currentPriceVnd: cfg.priceVnd,
        lastSyncedAt: cfg.lastSyncedAt,
        rule,
        pricing,
        members,
        diff,
        price,
        /** Cảnh báo nếu giá đề xuất lệch bậc đã gán – cảnh báo, không chặn */
        tierWarning: checkPriceTier(price.suggestedVnd, tier) as PriceWarning | null,
      };
    },

    async saveConfig(a: Actor, productId: string, rule: BundleRule, pricing: PricingRule) {
      assert(a, 'pricing.edit');
      if (!(await d.repo.bundleConfig(productId, 'vi'))) throw new DomainError('NOT_FOUND');
      if (pricing.discountPercent < 0 || pricing.discountPercent > 90) throw new DomainError('DISCOUNT_INVALID');
      if (pricing.roundToVnd < 0) throw new DomainError('ROUND_INVALID');
      if (pricing.floorVnd != null && pricing.capVnd != null && pricing.floorVnd > pricing.capVnd) throw new DomainError('FLOOR_ABOVE_CAP');
      if (rule.maxItems != null && rule.maxItems < 0) throw new DomainError('MAX_ITEMS_INVALID');

      await d.repo.saveBundleConfig(productId, rule, pricing);
      await d.audit(a.id, 'BUNDLE_CONFIG_SAVE', 'product', productId, { mode: rule.mode, strategy: pricing.strategy, discountPercent: pricing.discountPercent });
    },

    /**
     * Kết tinh luật xuống `package_items`.
     *
     * Đây là chỗ DUY NHẤT quyền của người đã mua thay đổi, nên phải có người bấm:
     * luật không bao giờ được áp ngầm lúc kiểm tra quyền.
     * `applyPrice` = true thì đặt luôn giá đề xuất cho combo.
     */
    async sync(a: Actor, productId: string, opts: { locale?: string; applyPrice?: boolean } = {}) {
      assert(a, 'pricing.edit');
      const locale = opts.locale ?? 'vi';
      const cfg = await d.repo.bundleConfig(productId, locale);
      if (!cfg) throw new DomainError('NOT_FOUND');

      const { members, diff, price } = await compute(productId, locale, cfg.rule, cfg.pricing, cfg.priceVnd);
      if (members.length === 0) throw new DomainError('BUNDLE_EMPTY');

      const count = await d.repo.replaceMembers(
        productId,
        members.map((m) => ({ itemType: m.itemType, itemId: m.itemId })),
        new Date(),
      );

      let appliedPriceVnd: number | null = null;
      if (opts.applyPrice && cfg.pricing.strategy !== 'MANUAL' && price.suggestedVnd !== cfg.priceVnd) {
        await d.repo.setProductPrice(productId, price.suggestedVnd);
        appliedPriceVnd = price.suggestedVnd;
      }

      await d.audit(a.id, 'BUNDLE_SYNC', 'product', productId, {
        count,
        added: diff.added.map((m) => m.itemId),
        removed: diff.removed.map((m) => m.itemId),
        appliedPriceVnd,
      });
      return { count, diff, price, appliedPriceVnd };
    },

    /** Đồng bộ mọi combo đang bật luật – dùng khi vừa đổi % giảm chung hoặc vừa thêm skill mới */
    async syncAll(a: Actor, opts: { locale?: string; applyPrice?: boolean } = {}) {
      assert(a, 'pricing.edit');
      const locale = opts.locale ?? 'vi';
      const all = await d.repo.bundles(locale);
      const results: { productId: string; nameVi: string | null; count: number; appliedPriceVnd: number | null; error: string | null }[] = [];

      for (const b of all) {
        if (b.rule.mode === 'MANUAL') continue; // combo chọn tay thì không ai được tự sửa thành viên
        try {
          const r = await this.sync(a, b.productId, { locale, applyPrice: opts.applyPrice });
          results.push({ productId: b.productId, nameVi: b.nameVi, count: r.count, appliedPriceVnd: r.appliedPriceVnd, error: null });
        } catch (e) {
          // Một combo lỗi không được chặn các combo còn lại
          results.push({ productId: b.productId, nameVi: b.nameVi, count: 0, appliedPriceVnd: null, error: e instanceof DomainError ? e.code : 'UNKNOWN' });
        }
      }
      await d.audit(a.id, 'BUNDLE_SYNC_ALL', 'product', 'all', { total: results.length, failed: results.filter((r) => r.error).length });
      return results;
    },

    // ---------- Bậc giá ----------

    async priceTiers(a: Actor) {
      assert(a, 'pricing.edit');
      return d.repo.priceTiers();
    },

    async savePriceTier(a: Actor, input: PriceTierInput) {
      assert(a, 'pricing.edit');
      const key = input.key.trim().toLowerCase();
      if (!TIER_KEY_RE.test(key)) throw new DomainError('TIER_KEY_INVALID');
      if (!input.texts.vi?.name?.trim()) throw new DomainError('VI_TITLE_REQUIRED');
      if (!Number.isInteger(input.minVnd) || input.minVnd < 0) throw new DomainError('TIER_RANGE_INVALID');
      if (input.maxVnd != null && (!Number.isInteger(input.maxVnd) || input.maxVnd < input.minVnd)) throw new DomainError('TIER_RANGE_INVALID');

      const existing = await d.repo.priceTiers();
      if (!input.id && existing.length >= MAX_TIERS) throw new DomainError('TOO_MANY_TIERS');
      if (existing.some((t) => t.key === key && t.id !== input.id)) throw new DomainError('TIER_KEY_EXISTS');

      const id = await d.repo.savePriceTier({ ...input, key });
      await d.audit(a.id, input.id ? 'PRICE_TIER_UPDATE' : 'PRICE_TIER_CREATE', 'price_tier', id, { key, minVnd: input.minVnd, maxVnd: input.maxVnd });
      return id;
    },

    async deletePriceTier(a: Actor, id: string) {
      assert(a, 'pricing.edit');
      const tier = (await d.repo.priceTiers()).find((t) => t.id === id);
      if (!tier) throw new DomainError('NOT_FOUND');
      // Xoá bậc đang có sản phẩm gán sẽ làm mất thông tin phân bậc mà không ai biết
      if (tier.productCount > 0) throw new DomainError('TIER_IN_USE');
      await d.repo.deletePriceTier(id);
      await d.audit(a.id, 'PRICE_TIER_DELETE', 'price_tier', id, { key: tier.key });
    },

    async setProductTier(a: Actor, productId: string, tierId: string | null) {
      assert(a, 'pricing.edit');
      await d.repo.setProductTier(productId, tierId);
      await d.audit(a.id, 'PRODUCT_TIER_SET', 'product', productId, { tierId });
    },

    /** Bậc mà một mức giá rơi vào + cảnh báo so với bậc đã gán */
    async checkPrice(a: Actor, priceVnd: number, assignedTierId: string | null) {
      assert(a, 'pricing.edit');
      const tiers = await d.repo.priceTiers();
      const active: PriceTier[] = tiers.filter((t) => t.isActive).map((t) => ({ key: t.key, minVnd: t.minVnd, maxVnd: t.maxVnd, sortOrder: t.sortOrder }));
      const assigned = assignedTierId ? active.find((t) => t.key === tiers.find((x) => x.id === assignedTierId)?.key) ?? null : null;
      return { fallsInto: tierFor(priceVnd, active), warning: checkPriceTier(priceVnd, assigned) };
    },
  };
}

export type BundleAdminService = ReturnType<typeof makeBundleAdminService>;
export type BundlePreview = Awaited<ReturnType<BundleAdminService['preview']>>;
export type { PriceSuggestion };
