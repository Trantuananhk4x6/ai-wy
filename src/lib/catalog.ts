import 'server-only';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { effectivePrice } from './format';

const S = schema;

export async function listCategories(locale: string) {
  const db = await getDb();
  return db.select({ id: S.categories.id, key: S.categories.key, name: S.categoryTranslations.name, slug: S.categoryTranslations.slug })
    .from(S.categories).innerJoin(S.categoryTranslations, and(eq(S.categoryTranslations.categoryId, S.categories.id), eq(S.categoryTranslations.locale, locale)))
    .orderBy(asc(S.categories.sortOrder));
}

export async function listSkills(locale: string, opts: { category?: string; mode?: string; q?: string } = {}) {
  const db = await getDb();
  const rows = await db.select({
    id: S.skills.id, level: S.skills.level, estMinutes: S.skills.estMinutes, accessMode: S.skills.accessMode, aiTools: S.skills.aiTools,
    isProLibrary: S.skills.isProLibrary, categoryKey: S.categories.key, title: S.skillTranslations.title, slug: S.skillTranslations.slug, summary: S.skillTranslations.summary,
  }).from(S.skills)
    .innerJoin(S.skillTranslations, and(eq(S.skillTranslations.skillId, S.skills.id), eq(S.skillTranslations.locale, locale)))
    .leftJoin(S.categories, eq(S.categories.id, S.skills.categoryId))
    .where(eq(S.skills.status, 'PUBLISHED'))
    .orderBy(desc(S.skills.createdAt));
  const prices = await productPrices('SKILL', rows.map((r) => r.id));
  return rows
    .filter((r) => !opts.category || r.categoryKey === opts.category)
    .filter((r) => !opts.mode || (opts.mode === 'free' ? r.accessMode === 'FREE' : r.accessMode !== 'FREE'))
    .map((r) => ({ ...r, price: prices.get(r.id) ?? null }));
}

async function productPrices(type: 'SKILL' | 'COURSE' | 'RESOURCE', ids: string[]) {
  const map = new Map<string, { productId: string; price: number; listPrice: number }>();
  if (!ids.length) return map;
  const db = await getDb();
  const col = type === 'SKILL' ? S.products.skillId : type === 'COURSE' ? S.products.courseId : S.products.resourceId;
  const rows = await db.select().from(S.products).where(and(eq(S.products.type, type), inArray(col, ids), eq(S.products.isActive, true)));
  for (const p of rows) {
    const key = (type === 'SKILL' ? p.skillId : type === 'COURSE' ? p.courseId : p.resourceId)!;
    map.set(key, { productId: p.id, price: effectivePrice(p), listPrice: p.priceVnd });
  }
  return map;
}

export async function getSkillBySlug(locale: string, slug: string) {
  const db = await getDb();
  const [row] = await db.select({ s: S.skills, t: S.skillTranslations }).from(S.skillTranslations)
    .innerJoin(S.skills, eq(S.skills.id, S.skillTranslations.skillId))
    .where(and(eq(S.skillTranslations.locale, locale), eq(S.skillTranslations.slug, slug), eq(S.skills.status, 'PUBLISHED'))).limit(1);
  if (!row) return null;
  const alternates = await db.select({ locale: S.skillTranslations.locale, slug: S.skillTranslations.slug }).from(S.skillTranslations).where(eq(S.skillTranslations.skillId, row.s.id));
  const price = (await productPrices('SKILL', [row.s.id])).get(row.s.id) ?? null;
  // Combo chứa skill này
  const combos = await combosContaining('SKILL', row.s.id, locale);
  return { skill: row.s, tr: row.t, alternates, price, combos };
}

