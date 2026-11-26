import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getCourseBySlug } from '@/lib/catalog';
import { getCurrentUser } from '@/lib/auth';
import { canAccess } from '@/lib/access';
import { alternates, jsonLd, localizedPath, siteUrl } from '@/lib/seo';
import { BuyBox } from '@/components/BuyBox';
import { SetAlternates } from '@/components/Alternates';
import { Badge } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { CheckCircle2, Lock, PlayCircle } from 'lucide-react';

type P = { params: Promise<{ locale: Locale; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await params;
  const d = await getCourseBySlug(locale, decodeURIComponent(slug));
  if (!d) return {};
  return {
    title: d.tr.title, description: d.tr.subtitle,
    alternates: alternates(locale, Object.fromEntries(d.alternates.map((a) => [a.locale, { pathname: '/courses/[slug]' as const, params: { slug: a.slug } }]))),
  };
}

export default async function CoursePage({ params }: P) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const d = await getCourseBySlug(locale, decodeURIComponent(slug));
  if (!d) notFound();
  const t = await getTranslations('course');
  const tc = await getTranslations('common');
  const user = await getCurrentUser();
  const access = await canAccess(user?.id, { type: 'COURSE', id: d.course.id, isProLibrary: d.course.isProLibrary });
  const owned = access !== 'NONE';
  const first = d.lessons[0];
  const altUrls = Object.fromEntries(d.alternates.map((a) => [a.locale, localizedPath(a.locale as Locale, { pathname: '/courses/[slug]', params: { slug: a.slug } })]));
  const courseLd = {
    '@context': 'https://schema.org', '@type': 'Course', name: d.tr.title, description: d.tr.description, inLanguage: locale,
    provider: { '@type': 'Organization', name: 'Wyskil', sameAs: siteUrl() },
    offers: d.price ? { '@type': 'Offer', category: 'Paid', priceCurrency: 'VND', price: d.price.price } : undefined,
    hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', courseWorkload: `PT${d.course.durationMin}M` },
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <SetAlternates map={altUrls} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(courseLd)} />
      <nav className="text-sm text-mute"><Link href="/courses" className="hover:text-ink">{t('list')}</Link> / <span className="text-ink">{d.tr.title}</span></nav>
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-8">
          <header>
            <div className="flex gap-2"><Badge tone="cyan">{tc('lessons', { n: d.lessons.length })}</Badge><Badge tone="mute">{tc('minutes', { n: d.course.durationMin })}</Badge></div>
            <h1 className="mt-4 text-3xl font-extrabold sm:text-4xl">{d.tr.title}</h1>
            <p className="mt-3 text-lg text-mute">{d.tr.subtitle}</p>
            <p className="mt-4 leading-relaxed">{d.tr.description}</p>
            {first && (
              <Link href={{ pathname: '/learn/[course]/[lesson]', params: { course: d.tr.slug, lesson: first.t.slug } }} className="btn btn-primary mt-6">
                {owned ? t('continue') : t('start')}
              </Link>
            )}
          </header>

          <section className="glass p-6">
            <h2 className="text-xl font-bold">{t('outcomes')}</h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {d.tr.outcomes.map((o) => <li key={o} className="flex gap-2 text-sm"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-ok" />{o}</li>)}
            </ul>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-bold">{t('curriculum')}</h2>
            <ol className="glass divide-y divide-white/5">
              {d.lessons.map(({ l, t: lt }, i) => {
                const open = owned || l.isFreePreview;
                return (
                  <li key={l.id}>
                    <Link href={{ pathname: '/learn/[course]/[lesson]', params: { course: d.tr.slug, lesson: lt.slug } }} className="flex items-center gap-3 px-5 py-4 hover:bg-white/[0.03]">
                      <span className="w-6 text-sm text-mute">{i + 1}</span>
                      {open ? <PlayCircle size={18} className="text-cyan" /> : <Lock size={16} className="text-mute" />}
                      <span className="flex-1">{lt.title}</span>
                      {l.isFreePreview && !owned && <Badge tone="ok">{t('freePreview')}</Badge>}
                      <span className="text-xs text-mute">{tc('minutes', { n: Math.round(l.durationSec / 60) })}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>

          {d.skills.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-bold">{t('skills')}</h2>
              <div className="flex flex-wrap gap-2">
                {d.skills.map((s) => <Link key={s.id} href={{ pathname: '/skills/[slug]', params: { slug: s.slug } }} className="glass glass-hover px-4 py-2 text-sm">{s.title}</Link>)}
              </div>
            </section>
          )}
        </div>
        <aside className="lg:sticky lg:top-24 h-fit">
          <BuyBox productId={d.price?.productId} price={d.price?.price} listPrice={d.price?.listPrice} owned={owned} combos={d.combos} inPro={d.course.isProLibrary} />
        </aside>
      </div>
    </div>
  );
}
