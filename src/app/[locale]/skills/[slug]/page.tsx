import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { catalogService } from '@/modules/catalog';
import { getCurrentUser } from '@/modules/identity';
import { PromptBlock } from '@/modules/catalog/ui/PromptBlock';
import { BuyBox } from '@/modules/commerce/ui/BuyBox';
import { alternates, faqJsonLd, jsonLd, localizedPath, siteUrl } from '@/shared/lib/seo';
import { SetAlternates } from '@/shared/ui/Alternates';
import { Badge } from '@/shared/ui/primitives';
import { Link } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';
import { AlertTriangle, Clock, Download } from 'lucide-react';

type P = { params: Promise<{ locale: Locale; slug: string }> };

const altHrefs = (alts: { locale: string; slug: string }[]) =>
  Object.fromEntries(alts.map((a) => [a.locale, { pathname: '/skills/[slug]' as const, params: { slug: a.slug } }]));

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await params;
  const d = await catalogService.skillPage(locale, decodeURIComponent(slug));
  if (!d) return {};
  return {
    title: d.tr.metaTitle || d.tr.title,
    description: d.tr.metaDesc || d.tr.summary,
    alternates: alternates(locale, altHrefs(d.alternates)),
    openGraph: { title: d.tr.title, description: d.tr.summary, type: 'article' },
  };
}

export default async function SkillPage({ params }: P) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  const d = await catalogService.skillPage(locale, decodeURIComponent(slug), user?.id);
  if (!d) notFound();
  const t = await getTranslations('skill');
  const tc = await getTranslations('common');
  const { skill, tr, price, combos } = d;

  const altUrls = Object.fromEntries(d.alternates.map((a) => [a.locale, localizedPath(a.locale as Locale, { pathname: '/skills/[slug]', params: { slug: a.slug } })]));
  const productLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: tr.title, description: tr.summary, brand: { '@type': 'Brand', name: 'Wyskil' },
    url: siteUrl() + altUrls[locale],
    offers: { '@type': 'Offer', priceCurrency: 'VND', price: d.isFree ? 0 : price?.price ?? 0, availability: 'https://schema.org/InStock' },
  };
  /*
   * AEO: cặp hỏi–đáp để ChatGPT / Perplexity / Google AI Overviews trích dẫn được.
   * Dùng đúng nội dung đã hiển thị trên trang, KHÔNG sinh thêm câu trả lời: schema
   * nói khác nội dung người đọc thấy là lý do bị phạt xếp hạng.
   * Câu lệnh và file trả phí cố ý nằm ngoài – chỉ phần mô tả công khai vào đây.
   */
  const faqLd = faqJsonLd([
    { q: t('faq_problem'), a: tr.problem },
    { q: t('faq_audience'), a: tr.audience },
    { q: t('faq_prereq'), a: tr.prerequisites },
    { q: t('faq_notAI'), a: tr.whenNotToUseAI },
  ]);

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
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(faqLd)} />}
      <nav className="text-sm text-mute"><Link href="/skills" className="hover:text-ink">{t('list')}</Link> / <span className="text-ink">{tr.title}</span></nav>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_320px]">
        <article className="min-w-0 space-y-8">
          <header>
            <div className="flex flex-wrap items-center gap-2">
              {d.isFree ? <Badge tone="ok">{tc('free')}</Badge> : <Badge tone="violet">{tc('pro')}</Badge>}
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
            <PromptBlock skillId={skill.id} body={d.prompt.body} mode={d.prompt.mode} canCopy={!!user} loginHref={localizedPath(locale, '/login')}
              downloadTitle={tr.title}
              labels={{ copy: t('copy'), copied: t('copied'), fillForm: t('fillForm'), locked: t('locked'), loginToCopy: t('loginToCopy'), downloadMd: t('downloadMd') }} />
          </section>

          {d.hasAccess && d.driveUrl && (
            <section className="glass border-ok/30 bg-ok/5 p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider text-ok">{t('driveTitle')}</p>
                  <p className="mt-1 truncate font-semibold">{d.driveFileName || tr.title}</p>
                  <p className="mt-1 text-xs text-mute">{t('driveNote')}</p>
                </div>
                <a href={d.driveUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary shrink-0">
                  <Download size={16} />{t('driveDownload')}
                </a>
              </div>
            </section>
          )}

          {d.videoId && (
            <div className="glass overflow-hidden">
              <iframe className="aspect-video w-full" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(d.videoId)}?rel=0&modestbranding=1`} title={tr.title} allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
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
          <BuyBox productId={price?.productId} price={price?.price} listPrice={price?.listPrice} owned={d.owned} combos={combos} inPro={skill.isProLibrary && !d.isFree} />
        </aside>
      </div>
    </div>
  );
}