export async function combosContaining(type: 'SKILL' | 'COURSE' | 'RESOURCE', id: string, locale: string) {
  const db = await getDb();
  return db.select({ productId: S.products.id, name: S.productTranslations.name, slug: S.productTranslations.slug, priceVnd: S.products.priceVnd, salePriceVnd: S.products.salePriceVnd, saleEndsAt: S.products.saleEndsAt })
    .from(S.packageItems).innerJoin(S.products, eq(S.products.id, S.packageItems.productId))
    .innerJoin(S.productTranslations, and(eq(S.productTranslations.productId, S.products.id), eq(S.productTranslations.locale, locale)))
    .where(and(eq(S.packageItems.itemType, type), eq(S.packageItems.itemId, id), eq(S.products.isActive, true)));
}

export async function listCourses(locale: string) {
  const db = await getDb();
  const rows = await db.select({ id: S.courses.id, level: S.courses.level, durationMin: S.courses.durationMin, title: S.courseTranslations.title, slug: S.courseTranslations.slug, subtitle: S.courseTranslations.subtitle })
    .from(S.courses).innerJoin(S.courseTranslations, and(eq(S.courseTranslations.courseId, S.courses.id), eq(S.courseTranslations.locale, locale)))
    .where(eq(S.courses.status, 'PUBLISHED')).orderBy(desc(S.courses.createdAt));
  const prices = await productPrices('COURSE', rows.map((r) => r.id));
  const counts = rows.length ? await db.select({ courseId: S.lessons.courseId }).from(S.lessons).where(inArray(S.lessons.courseId, rows.map((r) => r.id))) : [];
  return rows.map((r) => ({ ...r, price: prices.get(r.id) ?? null, lessons: counts.filter((c) => c.courseId === r.id).length }));
}

export async function getCourseBySlug(locale: string, slug: string) {
  const db = await getDb();
  const [row] = await db.select({ c: S.courses, t: S.courseTranslations }).from(S.courseTranslations)
    .innerJoin(S.courses, eq(S.courses.id, S.courseTranslations.courseId))
    .where(and(eq(S.courseTranslations.locale, locale), eq(S.courseTranslations.slug, slug), eq(S.courses.status, 'PUBLISHED'))).limit(1);
  if (!row) return null;
  const lessonRows = await db.select({ l: S.lessons, t: S.lessonTranslations }).from(S.lessons)
    .innerJoin(S.lessonTranslations, and(eq(S.lessonTranslations.lessonId, S.lessons.id), eq(S.lessonTranslations.locale, locale)))
    .where(eq(S.lessons.courseId, row.c.id)).orderBy(asc(S.lessons.sortOrder));
  const skillRows = await db.select({ id: S.skills.id, title: S.skillTranslations.title, slug: S.skillTranslations.slug })
    .from(S.courseSkills).innerJoin(S.skills, eq(S.skills.id, S.courseSkills.skillId))
    .innerJoin(S.skillTranslations, and(eq(S.skillTranslations.skillId, S.skills.id), eq(S.skillTranslations.locale, locale)))
    .where(eq(S.courseSkills.courseId, row.c.id)).orderBy(asc(S.courseSkills.sortOrder));
  const alternates = await db.select({ locale: S.courseTranslations.locale, slug: S.courseTranslations.slug }).from(S.courseTranslations).where(eq(S.courseTranslations.courseId, row.c.id));
  const price = (await productPrices('COURSE', [row.c.id])).get(row.c.id) ?? null;
  const combos = await combosContaining('COURSE', row.c.id, locale);
  return { course: row.c, tr: row.t, lessons: lessonRows, skills: skillRows, alternates, price, combos };
}

export async function listResources(locale: string) {
  const db = await getDb();
  const rows = await db.select({ id: S.resources.id, kind: S.resources.kind, repoUrl: S.resources.repoUrl, license: S.resources.license, isProLibrary: S.resources.isProLibrary, title: S.resourceTranslations.title, slug: S.resourceTranslations.slug, description: S.resourceTranslations.description, setupGuide: S.resourceTranslations.setupGuide })
    .from(S.resources).innerJoin(S.resourceTranslations, and(eq(S.resourceTranslations.resourceId, S.resources.id), eq(S.resourceTranslations.locale, locale)))
    .where(eq(S.resources.status, 'PUBLISHED'));
  const prices = await productPrices('RESOURCE', rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, price: prices.get(r.id) ?? null }));
}

