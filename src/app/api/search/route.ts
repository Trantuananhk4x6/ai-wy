import { NextResponse } from 'next/server';
import { catalogService } from '@/modules/catalog';
import { localizedPath } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const locale = (url.searchParams.get('locale') === 'en' ? 'en' : 'vi') as Locale;
  const r = await catalogService.search(locale, url.searchParams.get('q') || '');
  const hits = [
    ...r.courses.map((c) => ({ type: 'course', title: c.title, summary: c.subtitle, url: localizedPath(locale, { pathname: '/courses/[slug]', params: { slug: c.slug } }) })),
    ...r.skills.map((s) => ({ type: 'skill', title: s.title, summary: s.summary, url: localizedPath(locale, { pathname: '/skills/[slug]', params: { slug: s.slug } }) })),
  ].slice(0, 20);
  return NextResponse.json(hits, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
