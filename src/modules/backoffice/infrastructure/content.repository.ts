import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider, DB } from '@/shared/db/client';
import { slugify } from '@/shared/lib/format';
import type { ContentRepository, CourseTextInput, LessonTextInput, ProductTextInput } from '../application/ports';

const LOCALES = ['vi', 'en'] as const;

/** Slug duy nhất trong (locale, slug): trùng thì thêm hậu tố ngắn */
async function uniqueSlug(tx: DB, table: typeof S.courseTranslations | typeof S.productTranslations, locale: string, wanted: string, ownerCol: 'courseId' | 'productId', ownerId: string) {
  const base = slugify(wanted) || 'muc';
  for (let i = 0; i < 20; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const rows = await tx.select().from(table).where(and(eq(table.locale, locale), eq(table.slug, slug))).limit(1);
    const owner = rows[0] as Record<string, string> | undefined;
    if (!owner || owner[ownerCol] === ownerId) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export function makeContentRepository(db: DbProvider): ContentRepository {
  return {
    // ---------------- Khóa học ----------------
    async courses() {
      const d = await db();
      const [courses, trs, lessonCounts, products] = await Promise.all([
        d.select().from(S.courses).orderBy(desc(S.courses.createdAt)),
        d.select({ courseId: S.courseTranslations.courseId, locale: S.courseTranslations.locale, title: S.courseTranslations.title }).from(S.courseTranslations),
        d.select({ courseId: S.lessons.courseId, n: count() }).from(S.lessons).groupBy(S.lessons.courseId),
        d.select().from(S.products).where(and(eq(S.products.type, 'COURSE'), eq(S.products.isActive, true))),
      ]);
      return courses.map((c) => {
        const tr = trs.filter((t) => t.courseId === c.id);
        return {
          id: c.id, titleVi: tr.find((t) => t.locale === 'vi')?.title ?? tr[0]?.title ?? null, locales: tr.map((t) => t.locale), status: c.status,
          lessons: Number(lessonCounts.find((l) => l.courseId === c.id)?.n ?? 0), price: products.find((p) => p.courseId === c.id)?.priceVnd ?? null,
        };
      });
    },

    async courseForEdit(id) {
      const d = await db();
      const [c] = await d.select().from(S.courses).where(eq(S.courses.id, id));
      if (!c) return null;
      const [trs, lessonRows, ltrs, skills, [product]] = await Promise.all([
        d.select().from(S.courseTranslations).where(eq(S.courseTranslations.courseId, id)),
        d.select().from(S.lessons).where(eq(S.lessons.courseId, id)).orderBy(asc(S.lessons.sortOrder)),
        d.select().from(S.lessonTranslations).innerJoin(S.lessons, eq(S.lessons.id, S.lessonTranslations.lessonId)).where(eq(S.lessons.courseId, id)),
        d.select().from(S.courseSkills).where(eq(S.courseSkills.courseId, id)),
        d.select().from(S.products).where(and(eq(S.products.type, 'COURSE'), eq(S.products.courseId, id))),
      ]);
      const texts: Partial<Record<'vi' | 'en', CourseTextInput>> = {};
      for (const t of trs) if (t.locale === 'vi' || t.locale === 'en') texts[t.locale] = { title: t.title, slug: t.slug, subtitle: t.subtitle, description: t.description, outcomes: t.outcomes };
      const lessons = lessonRows.map((l) => {
        const lt: Partial<Record<'vi' | 'en', LessonTextInput>> = {};
        for (const { lesson_translations: t } of ltrs.filter((x) => x.lesson_translations.lessonId === l.id)) if (t.locale === 'vi' || t.locale === 'en') lt[t.locale] = { title: t.title, slug: t.slug, content: t.content };
        return { id: l.id, courseId: id, sortOrder: l.sortOrder, isFreePreview: l.isFreePreview, videoId: l.videoId, durationSec: l.durationSec, texts: lt };
      });
      return {
        id: c.id, categoryId: c.categoryId, level: c.level, durationMin: c.durationMin, isProLibrary: c.isProLibrary, includeSkills: c.includeSkills,
        teaserId: c.teaserId, status: c.status, priceVnd: product?.priceVnd ?? 0, skillIds: skills.map((s) => s.skillId), texts, lessons,
      };
    },

    async saveCourse(input) {
      const d = await db();
      return d.transaction(async (txRaw) => {
        const tx = txRaw as unknown as DB;
        const base = { categoryId: input.categoryId, level: input.level, durationMin: input.durationMin, isProLibrary: input.isProLibrary, includeSkills: input.includeSkills, teaserId: input.teaserId, status: input.status };
        let courseId = input.id;
        if (courseId) await tx.update(S.courses).set(base).where(eq(S.courses.id, courseId));
        else courseId = (await tx.insert(S.courses).values(base).returning())[0].id;

        for (const loc of LOCALES) {
          const t = input.texts[loc];
          if (!t?.title) continue;
          const slug = await uniqueSlug(tx, S.courseTranslations, loc, t.slug || t.title, 'courseId', courseId);
          const values = { title: t.title, slug, subtitle: t.subtitle, description: t.description, outcomes: t.outcomes };
          const [ex] = await tx.select().from(S.courseTranslations).where(and(eq(S.courseTranslations.courseId, courseId), eq(S.courseTranslations.locale, loc)));
          if (ex) await tx.update(S.courseTranslations).set(values).where(eq(S.courseTranslations.id, ex.id));
          else await tx.insert(S.courseTranslations).values({ ...values, courseId, locale: loc });
        }

        // Skill đi kèm khóa (nhiều-nhiều): thay toàn bộ danh sách
        await tx.delete(S.courseSkills).where(eq(S.courseSkills.courseId, courseId));
        if (input.skillIds.length) await tx.insert(S.courseSkills).values(input.skillIds.map((skillId, i) => ({ courseId: courseId!, skillId, sortOrder: i })));

        // Sản phẩm bán lẻ của khóa
        const [product] = await tx.select().from(S.products).where(and(eq(S.products.type, 'COURSE'), eq(S.products.courseId, courseId)));
        if (input.priceVnd > 0) {
          if (product) await tx.update(S.products).set({ priceVnd: input.priceVnd, isActive: true }).where(eq(S.products.id, product.id));
          else {
            const [p] = await tx.insert(S.products).values({ type: 'COURSE', courseId, priceVnd: input.priceVnd }).returning();
            for (const loc of LOCALES) {
              const t = input.texts[loc];
              if (t?.title) await tx.insert(S.productTranslations).values({ productId: p.id, locale: loc, name: (loc === 'vi' ? 'Khóa học: ' : 'Course: ') + t.title, slug: `course-${slugify(t.title)}-${p.id.slice(-4)}`, description: t.subtitle });
            }
          }
        } else if (product) await tx.update(S.products).set({ isActive: false }).where(eq(S.products.id, product.id));
        return courseId;
      });
    },

    async saveLesson(input) {
      const d = await db();
      return d.transaction(async (txRaw) => {
        const tx = txRaw as unknown as DB;
        const base = { courseId: input.courseId, sortOrder: input.sortOrder, isFreePreview: input.isFreePreview, videoId: input.videoId, durationSec: input.durationSec };
        let lessonId = input.id;
        if (lessonId) await tx.update(S.lessons).set(base).where(eq(S.lessons.id, lessonId));
        else lessonId = (await tx.insert(S.lessons).values(base).returning())[0].id;
        for (const loc of LOCALES) {
          const t = input.texts[loc];
          if (!t?.title) continue;
          const values = { title: t.title, slug: slugify(t.slug || t.title), content: t.content };
          const [ex] = await tx.select().from(S.lessonTranslations).where(and(eq(S.lessonTranslations.lessonId, lessonId), eq(S.lessonTranslations.locale, loc)));
          if (ex) await tx.update(S.lessonTranslations).set(values).where(eq(S.lessonTranslations.id, ex.id));
          else await tx.insert(S.lessonTranslations).values({ ...values, lessonId, locale: loc });
        }
        return lessonId;
      });
    },

    async deleteLesson(id) {
      await (await db()).delete(S.lessons).where(eq(S.lessons.id, id));
    },

    // ---------------- Sản phẩm: combo & Pro ----------------
    async products() {
      const d = await db();
      const [rows, trs, items] = await Promise.all([
        d.select().from(S.products).where(inArray(S.products.type, ['COMBO', 'MEMBERSHIP'])).orderBy(asc(S.products.type), asc(S.products.sortOrder)),
        d.select().from(S.productTranslations).where(eq(S.productTranslations.locale, 'vi')),
        d.select({ productId: S.packageItems.productId, n: count() }).from(S.packageItems).groupBy(S.packageItems.productId),
      ]);
      return rows.map((p) => ({
        id: p.id, type: p.type, nameVi: trs.find((t) => t.productId === p.id)?.name ?? null, priceVnd: p.priceVnd, salePriceVnd: p.salePriceVnd,
        accessDays: p.accessDays, isActive: p.isActive, items: Number(items.find((i) => i.productId === p.id)?.n ?? 0),
      }));
    },

    async productForEdit(id) {
      const d = await db();
      const [p] = await d.select().from(S.products).where(eq(S.products.id, id));
      if (!p || (p.type !== 'COMBO' && p.type !== 'MEMBERSHIP')) return null;
      const [trs, items] = await Promise.all([
        d.select().from(S.productTranslations).where(eq(S.productTranslations.productId, id)),
        d.select().from(S.packageItems).where(eq(S.packageItems.productId, id)),
      ]);
      const texts: Partial<Record<'vi' | 'en', ProductTextInput>> = {};
      for (const t of trs) if (t.locale === 'vi' || t.locale === 'en') texts[t.locale] = { name: t.name, slug: t.slug, description: t.description };
      return {
        id: p.id, type: p.type, priceVnd: p.priceVnd, salePriceVnd: p.salePriceVnd, saleEndsAt: p.saleEndsAt, accessDays: p.accessDays,
        isActive: p.isActive, isFeatured: p.isFeatured, sortOrder: p.sortOrder,
        items: items.filter((i) => i.itemType !== 'PACKAGE' && i.itemType !== 'MEMBERSHIP').map((i) => ({ type: i.itemType as 'COURSE' | 'SKILL' | 'RESOURCE', id: i.itemId })), texts,
      };
    },

    async saveProduct(input) {
      const d = await db();
      return d.transaction(async (txRaw) => {
        const tx = txRaw as unknown as DB;
        const base = { type: input.type, priceVnd: input.priceVnd, salePriceVnd: input.salePriceVnd, saleEndsAt: input.saleEndsAt, accessDays: input.accessDays, isActive: input.isActive, isFeatured: input.isFeatured, sortOrder: input.sortOrder };
        let productId = input.id;
        if (productId) await tx.update(S.products).set(base).where(eq(S.products.id, productId));
        else productId = (await tx.insert(S.products).values(base).returning())[0].id;
        for (const loc of LOCALES) {
          const t = input.texts[loc];
          if (!t?.name) continue;
          const slug = await uniqueSlug(tx, S.productTranslations, loc, t.slug || t.name, 'productId', productId);
          const values = { name: t.name, slug, description: t.description };
          const [ex] = await tx.select().from(S.productTranslations).where(and(eq(S.productTranslations.productId, productId), eq(S.productTranslations.locale, loc)));
          if (ex) await tx.update(S.productTranslations).set(values).where(eq(S.productTranslations.id, ex.id));
          else await tx.insert(S.productTranslations).values({ ...values, productId, locale: loc });
        }
        // Thành phần combo: người đã mua combo tự được hưởng thành phần mới (quyền tính theo PACKAGE)
        await tx.delete(S.packageItems).where(eq(S.packageItems.productId, productId));
        if (input.items.length) await tx.insert(S.packageItems).values(input.items.map((i) => ({ productId: productId!, itemType: i.type, itemId: i.id })));
        return productId;
      });
    },

    async catalogOptions() {
      const d = await db();
      const [courses, skills, resources, products] = await Promise.all([
        d.select({ id: S.courseTranslations.courseId, title: S.courseTranslations.title }).from(S.courseTranslations).where(eq(S.courseTranslations.locale, 'vi')),
        d.select({ id: S.skillTranslations.skillId, title: S.skillTranslations.title }).from(S.skillTranslations).where(eq(S.skillTranslations.locale, 'vi')),
        d.select({ id: S.resourceTranslations.resourceId, title: S.resourceTranslations.title }).from(S.resourceTranslations).where(eq(S.resourceTranslations.locale, 'vi')),
        d.select().from(S.products).where(and(inArray(S.products.type, ['COURSE', 'SKILL', 'RESOURCE']), eq(S.products.isActive, true))),
      ]);
      const price = (type: string, id: string) => products.find((p) => p.type === type && (p.courseId === id || p.skillId === id || p.resourceId === id))?.priceVnd ?? null;
      return [
        ...courses.map((c) => ({ type: 'COURSE' as const, id: c.id, title: c.title, priceVnd: price('COURSE', c.id) })),
        ...skills.map((s) => ({ type: 'SKILL' as const, id: s.id, title: s.title, priceVnd: price('SKILL', s.id) })),
        ...resources.map((r) => ({ type: 'RESOURCE' as const, id: r.id, title: r.title, priceVnd: price('RESOURCE', r.id) })),
      ];
    },

    // ---------------- Mã giảm giá ----------------
    async coupons() {
      return (await db()).select().from(S.coupons).orderBy(desc(S.coupons.createdAt));
    },
    async couponExists(code) {
      return !!(await (await db()).select({ id: S.coupons.id }).from(S.coupons).where(eq(S.coupons.code, code)).limit(1))[0];
    },
    async createCoupon(input) {
      return (await (await db()).insert(S.coupons).values(input).returning())[0].id;
    },
    async setCouponActive(id, active) {
      await (await db()).update(S.coupons).set({ isActive: active }).where(eq(S.coupons.id, id));
    },
  };
}
