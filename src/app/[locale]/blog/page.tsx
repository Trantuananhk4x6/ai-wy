import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { catalogService } from '@/modules/catalog';
import { JOB_GOALS, goalLabel } from '@/modules/catalog/domain/goals';
import { Badge, Section } from '@/shared/ui/primitives';
import { alternates } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';
import { ArrowRight, BookOpen, Clock, Sparkles } from 'lucide-react';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'blog' });
  return {
    title: t('title'),
    description: t('desc'),
    alternates: alternates(locale, { vi: '/blog', en: '/blog' }),
  };
}

function formatDate(d: Date | null, locale: string) {
  if (!d) return null;
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', { dateStyle: 'medium' }).format(d);
}

export default async function BlogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ goal?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('blog');
  const posts = await catalogService.listPosts(locale, { goal: sp.goal });

  const featured = !sp.goal ? posts.find((p) => p.isFeatured) ?? null : null;
  const rest = featured ? posts.filter((p) => p.id !== featured.id) : posts;
  const chip = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm border transition-colors ${active ? 'border-cyan/50 bg-cyan/10 text-cyan' : 'border-white/10 text-mute hover:text-ink'}`;

  return (
    <Section title={<h1 className="text-3xl sm:text-4xl font-bold">{t('title')}</h1>} desc={t('desc')}>
      <div className="mb-8 flex flex-wrap gap-2">
        <Link href="/blog" className={chip(!sp.goal)}>{t('allGoals')}</Link>
        {JOB_GOALS.map((g) => (
          <Link key={g.key} href={{ pathname: '/blog', query: { goal: g.key } }} className={chip(sp.goal === g.key)}>
            {goalLabel(g.key, locale)}
          </Link>
        ))}
      </div>

      {posts.length === 0 ? (
        <div className="glass p-10 text-center text-mute">
          <BookOpen size={28} className="mx-auto mb-3 text-cyan/70" />
          <p>{t('empty')}</p>
        </div>
      ) : (
        <div className="space-y-8">
          {featured && (
            <Link
              href={{ pathname: '/blog/[slug]', params: { slug: featured.slug } }}
              className="glass glass-hover group grid gap-6 overflow-hidden p-6 sm:p-8 lg:grid-cols-[1.35fr_1fr]"
            >
              <div className="flex flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="cyan"><Sparkles size={10} />{t('featured')}</Badge>
                  {featured.goal && <Badge tone="violet">{goalLabel(featured.goal, locale)}</Badge>}
                  {featured.categoryName && <Badge tone="mute">{featured.categoryName}</Badge>}
                  <span className="ml-auto inline-flex items-center gap-1 text-xs text-mute">
                    <Clock size={12} />{t('readMin', { min: featured.readingMin })}
                  </span>
                </div>
                <h2 className="mt-4 text-2xl sm:text-3xl font-extrabold leading-tight group-hover:text-cyan transition-colors">
                  {featured.title}
                </h2>
                <p className="mt-3 text-base leading-relaxed text-mute">{featured.excerpt}</p>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
                  <div className="flex flex-wrap gap-1.5">
                    {featured.tags.slice(0, 4).map((tag) => (
                      <span key={tag} className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-xs text-mute">
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-cyan">
                    {formatDate(featured.publishedAt, locale) ?? ''}
                    <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
              <div className="dot-grid relative flex min-h-[180px] flex-col justify-between rounded-xl border border-white/10 bg-gradient-to-br from-navy-2/70 via-navy-1 to-base p-6">
                <span className="font-mono text-xs uppercase tracking-widest text-cyan/80">Wyskil Journal</span>
                <div>
                  <p className="font-mono text-xs text-mute">
                    {featured.goal ? goalLabel(featured.goal, locale) : 'Use AI wisely'}
                  </p>
                  <p className="mt-1 text-lg font-bold text-gradient line-clamp-2">{featured.title}</p>
                </div>
              </div>
            </Link>
          )}

          {rest.length > 0 && (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {rest.map((post) => (
                <Link
                  key={post.id}
                  href={{ pathname: '/blog/[slug]', params: { slug: post.slug } }}
                  className="glass glass-hover group flex flex-col p-5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {post.goal && <Badge tone="violet">{goalLabel(post.goal, locale)}</Badge>}
                    {post.categoryName && <Badge tone="mute">{post.categoryName}</Badge>}
                    <span className="ml-auto inline-flex items-center gap-1 text-xs text-mute">
                      <Clock size={12} />{t('readMin', { min: post.readingMin })}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold leading-snug line-clamp-2 group-hover:text-cyan transition-colors">
                    {post.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-mute line-clamp-3">{post.excerpt}</p>
                  <div className="mt-auto pt-5">
                    {post.tags.length > 0 && (
                      <div className="mb-3 flex flex-wrap gap-1.5">
                        {post.tags.slice(0, 3).map((tag) => (
                          <span key={tag} className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-mute">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center justify-between text-xs text-mute">
                      <span>{formatDate(post.publishedAt, locale)}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-cyan">
                        <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
