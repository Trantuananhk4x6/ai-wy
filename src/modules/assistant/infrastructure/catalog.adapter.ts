import { and, asc, desc, eq } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { Locale } from '@/shared/i18n/routing';
import { localizedPath } from '@/shared/lib/seo';
import { effectivePrice } from '@/modules/commerce/domain/pricing';
import type { AssistantCatalogReader } from '../application/ports';
import type { LocaleCode, PublicCatalogProduct } from '../domain/types';

/**
 * Public-only catalog reader for the AI Assistant.
 * Explicitly omits promptBody, videoId, setupGuide, driveFileId, and driveUrl
 * so paid content can never leak into AI prompts or replies.
 */
export function makeAssistantCatalogReader(db: DbProvider): AssistantCatalogReader {
  return {
    async listPublicProducts(locale: LocaleCode): Promise<PublicCatalogProduct[]> {
      const d = await db();
      const loc: Locale = locale === 'en' ? 'en' : 'vi';
      const out: PublicCatalogProduct[] = [];

      const [skillRows, courseRows, prodRows] = await Promise.all([
        d
          .select({
            id: S.skills.id,
            accessMode: S.skills.accessMode,
            aiTools: S.skills.aiTools,
            goals: S.skills.goals,
            categoryKey: S.categories.key,
            categoryName: S.categoryTranslations.name,
            title: S.skillTranslations.title,
            slug: S.skillTranslations.slug,
            summary: S.skillTranslations.summary,
          })
          .from(S.skills)
          .innerJoin(S.skillTranslations, and(eq(S.skillTranslations.skillId, S.skills.id), eq(S.skillTranslations.locale, loc)))
          .leftJoin(S.categories, eq(S.categories.id, S.skills.categoryId))
          .leftJoin(S.categoryTranslations, and(eq(S.categoryTranslations.categoryId, S.categories.id), eq(S.categoryTranslations.locale, loc)))
          .where(eq(S.skills.status, 'PUBLISHED'))
          .orderBy(desc(S.skills.createdAt)),

        d
          .select({
            id: S.courses.id,
            title: S.courseTranslations.title,
            slug: S.courseTranslations.slug,
            subtitle: S.courseTranslations.subtitle,
          })
          .from(S.courses)
          .innerJoin(S.courseTranslations, and(eq(S.courseTranslations.courseId, S.courses.id), eq(S.courseTranslations.locale, loc)))
          .where(eq(S.courses.status, 'PUBLISHED'))
          .orderBy(desc(S.courses.createdAt)),

        d
          .select({ p: S.products, t: S.productTranslations })
          .from(S.products)
          .innerJoin(S.productTranslations, and(eq(S.productTranslations.productId, S.products.id), eq(S.productTranslations.locale, loc)))
          .where(eq(S.products.isActive, true))
          .orderBy(asc(S.products.sortOrder)),
      ]);

      const skillProdBySkillId = new Map(prodRows.filter((r) => r.p.type === 'SKILL' && r.p.skillId).map((r) => [r.p.skillId!, r]));
      const courseProdByCourseId = new Map(prodRows.filter((r) => r.p.type === 'COURSE' && r.p.courseId).map((r) => [r.p.courseId!, r]));

      for (const s of skillRows) {
        const prod = skillProdBySkillId.get(s.id);
        const priceVnd = prod ? effectivePrice(prod.p) : 0;
        out.push({
          productId: prod?.p.id ?? `free-skill:${s.id}`,
          kind: 'SKILL',
          slug: s.slug,
          title: s.title,
          subtitle: s.summary,
          priceVnd,
          listPriceVnd: prod?.p.priceVnd ?? 0,
          isFree: s.accessMode === 'FREE' || priceVnd === 0,
          isFeatured: prod?.p.isFeatured ?? false,
          categoryKey: s.categoryKey,
          categoryName: s.categoryName,
          goals: s.goals,
          aiTools: s.aiTools,
          href: localizedPath(loc, { pathname: '/skills/[slug]', params: { slug: s.slug } }),
        });
      }

      for (const c of courseRows) {
        const prod = courseProdByCourseId.get(c.id);
        const priceVnd = prod ? effectivePrice(prod.p) : 0;
        out.push({
          productId: prod?.p.id ?? `free-course:${c.id}`,
          kind: 'COURSE',
          slug: c.slug,
          title: c.title,
          subtitle: c.subtitle,
          priceVnd,
          listPriceVnd: prod?.p.priceVnd ?? 0,
          isFree: priceVnd === 0,
          isFeatured: prod?.p.isFeatured ?? false,
          href: localizedPath(loc, { pathname: '/courses/[slug]', params: { slug: c.slug } }),
        });
      }

      for (const r of prodRows) {
        if (r.p.type !== 'COMBO' && r.p.type !== 'MEMBERSHIP') continue;
        const priceVnd = effectivePrice(r.p);
        out.push({
          productId: r.p.id,
          kind: r.p.type,
          slug: r.t.slug,
          title: r.t.name,
          subtitle: r.t.description,
          priceVnd,
          listPriceVnd: r.p.priceVnd,
          isFree: false,
          isFeatured: r.p.isFeatured,
          accessDays: r.p.accessDays,
          href:
            r.p.type === 'COMBO'
              ? localizedPath(loc, { pathname: '/bundles/[slug]', params: { slug: r.t.slug } })
              : localizedPath(loc, '/pricing'),
        });
      }

      return out;
    },
  };
}
