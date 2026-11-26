import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSkillBySlug } from '@/lib/catalog';
import { getCurrentUser } from '@/lib/auth';
import { canAccess } from '@/lib/access';
import { alternates, jsonLd, localizedPath, siteUrl } from '@/lib/seo';
import { PromptBlock } from '@/components/PromptBlock';
import { BuyBox } from '@/components/BuyBox';
import { SetAlternates } from '@/components/Alternates';
import { Badge } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { AlertTriangle, Clock } from 'lucide-react';

type P = { params: Promise<{ locale: Locale; slug: string }> };

function altMap(alts: { locale: string; slug: string }[]) {
  return Object.fromEntries(alts.map((a) => [a.locale, { pathname: '/skills/[slug]' as const, params: { slug: a.slug } }]));
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await params;
  const data = await getSkillBySlug(locale, decodeURIComponent(slug));
  if (!data) return {};
  return {
    title: data.tr.metaTitle || data.tr.title,
    description: data.tr.metaDesc || data.tr.summary,
    alternates: alternates(locale, altMap(data.alternates)),
    openGraph: { title: data.tr.title, description: data.tr.summary, type: 'article' },
  };
}

export default async function SkillPage({ params }: P) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const data = await getSkillBySlug(locale, decodeURIComponent(slug));
  if (!data) notFound();
  const { skill, tr, price, combos } = data;
  const t = await getTranslations('skill');
  const tc = await getTranslations('common');
  const user = await getCurrentUser();

  const isFree = skill.accessMode === 'FREE';
  const access = await canAccess(user?.id, { type: 'SKILL', id: skill.id, isFree, isProLibrary: skill.isProLibrary });
  const hasAccess = access !== 'NONE';
  // Nội dung bị khóa KHÔNG được gửi xuống trình duyệt (NFR-07)
  let body = '';
  let mode: 'full' | 'preview' | 'locked' = 'locked';
  if (hasAccess) { body = tr.promptBody; mode = 'full'; }
  else if (skill.accessMode === 'PREVIEW') { const lines = tr.promptBody.split('\n'); body = lines.slice(0, Math.max(2, Math.ceil(lines.length * 0.3))).join('\n'); mode = 'preview'; }
  else { body = tr.promptBody.split('\n')[0].slice(0, 80) + '…'; mode = 'locked'; }

  const altUrls = Object.fromEntries(data.alternates.map((a) => [a.locale, localizedPath(a.locale as Locale, { pathname: '/skills/[slug]', params: { slug: a.slug } })]));
  const productLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: tr.title, description: tr.summary, brand: { '@type': 'Brand', name: 'Wyskil' },
    url: siteUrl() + altUrls[locale],
    offers: { '@type': 'Offer', priceCurrency: 'VND', price: isFree ? 0 : price?.price ?? 0, availability: 'https://schema.org/InStock' },
  };
  const crumbs = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Wyskil', item: `${siteUrl()}/${locale}` },
      { '@type': 'ListItem', position: 2, name: t('list'), item: siteUrl() + localizedPath(locale, '/skills') },
      { '@type': 'ListItem', position: 3, name: tr.title },
    ],
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <SetAlternates map={altUrls} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(productLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(crumbs)} />
      <nav className="text-sm text-mute"><Link href="/skills" className="hover:text-ink">{t('list')}</Link> / <span className="text-ink">{tr.title}</span></nav>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_320px]">
        <article className="min-w-0 space-y-8">
          <header>
            <div className="flex flex-wrap items-center gap-2">
              {isFree ? <Badge tone="ok">{tc('free')}</Badge> : <Badge tone="violet">{tc('pro')}</Badge>}
              <Badge tone="mute">{tc(`level_${skill.level}` as 'level_BEGINNER')}</Badge>
              <span className="inline-flex items-center gap-1 text-xs text-mute"><Clock size={12} />{tc('minutes', { n: skill.estMinutes })}</span>
            </div>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight sm:text-4xl">{tr.title}</h1>
            <p className="mt-3 text-lg text-mute">{tr.summary}</p>
            <p className="mt-3 text-sm text-mute">{t('tools')}: <span className="text-ink">{skill.aiTools.join(', ')}</span></p>
          </header>

          <div className="grid gap-4 sm:grid-cols-3">
            {[[t('problem'), tr.problem], [t('audience'), tr.audience], [t('prereq'), tr.prerequisites]].map(([k, v]) => (
              <div key={k} className="glass p-4"><p className="text-xs uppercase tracking-wider text-cyan">{k}</p><p className="mt-2 text-sm">{v}</p></div>
            ))}
          </div>

          <section>
            <h2 className="mb-3 text-xl font-bold">{t('prompt')}</h2>
            <PromptBlock skillId={skill.id} body={body} mode={mode} canCopy={!!user} loginHref={localizedPath(locale, '/login')}
              labels={{ copy: t('copy'), copied: t('copied'), fillForm: t('fillForm'), locked: t('locked'), loginToCopy: t('loginToCopy') }} />
          </section>

          {hasAccess && skill.videoId && (
            <div className="glass overflow-hidden">
              <iframe className="aspect-video w-full" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(skill.videoId)}?rel=0&modestbranding=1`} title={tr.title} allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
            </div>
          )}

          <section>
            <h2 className="mb-3 text-xl font-bold">{t('example')}</h2>
            <div className="glass whitespace-pre-wrap p-5 text-sm leading-relaxed">{tr.exampleOutput}</div>
          </section>

          <section className="glass border-amber/30 bg-amber/5 p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-amber"><AlertTriangle size={18} />{t('notAI')}</h2>
            <p className="mt-2 text-sm leading-relaxed">{tr.whenNotToUseAI}</p>
          </section>
        </article>

        <aside className="lg:sticky lg:top-24 h-fit">
          <BuyBox productId={price?.productId} price={price?.price} listPrice={price?.listPrice} owned={hasAccess && !isFree} combos={combos} inPro={skill.isProLibrary && !isFree} />
        </aside>
      </div>
    </div>
  );
}
