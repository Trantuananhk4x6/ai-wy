import type { Metadata } from 'next';
import { Fragment, type ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { catalogService } from '@/modules/catalog';
import { goalLabel } from '@/modules/catalog/domain/goals';
import { Badge, Price } from '@/shared/ui/primitives';
import { SetAlternates } from '@/shared/ui/Alternates';
import { formatVnd } from '@/shared/lib/format';
import { alternates, jsonLd, localizedPath, siteUrl } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';
import { ArrowLeft, ArrowRight, Clock, Sparkles, User } from 'lucide-react';

type P = { params: Promise<{ locale: Locale; slug: string }> };

const altHrefs = (alts: { locale: string; slug: string }[]) =>
  Object.fromEntries(alts.map((a) => [a.locale, { pathname: '/blog/[slug]' as const, params: { slug: a.slug } }]));

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await params;
  const d = await catalogService.postPage(locale, decodeURIComponent(slug));
  if (!d) return {};
  return {
    title: d.metaTitle || d.title,
    description: d.metaDesc || d.excerpt,
    alternates: alternates(locale, altHrefs(d.alternates)),
    openGraph: {
      title: d.title,
      description: d.excerpt,
      type: 'article',
      ...(d.publishedAt ? { publishedTime: d.publishedAt.toISOString() } : {}),
    },
  };
}

function renderInline(text: string): ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length >= 2) {
      return (
        <code key={i} className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[0.85em] text-cyan">
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length >= 4) {
      return (
        <strong key={i} className="font-semibold text-ink">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
}

function renderMarkdown(content: string): ReactNode[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        <div key={blocks.length} className="my-5 overflow-hidden rounded-xl border border-white/10 bg-[#050a1e]">
          {lang && (
            <div className="border-b border-white/10 px-4 py-1.5 font-mono text-[11px] uppercase tracking-wider text-mute">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-4 font-mono text-xs sm:text-sm leading-relaxed text-ink">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>,
      );
      continue;
    }

    if (trimmed.startsWith('## ')) {
      blocks.push(
        <h2 key={blocks.length} className="mt-9 mb-3 text-2xl font-bold tracking-tight text-ink">
          {renderInline(trimmed.slice(3))}
        </h2>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h3 key={blocks.length} className="mt-6 mb-2 text-lg font-semibold text-cyan">
          {renderInline(trimmed.slice(4))}
        </h3>,
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <blockquote key={blocks.length} className="my-5 rounded-r-xl border-l-2 border-cyan/60 bg-white/[0.03] px-4 py-3 text-sm sm:text-base italic leading-relaxed text-[#cfd6f6]">
          {renderInline(quoteLines.join(' '))}
        </blockquote>,
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={blocks.length} className="my-4 list-disc space-y-2 pl-6 text-[#cfd6f6] leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={blocks.length} className="my-4 list-decimal space-y-2 pl-6 text-[#cfd6f6] leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('## ') &&
      !lines[i].trim().startsWith('### ') &&
      !lines[i].trim().startsWith('> ') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(
      <p key={blocks.length} className="my-4 text-[15px] sm:text-base leading-relaxed text-[#cfd6f6]">
        {renderInline(paraLines.join(' '))}
      </p>,
    );
  }

  return blocks;
}

export default async function BlogPostPage({ params }: P) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const d = await catalogService.postPage(locale, decodeURIComponent(slug));
  if (!d) notFound();

  const t = await getTranslations('blog');
  const tc = await getTranslations('common');
  const altUrls = Object.fromEntries(
    d.alternates.map((a) => [a.locale, localizedPath(a.locale as Locale, { pathname: '/blog/[slug]', params: { slug: a.slug } })]),
  );

  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: d.title,
    description: d.excerpt,
    inLanguage: locale,
    url: siteUrl() + altUrls[locale],
    ...(d.publishedAt ? { datePublished: d.publishedAt.toISOString() } : {}),
    author: { '@type': 'Person', name: d.authorName || 'Wyskil' },
    publisher: { '@type': 'Organization', name: 'Wyskil', url: siteUrl() },
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Wyskil', item: `${siteUrl()}/${locale}` },
      { '@type': 'ListItem', position: 2, name: t('title'), item: siteUrl() + localizedPath(locale, '/blog') },
      { '@type': 'ListItem', position: 3, name: d.title },
    ],
  };

  const publishedText = d.publishedAt
    ? new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', { dateStyle: 'medium' }).format(d.publishedAt)
    : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <SetAlternates map={altUrls} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(articleLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(crumbs)} />

      <Link href="/blog" className="inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink transition-colors">
        <ArrowLeft size={14} />{t('backList')}
      </Link>

      <article className="mt-6">
        <header className="border-b border-white/10 pb-6">
          <div className="flex flex-wrap items-center gap-2">
            {d.goal && <Badge tone="violet">{goalLabel(d.goal, locale)}</Badge>}
            {d.categoryName && <Badge tone="mute">{d.categoryName}</Badge>}
            <span className="inline-flex items-center gap-1 text-xs text-mute">
              <Clock size={12} />{t('readMin', { min: d.readingMin })}
            </span>
          </div>

          <h1 className="mt-4 text-3xl font-extrabold leading-tight sm:text-4xl">{d.title}</h1>
          <p className="mt-3 text-lg leading-relaxed text-mute">{d.excerpt}</p>

          <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-mute">
            {d.authorName && (
              <span className="inline-flex items-center gap-1.5 text-ink/90">
                <User size={13} className="text-cyan" />{d.authorName}
              </span>
            )}
            {publishedText && <span>{publishedText}</span>}
          </div>

          {d.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {d.tags.map((tag) => (
                <span key={tag} className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-xs text-mute">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </header>

        <div className="mt-6">{renderMarkdown(d.content)}</div>
      </article>

      {d.relatedSkill && (
        <section className="glass mt-10 border-cyan/30 bg-cyan/5 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="cyan"><Sparkles size={10} />{t('relatedSkill')}</Badge>
            {d.relatedSkill.accessMode === 'FREE' ? (
              <Badge tone="ok">{tc('free')}</Badge>
            ) : (
              <Badge tone="violet">{tc('pro')}</Badge>
            )}
            <Badge tone="mute">{tc(`level_${d.relatedSkill.level}` as 'level_BEGINNER')}</Badge>
          </div>
          <h2 className="mt-3 text-xl font-bold">{d.relatedSkill.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-mute">{d.relatedSkill.summary}</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 text-xs text-mute">
              <span>{d.relatedSkill.aiTools.join(' · ')}</span>
              {d.relatedSkill.accessMode !== 'FREE' && d.relatedSkill.price && (
                <Price
                  value={formatVnd(d.relatedSkill.price.price, locale)}
                  list={d.relatedSkill.price.listPrice > d.relatedSkill.price.price ? formatVnd(d.relatedSkill.price.listPrice, locale) : null}
                />
              )}
            </div>
            <Link
              href={{ pathname: '/skills/[slug]', params: { slug: d.relatedSkill.slug } }}
              className="btn btn-primary"
            >
              {t('viewSkill')}<ArrowRight size={15} />
            </Link>
          </div>
        </section>
      )}

      <div className="mt-10 border-t border-white/10 pt-6">
        <Link href="/blog" className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan hover:underline">
          <ArrowLeft size={14} />{t('backList')}
        </Link>
      </div>
    </div>
  );
}
