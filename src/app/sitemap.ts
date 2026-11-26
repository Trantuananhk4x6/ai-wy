import type { MetadataRoute } from 'next';
import { catalogService } from '@/modules/catalog';
import { localizedPath, siteUrl } from '@/shared/lib/seo';
import { routing, type Locale } from '@/shared/i18n/routing';

export const dynamic = 'force-dynamic';

type Href = Parameters<typeof localizedPath>[1];

// Sitemap đa ngôn ngữ: mỗi URL kèm bản ngôn ngữ khác (chỉ những bản đã dịch)
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const out: MetadataRoute.Sitemap = [];
  const add = (hrefs: Partial<Record<Locale, Href>>, priority = 0.7) => {
    const languages: Record<string, string> = {};
    for (const l of routing.locales) if (hrefs[l]) languages[l] = base + localizedPath(l, hrefs[l]!);
    for (const l of routing.locales) if (hrefs[l]) out.push({ url: languages[l], lastModified: new Date(), priority, alternates: { languages } });
  };
  for (const p of ['/', '/skills', '/courses', '/resources', '/pricing', '/tools/need-ai'] as const) add({ vi: p, en: p }, p === '/' ? 1 : 0.8);

  const bySkill = new Map<string, Partial<Record<Locale, Href>>>();
  const byCourse = new Map<string, Partial<Record<Locale, Href>>>();
  const byBundle = new Map<string, Partial<Record<Locale, Href>>>();
  for (const l of routing.locales) {
    for (const s of await catalogService.listSkills(l)) bySkill.set(s.id, { ...bySkill.get(s.id), [l]: { pathname: '/skills/[slug]', params: { slug: s.slug } } });
    for (const c of await catalogService.listCourses(l)) byCourse.set(c.id, { ...byCourse.get(c.id), [l]: { pathname: '/courses/[slug]', params: { slug: c.slug } } });
    for (const b of await catalogService.listBundles(l)) byBundle.set(b.id, { ...byBundle.get(b.id), [l]: { pathname: '/bundles/[slug]', params: { slug: b.slug } } });
  }
  bySkill.forEach((h) => add(h, 0.7));
  byCourse.forEach((h) => add(h, 0.8));
  byBundle.forEach((h) => add(h, 0.6));
  return out;
}
