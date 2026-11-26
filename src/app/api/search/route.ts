import { NextResponse } from 'next/server';
import { listCourses, listSkills } from '@/lib/catalog';
import { stripDiacritics } from '@/lib/format';
import { localizedPath } from '@/lib/seo';
import type { Locale } from '@/i18n/routing';

// Tìm có dấu và không dấu ("nhap mon" → "Nhập môn"). Khi thư viện > 5.000 mục, chuyển sang Meilisearch/Typesense.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const locale = (url.searchParams.get('locale') === 'en' ? 'en' : 'vi') as Locale;
  const q = stripDiacritics(url.searchParams.get('q') || '').trim().slice(0, 80);
  const [skills, courses] = await Promise.all([listSkills(locale), listCourses(locale)]);
  const match = (s: string) => !q || q.split(/\s+/).every((w) => stripDiacritics(s).includes(w));
  const hits = [
    ...courses.filter((c) => match(`${c.title} ${c.subtitle}`)).map((c) => ({ type: 'course', title: c.title, summary: c.subtitle, url: localizedPath(locale, { pathname: '/courses/[slug]', params: { slug: c.slug } }) })),
    ...skills.filter((s) => match(`${s.title} ${s.summary}`)).map((s) => ({ type: 'skill', title: s.title, summary: s.summary, url: localizedPath(locale, { pathname: '/skills/[slug]', params: { slug: s.slug } }) })),
  ].slice(0, 20);
  return NextResponse.json(hits, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
