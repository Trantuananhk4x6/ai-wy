import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider, DB } from '@/shared/db/client';
import { EMPTY_BUNDLE_RULE, type BundleCandidate, type BundleItemType, type BundleLevel, type BundleRule, type BundleSort } from '@/modules/catalog/domain/bundle-rule';
import { DEFAULT_PRICING_RULE, type PriceStrategy, type PriceTier, type PricingRule } from '@/modules/catalog/domain/pricing-rule';
import type { BundleConfigRecord, BundleRepository, PriceTierRecord } from '../application/ports';

const LOCALES = ['vi', 'en'] as const;

/** Giá hiệu lực: dùng giá khuyến mãi khi còn hạn, hệt cách trang bán hàng tính */
const effectivePrice = (p: { priceVnd: number; salePriceVnd: number | null; saleEndsAt: Date | null }, now: Date): number =>
  p.salePriceVnd != null && (p.saleEndsAt == null || p.saleEndsAt > now) ? p.salePriceVnd : p.priceVnd;

const uniqSorted = (xs: string[]): string[] => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b));

export function makeBundleRepository(db: DbProvider): BundleRepository {
  /** Đọc cấu hình đã lưu, chưa có thì trả mặc định (combo mới chưa cấu hình gì) */
  const toRule = (row: typeof S.bundleConfigs.$inferSelect | undefined): BundleRule => row ? {
    mode: row.mode,
    categoryKeys: row.categoryKeys ?? [],
    professions: row.professions ?? [],
    goals: row.goals ?? [],
    levels: (row.levels ?? []) as BundleLevel[],
    itemTypes: (row.itemTypes ?? []) as BundleItemType[],
    includeFree: row.includeFree,
    excludeProductIds: row.excludeProductIds ?? [],
    maxItems: row.maxItems,
    sortBy: row.sortBy as BundleSort,
  } : { ...EMPTY_BUNDLE_RULE };

  const toPricing = (row: typeof S.bundleConfigs.$inferSelect | undefined): PricingRule => row ? {
    strategy: row.strategy as PriceStrategy,
    discountPercent: row.discountPercent,
    perItemVnd: row.perItemVnd,
    roundToVnd: row.roundToVnd,
    floorVnd: row.floorVnd,
    capVnd: row.capVnd,
  } : { ...DEFAULT_PRICING_RULE };

  /** Combo + cấu hình + tên tiếng Việt, gom trong một lượt truy vấn */
  async function bundleRows(locale: string, productId?: string) {
    const d = await db();
    const where = productId
      ? and(eq(S.products.type, 'COMBO'), eq(S.products.id, productId))
      : eq(S.products.type, 'COMBO');
    return d.select({ p: S.products, cfg: S.bundleConfigs, name: S.productTranslations.name })
      .from(S.products)
      .leftJoin(S.bundleConfigs, eq(S.bundleConfigs.productId, S.products.id))
      .leftJoin(S.productTranslations, and(eq(S.productTranslations.productId, S.products.id), eq(S.productTranslations.locale, locale)))
      .where(where)
      .orderBy(asc(S.products.sortOrder));
  }

  const toConfig = (r: Awaited<ReturnType<typeof bundleRows>>[number]): BundleConfigRecord => ({
    productId: r.p.id,
    nameVi: r.name ?? null,
    priceVnd: r.p.priceVnd,
    rule: toRule(r.cfg ?? undefined),
    pricing: toPricing(r.cfg ?? undefined),
    lastSyncedAt: r.cfg?.lastSyncedAt ?? null,
    lastSyncedCount: r.cfg?.lastSyncedCount ?? 0,
  });

  return {
    /**
     * Mọi món có thể vào combo. Gom 4 lượt truy vấn cho toàn bộ danh mục thay vì
     * hỏi từng món – mỗi lượt tới Turso là một lượt gọi mạng.
     */
    async candidates(locale) {
      const d = await db();
      const now = new Date();
      const [products, skills, courseNames, resourceNames, skillNames, categories] = await Promise.all([
        d.select().from(S.products).where(inArray(S.products.type, ['SKILL', 'COURSE', 'RESOURCE'])),
        d.select().from(S.skills),
        d.select({ id: S.courseTranslations.courseId, title: S.courseTranslations.title }).from(S.courseTranslations).where(eq(S.courseTranslations.locale, locale)),
        d.select({ id: S.resourceTranslations.resourceId, title: S.resourceTranslations.title }).from(S.resourceTranslations).where(eq(S.resourceTranslations.locale, locale)),
        d.select({ id: S.skillTranslations.skillId, title: S.skillTranslations.title }).from(S.skillTranslations).where(eq(S.skillTranslations.locale, locale)),
        d.select().from(S.categories),
      ]);

      const catKey = new Map(categories.map((c) => [c.id, c.key]));
      const skillById = new Map(skills.map((s) => [s.id, s]));
      const nameOf = new Map<string, string>([
        ...courseNames.map((x) => [`COURSE:${x.id}`, x.title] as const),
        ...resourceNames.map((x) => [`RESOURCE:${x.id}`, x.title] as const),
        ...skillNames.map((x) => [`SKILL:${x.id}`, x.title] as const),
      ]);

      const out: BundleCandidate[] = [];
      for (const p of products) {
        const itemType = p.type as BundleItemType;
        const itemId = itemType === 'SKILL' ? p.skillId : itemType === 'COURSE' ? p.courseId : p.resourceId;
        if (!itemId) continue; // sản phẩm hỏng dữ liệu – bỏ qua, không làm vỡ cả danh sách

        const sk = itemType === 'SKILL' ? skillById.get(itemId) : undefined;
        const price = effectivePrice(p, now);
        out.push({
          productId: p.id,
          itemType,
          itemId,
          name: nameOf.get(`${itemType}:${itemId}`) ?? itemId,
          categoryKey: sk?.categoryId ? catKey.get(sk.categoryId) ?? null : null,
          level: (sk?.level as BundleLevel | undefined) ?? null,
          professions: sk?.professions ?? [],
          goals: sk?.goals ?? [],
          priceVnd: price,
          isActive: p.isActive,
          // Skill kéo khách: giá 0 hoặc đánh dấu FREE trong skill
          isFree: price <= 0 || sk?.accessMode === 'FREE',
        });
      }
      return out;
    },

    /** Giá trị tích chọn được, lấy từ dữ liệu đang có chứ không gõ cứng danh sách */
    async facets(locale) {
      const d = await db();
      const [cats, names, skills] = await Promise.all([
        d.select().from(S.categories).orderBy(asc(S.categories.sortOrder)),
        d.select({ id: S.categoryTranslations.categoryId, name: S.categoryTranslations.name })
          .from(S.categoryTranslations).where(eq(S.categoryTranslations.locale, locale)),
        d.select({ professions: S.skills.professions, goals: S.skills.goals }).from(S.skills),
      ]);
      const nameOf = new Map(names.map((n) => [n.id, n.name]));
      return {
        categoryKeys: cats.map((c) => ({ key: c.key, name: nameOf.get(c.id) ?? c.key })),
        professions: uniqSorted(skills.flatMap((s) => s.professions ?? [])),
        goals: uniqSorted(skills.flatMap((s) => s.goals ?? [])),
      };
    },

    async bundles(locale) {
      return (await bundleRows(locale)).map(toConfig);
    },

    async bundleConfig(productId, locale) {
      const [row] = await bundleRows(locale, productId);
      return row ? toConfig(row) : null;
    },

    async saveBundleConfig(productId, rule, pricing) {
      const d = await db();
      const values = {
        mode: rule.mode,
        categoryKeys: rule.categoryKeys,
        professions: rule.professions,
        goals: rule.goals,
        levels: rule.levels,
        itemTypes: rule.itemTypes,
        includeFree: rule.includeFree,
        excludeProductIds: rule.excludeProductIds,
        maxItems: rule.maxItems,
        sortBy: rule.sortBy,
        strategy: pricing.strategy,
        discountPercent: pricing.discountPercent,
        perItemVnd: pricing.perItemVnd,
        roundToVnd: pricing.roundToVnd,
        floorVnd: pricing.floorVnd,
        capVnd: pricing.capVnd,
        updatedAt: new Date(),
      };
      await d.insert(S.bundleConfigs).values({ productId, ...values })
        .onConflictDoUpdate({ target: S.bundleConfigs.productId, set: values });
    },

    async currentMembers(productId) {
      const rows = await (await db()).select({ itemType: S.packageItems.itemType, itemId: S.packageItems.itemId })
        .from(S.packageItems).where(eq(S.packageItems.productId, productId));
      return rows.map((r) => ({ itemType: r.itemType as BundleItemType, itemId: r.itemId }));
    },

    /**
     * Ghi đè thành viên và dấu đồng bộ trong CÙNG một transaction: nếu ghi dấu lỗi
     * thì danh sách thành viên cũng không đổi, không bao giờ lệch nhau.
     */
    async replaceMembers(productId, members, at) {
      const d = await db();
      return d.transaction(async (txRaw) => {
        const tx = txRaw as unknown as DB;
        await tx.delete(S.packageItems).where(eq(S.packageItems.productId, productId));
        if (members.length) {
          await tx.insert(S.packageItems).values(members.map((m) => ({ productId, itemType: m.itemType, itemId: m.itemId })));
        }
        const mark = { lastSyncedAt: at, lastSyncedCount: members.length, updatedAt: at };
        await tx.insert(S.bundleConfigs).values({ productId, ...mark })
          .onConflictDoUpdate({ target: S.bundleConfigs.productId, set: mark });
        return members.length;
      });
    },

    async setProductPrice(productId, priceVnd) {
      await (await db()).update(S.products).set({ priceVnd }).where(eq(S.products.id, productId));
    },

    // ---------------- Bậc giá ----------------

    async priceTiers() {
      const d = await db();
      const [tiers, texts, counts] = await Promise.all([
        d.select().from(S.priceTiers).orderBy(asc(S.priceTiers.sortOrder)),
        d.select().from(S.priceTierTranslations),
        d.select({ tierId: S.products.priceTierId, n: sql<number>`count(*)` })
          .from(S.products).where(sql`${S.products.priceTierId} is not null`).groupBy(S.products.priceTierId),
      ]);
      const textOf = (id: string, loc: string) => texts.find((t) => t.tierId === id && t.locale === loc);
      const countOf = new Map(counts.map((c) => [c.tierId, Number(c.n)]));
      return tiers.map<PriceTierRecord>((t) => ({
        id: t.id, key: t.key, minVnd: t.minVnd, maxVnd: t.maxVnd, sortOrder: t.sortOrder, isActive: t.isActive,
        nameVi: textOf(t.id, 'vi')?.name ?? t.key,
        nameEn: textOf(t.id, 'en')?.name ?? textOf(t.id, 'vi')?.name ?? t.key,
        audienceVi: textOf(t.id, 'vi')?.audience ?? '',
        audienceEn: textOf(t.id, 'en')?.audience ?? '',
        productCount: countOf.get(t.id) ?? 0,
      }));
    },

    async savePriceTier(input) {
      const d = await db();
      return d.transaction(async (txRaw) => {
        const tx = txRaw as unknown as DB;
        const base = { key: input.key, minVnd: input.minVnd, maxVnd: input.maxVnd, sortOrder: input.sortOrder, isActive: input.isActive };
        let tierId = input.id;
        if (tierId) await tx.update(S.priceTiers).set(base).where(eq(S.priceTiers.id, tierId));
        else tierId = (await tx.insert(S.priceTiers).values(base).returning())[0].id;

        for (const loc of LOCALES) {
          const t = input.texts[loc];
          if (!t?.name?.trim()) continue;
          const values = { name: t.name.trim(), audience: (t.audience ?? '').trim() };
          const [ex] = await tx.select().from(S.priceTierTranslations)
            .where(and(eq(S.priceTierTranslations.tierId, tierId), eq(S.priceTierTranslations.locale, loc)));
          if (ex) await tx.update(S.priceTierTranslations).set(values).where(eq(S.priceTierTranslations.id, ex.id));
          else await tx.insert(S.priceTierTranslations).values({ ...values, tierId, locale: loc });
        }
        return tierId;
      });
    },

    async deletePriceTier(id) {
      // Bảng products có onDelete: 'set null' nên sản phẩm chỉ mất bậc, không bị xoá
      await (await db()).delete(S.priceTiers).where(eq(S.priceTiers.id, id));
    },

    async tierForProduct(productId) {
      const [row] = await (await db()).select({ t: S.priceTiers }).from(S.products)
        .innerJoin(S.priceTiers, eq(S.priceTiers.id, S.products.priceTierId))
        .where(eq(S.products.id, productId)).limit(1);
      if (!row) return null;
      const t: PriceTier = { key: row.t.key, minVnd: row.t.minVnd, maxVnd: row.t.maxVnd, sortOrder: row.t.sortOrder };
      return t;
    },

    async setProductTier(productId, tierId) {
      await (await db()).update(S.products).set({ priceTierId: tierId }).where(eq(S.products.id, productId));
    },
  };
}
