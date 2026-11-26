// Read model của catalog: truy vấn Drizzle, trả về kiểu domain. Không chứa quy tắc quyền.
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import { effectivePrice } from '@/modules/commerce/domain/pricing';
import type { CatalogRepository } from '../application/ports';
import type { BundlePart, PriceInfo } from '../domain/types';

type Owned = 'SKILL' | 'COURSE' | 'RESOURCE';

export function makeCatalogRepository(db: DbProvider): CatalogRepository {
  async function prices(type: Owned, ids: string[]) {
    const map = new Map<string, PriceInfo>();
    if (!ids.length) return map;
    const col = type === 'SKILL' ? S.products.skillId : type === 'COURSE' ? S.products.courseId : S.products.resourceId;
    const rows = await (await db()).select().from(S.products).where(and(eq(S.products.type, type), inArray(col, ids), eq(S.products.isActive, true)));
    for (const p of rows) {
      const key = (type === 'SKILL' ? p.skillId : type === 'COURSE' ? p.courseId : p.resourceId)!;
      map.set(key, { productId: p.id, price: effectivePrice(p), listPrice: p.priceVnd });
    }
    return map;
  }

  async function combosContaining(type: Owned, id: string, locale: string) {
    const rows = await (await db()).select({ p: S.products, name: S.productTranslations.name, slug: S.productTranslations.slug })
      .from(S.packageItems).innerJoin(S.products, eq(S.products.id, S.packageItems.productId))
      .innerJoin(S.productTranslations, and(eq(S.productTranslations.productId, S.products.id), eq(S.productTranslations.locale, locale)))
      .where(and(eq(S.packageItems.itemType, type), eq(S.packageItems.itemId, id), eq(S.products.isActive, true)));
    return rows.map((r) => ({ productId: r.p.id, name: r.name, slug: r.slug, price: effectivePrice(r.p) }));
  }

  async function bundleParts(productId: string, locale: string) {
    const d = await db();
    const items = await d.select().from(S.packageItems).where(eq(S.packageItems.productId, productId));
    const parts: BundlePart[] = [];
    for (const it of items) {
      if (it.itemType === 'SKILL') {
        const [t] = await d.select().from(S.skillTranslations).where(and(eq(S.skillTranslations.skillId, it.itemId), eq(S.skillTranslations.locale, locale)));
        if (t) parts.push({ type: 'SKILL', id: it.itemId, title: t.title, slug: t.slug, price: (await prices('SKILL', [it.itemId])).get(it.itemId)?.price ?? 0 });
      } else if (it.itemType === 'COURSE') {
        const [t] = await d.select().from(S.courseTranslations).where(and(eq(S.courseTranslations.courseId, it.itemId), eq(S.courseTranslations.locale, locale)));
        if (t) parts.push({ type: 'COURSE', id: it.itemId, title: t.title, slug: t.slug, price: (await prices('COURSE', [it.itemId])).get(it.itemId)?.price ?? 0 });
      } else if (it.itemType === 'RESOURCE') {
        const [t] = await d.select().from(S.resourceTranslations).where(and(eq(S.resourceTranslations.resourceId, it.itemId), eq(S.resourceTranslations.locale, locale)));
        if (t) parts.push({ type: 'RESOURCE', id: it.itemId, title: t.title, slug: t.slug, price: (await prices('RESOURCE', [it.itemId])).get(it.itemId)?.price ?? 0 });
      }
    }
    return { parts, sumPrice: parts.reduce((a, b) => a + b.price, 0) };
  }

  return {
    async categories(locale) {
      return (await db()).select({ id: S.categories.id, key: S.categories.key, name: S.categoryTranslations.name, slug: S.categoryTranslations.slug })
        .from(S.categories).innerJoin(S.categoryTranslations, and(eq(S.categoryTranslations.categoryId, S.categories.id), eq(S.categoryTranslations.locale, locale)))
        .orderBy(asc(S.categories.sortOrder));
    },

    async skills(locale) {
      const rows = await (await db()).select({
        id: S.skills.id, level: S.skills.level, estMinutes: S.skills.estMinutes, accessMode: S.skills.accessMode, aiTools: S.skills.aiTools,
        isProLibrary: S.skills.isProLibrary, categoryKey: S.categories.key, title: S.skillTranslations.title, slug: S.skillTranslations.slug, summary: S.skillTranslations.summary,
      }).from(S.skills)
        .innerJoin(S.skillTranslations, and(eq(S.skillTranslations.skillId, S.skills.id), eq(S.skillTranslations.locale, locale)))
        .leftJoin(S.categories, eq(S.categories.id, S.skills.categoryId))
        .where(eq(S.skills.status, 'PUBLISHED')).orderBy(desc(S.skills.createdAt));
      const p = await prices('SKILL', rows.map((r) => r.id));
      return rows.map((r) => ({ ...r, price: p.get(r.id) ?? null }));
    },

    async skillBySlug(locale, slug) {
      const d = await db();
      const [row] = await d.select({ s: S.skills, t: S.skillTranslations }).from(S.skillTranslations)
        .innerJoin(S.skills, eq(S.skills.id, S.skillTranslations.skillId))
        .where(and(eq(S.skillTranslations.locale, locale), eq(S.skillTranslations.slug, slug), eq(S.skills.status, 'PUBLISHED'))).limit(1);
      if (!row) return null;
      const alternates = await d.select({ locale: S.skillTranslations.locale, slug: S.skillTranslations.slug }).from(S.skillTranslations).where(eq(S.skillTranslations.skillId, row.s.id));
      return {
        skill: row.s, tr: row.t, alternates,
        price: (await prices('SKILL', [row.s.id])).get(row.s.id) ?? null,
        combos: await combosContaining('SKILL', row.s.id, locale),
      };
    },

    async courses(locale) {
      const d = await db();
      const rows = await d.select({ id: S.courses.id, level: S.courses.level, durationMin: S.courses.durationMin, title: S.courseTranslations.title, slug: S.courseTranslations.slug, subtitle: S.courseTranslations.subtitle })
        .from(S.courses).innerJoin(S.courseTranslations, and(eq(S.courseTranslations.courseId, S.courses.id), eq(S.courseTranslations.locale, locale)))
        .where(eq(S.courses.status, 'PUBLISHED')).orderBy(desc(S.courses.createdAt));
      const p = await prices('COURSE', rows.map((r) => r.id));
      const counts = rows.length ? await d.select({ courseId: S.lessons.courseId }).from(S.lessons).where(inArray(S.lessons.courseId, rows.map((r) => r.id))) : [];
      return rows.map((r) => ({ ...r, price: p.get(r.id) ?? null, lessons: counts.filter((c) => c.courseId === r.id).length }));
    },

    async courseBySlug(locale, slug) {
      const d = await db();
      const [row] = await d.select({ c: S.courses, t: S.courseTranslations }).from(S.courseTranslations)
        .innerJoin(S.courses, eq(S.courses.id, S.courseTranslations.courseId))
        .where(and(eq(S.courseTranslations.locale, locale), eq(S.courseTranslations.slug, slug), eq(S.courses.status, 'PUBLISHED'))).limit(1);
      if (!row) return null;
      const lessons = await d.select({ l: S.lessons, t: S.lessonTranslations }).from(S.lessons)
        .innerJoin(S.lessonTranslations, and(eq(S.lessonTranslations.lessonId, S.lessons.id), eq(S.lessonTranslations.locale, locale)))
        .where(eq(S.lessons.courseId, row.c.id)).orderBy(asc(S.lessons.sortOrder));
      const skills = await d.select({ id: S.skills.id, title: S.skillTranslations.title, slug: S.skillTranslations.slug })
        .from(S.courseSkills).innerJoin(S.skills, eq(S.skills.id, S.courseSkills.skillId))
        .innerJoin(S.skillTranslations, and(eq(S.skillTranslations.skillId, S.skills.id), eq(S.skillTranslations.locale, locale)))
        .where(eq(S.courseSkills.courseId, row.c.id)).orderBy(asc(S.courseSkills.sortOrder));
      const alternates = await d.select({ locale: S.courseTranslations.locale, slug: S.courseTranslations.slug }).from(S.courseTranslations).where(eq(S.courseTranslations.courseId, row.c.id));
      return {
        course: row.c, tr: row.t, lessons, skills, alternates,
        price: (await prices('COURSE', [row.c.id])).get(row.c.id) ?? null,
        combos: await combosContaining('COURSE', row.c.id, locale),
      };
    },

    async resources(locale) {
      const rows = await (await db()).select({ id: S.resources.id, kind: S.resources.kind, repoUrl: S.resources.repoUrl, license: S.resources.license, isProLibrary: S.resources.isProLibrary, title: S.resourceTranslations.title, slug: S.resourceTranslations.slug, description: S.resourceTranslations.description, setupGuide: S.resourceTranslations.setupGuide })
        .from(S.resources).innerJoin(S.resourceTranslations, and(eq(S.resourceTranslations.resourceId, S.resources.id), eq(S.resourceTranslations.locale, locale)))
        .where(eq(S.resources.status, 'PUBLISHED'));
      const p = await prices('RESOURCE', rows.map((r) => r.id));
      const out = [];
      for (const r of rows) out.push({ ...r, price: p.get(r.id) ?? null, combos: await combosContaining('RESOURCE', r.id, locale) });
      return out;
    },

    async bundles(locale) {
      const rows = await (await db()).select({ p: S.products, t: S.productTranslations }).from(S.products)
        .innerJoin(S.productTranslations, and(eq(S.productTranslations.productId, S.products.id), eq(S.productTranslations.locale, locale)))
        .where(and(eq(S.products.type, 'COMBO'), eq(S.products.isActive, true))).orderBy(asc(S.products.sortOrder));
      const out = [];
      for (const r of rows) out.push({ id: r.p.id, name: r.t.name, slug: r.t.slug, description: r.t.description, price: effectivePrice(r.p), ...(await bundleParts(r.p.id, locale)) });
      return out;
    },

    async bundleBySlug(locale, slug) {
      const d = await db();
      const [row] = await d.select({ p: S.products, t: S.productTranslations }).from(S.productTranslations)
        .innerJoin(S.products, eq(S.products.id, S.productTranslations.productId))
        .where(and(eq(S.productTranslations.locale, locale), eq(S.productTranslations.slug, slug), eq(S.products.type, 'COMBO'))).limit(1);
      if (!row) return null;
      const alternates = await d.select({ locale: S.productTranslations.locale, slug: S.productTranslations.slug }).from(S.productTranslations).where(eq(S.productTranslations.productId, row.p.id));
      return { id: row.p.id, name: row.t.name, slug: row.t.slug, description: row.t.description, price: effectivePrice(row.p), alternates, ...(await bundleParts(row.p.id, locale)) };
    },

    async memberships(locale) {
      const rows = await (await db()).select({ p: S.products, t: S.productTranslations }).from(S.products)
        .innerJoin(S.productTranslations, and(eq(S.productTranslations.productId, S.products.id), eq(S.productTranslations.locale, locale)))
        .where(and(eq(S.products.type, 'MEMBERSHIP'), eq(S.products.isActive, true))).orderBy(asc(S.products.sortOrder));
      return rows.map((r) => ({ id: r.p.id, name: r.t.name, description: r.t.description, price: effectivePrice(r.p), accessDays: r.p.accessDays, isFeatured: r.p.isFeatured }));
    },

    async incrementCopies(skillId) {
      await (await db()).update(S.skills).set({ copies: sql`${S.skills.copies} + 1` }).where(eq(S.skills.id, skillId));
    },

    async titlesByIds(locale, courseIds, skillIds) {
      const d = await db();
      const courses = courseIds.length ? await d.select({ id: S.courseTranslations.courseId, title: S.courseTranslations.title, slug: S.courseTranslations.slug }).from(S.courseTranslations).where(and(inArray(S.courseTranslations.courseId, courseIds), eq(S.courseTranslations.locale, locale))) : [];
      const skills = skillIds.length ? await d.select({ id: S.skillTranslations.skillId, title: S.skillTranslations.title, slug: S.skillTranslations.slug }).from(S.skillTranslations).where(and(inArray(S.skillTranslations.skillId, skillIds), eq(S.skillTranslations.locale, locale))) : [];
      return { courses, skills };
    },
  };
}