export async function listBundles(locale: string) {
  const db = await getDb();
  const rows = await db.select({ p: S.products, t: S.productTranslations }).from(S.products)
    .innerJoin(S.productTranslations, and(eq(S.productTranslations.productId, S.products.id), eq(S.productTranslations.locale, locale)))
    .where(and(eq(S.products.type, 'COMBO'), eq(S.products.isActive, true))).orderBy(asc(S.products.sortOrder));
  const out = [];
  for (const r of rows) out.push({ ...r, ...(await bundleValue(r.p.id, locale)) });
  return out;
}

/** Thành phần combo + tổng giá lẻ để hiện “tiết kiệm X%” */
export async function bundleValue(productId: string, locale: string) {
  const db = await getDb();
  const items = await db.select().from(S.packageItems).where(eq(S.packageItems.productId, productId));
  const parts: { type: string; id: string; title: string; slug: string; price: number }[] = [];
  for (const it of items) {
    if (it.itemType === 'SKILL') {
      const [t] = await db.select().from(S.skillTranslations).where(and(eq(S.skillTranslations.skillId, it.itemId), eq(S.skillTranslations.locale, locale)));
      const [p] = await db.select().from(S.products).where(and(eq(S.products.type, 'SKILL'), eq(S.products.skillId, it.itemId)));
      if (t) parts.push({ type: 'SKILL', id: it.itemId, title: t.title, slug: t.slug, price: p ? effectivePrice(p) : 0 });
    } else if (it.itemType === 'COURSE') {
      const [t] = await db.select().from(S.courseTranslations).where(and(eq(S.courseTranslations.courseId, it.itemId), eq(S.courseTranslations.locale, locale)));
      const [p] = await db.select().from(S.products).where(and(eq(S.products.type, 'COURSE'), eq(S.products.courseId, it.itemId)));
      if (t) parts.push({ type: 'COURSE', id: it.itemId, title: t.title, slug: t.slug, price: p ? effectivePrice(p) : 0 });
    } else if (it.itemType === 'RESOURCE') {
      const [t] = await db.select().from(S.resourceTranslations).where(and(eq(S.resourceTranslations.resourceId, it.itemId), eq(S.resourceTranslations.locale, locale)));
      const [p] = await db.select().from(S.products).where(and(eq(S.products.type, 'RESOURCE'), eq(S.products.resourceId, it.itemId)));
      if (t) parts.push({ type: 'RESOURCE', id: it.itemId, title: t.title, slug: t.slug, price: p ? effectivePrice(p) : 0 });
    }
  }
  const sumPrice = parts.reduce((a, b) => a + b.price, 0);
  return { parts, sumPrice };
}

export async function getBundleBySlug(locale: string, slug: string) {
  const db = await getDb();
  const [row] = await db.select({ p: S.products, t: S.productTranslations }).from(S.productTranslations)
    .innerJoin(S.products, eq(S.products.id, S.productTranslations.productId))
    .where(and(eq(S.productTranslations.locale, locale), eq(S.productTranslations.slug, slug), eq(S.products.type, 'COMBO'))).limit(1);
  if (!row) return null;
  const alternates = await db.select({ locale: S.productTranslations.locale, slug: S.productTranslations.slug }).from(S.productTranslations).where(eq(S.productTranslations.productId, row.p.id));
  return { ...row, ...(await bundleValue(row.p.id, locale)), alternates };
}

export async function listMemberships(locale: string) {
  const db = await getDb();
  return db.select({ p: S.products, t: S.productTranslations }).from(S.products)
    .innerJoin(S.productTranslations, and(eq(S.productTranslations.productId, S.products.id), eq(S.productTranslations.locale, locale)))
    .where(and(eq(S.products.type, 'MEMBERSHIP'), eq(S.products.isActive, true))).orderBy(asc(S.products.sortOrder));
}
