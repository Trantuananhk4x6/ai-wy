import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { catalogService } from '@/modules/catalog';
import { JOB_GOALS, goalLabel } from '@/modules/catalog/domain/goals';
import { formatVnd } from '@/shared/lib/format';
import { SkillCard, CourseCard } from '@/modules/catalog/ui/Cards';
import { Section, Badge } from '@/shared/ui/primitives';
import {
  CountUp,
  HeroStudioInteractive,
  OpenAssistantButton,
  Reveal,
  Spotlight,
} from '@/shared/ui/Motion';
import { jsonLd } from '@/shared/lib/seo';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Briefcase,
  Clock,
  Film,
  GraduationCap,
  Palette,
  PenTool,
  Presentation,
  QrCode,
  ShieldQuestion,
  Sparkles,
  Terminal,
  Wand2,
} from 'lucide-react';

type PostSummary = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  goal: string;
  coverUrl: string | null;
  tags: string[];
  readingMin: number;
  isFeatured: boolean;
  publishedAt: Date | string | null;
  categoryName: string | null;
};

const GOAL_ICON_MAP = {
  'slide-ppt': Presentation,
  'video-motion': Film,
  'design-ui': Palette,
  'content-seo': PenTool,
  'data-report': BarChart3,
  'automation-code': Terminal,
  'sales-ops': Briefcase,
  'learning-research': GraduationCap,
} as const;

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  const tc = await getTranslations('common');
  const tb = await getTranslations('blog');

  const svc = catalogService as typeof catalogService & {
    listPosts?: (l: string, f?: { goal?: string }) => Promise<PostSummary[]>;
  };

  const [skills, courses, bundles, cats, posts] = await Promise.all([
    catalogService.listSkills(locale),
    catalogService.listCourses(locale),
    catalogService.listBundles(locale),
    catalogService.categories(locale),
    svc.listPosts ? svc.listPosts(locale) : Promise.resolve([] as PostSummary[]),
  ]);

  const [line1, line2] = t('title').split('\n');
  const faq = [1, 2, 3, 4].map((i) => ({ q: t(`q${i}` as 'q1'), a: t(`a${i}` as 'a1') }));

  return (
    <>
      {/* Hero — 12-column asymmetric split */}
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div
          className="absolute inset-0 dot-grid opacity-65 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]"
          aria-hidden
        />
        <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-12 sm:px-6 sm:pb-20 sm:pt-18">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-10">
            {/* Left 7 cols */}
            <div className="lg:col-span-7 rise-in">
              <Badge tone="cyan"><Sparkles size={11} />{t('eyebrow')}</Badge>
              <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-[3.5rem]">
                <span className="block">{line1}</span>
                <span className="block text-gradient">{line2}</span>
              </h1>
              <p className="mt-5 max-w-xl text-base sm:text-lg text-mute leading-relaxed">{t('subtitle')}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/courses" className="btn btn-primary">{t('ctaFree')} <ArrowRight size={16} /></Link>
                <Link href="/pricing" className="btn btn-ghost">{t('ctaPricing')}</Link>
                <OpenAssistantButton label={t('ctaAi')} variant="ghost" />
              </div>
              <dl className="mt-10 grid max-w-lg grid-cols-3 gap-3 sm:gap-4">
                {[
                  [skills.length, t('statSkills')],
                  [cats.length, t('statProfessions')],
                  [courses.length, t('statCourses')],
                ].map(([n, l]) => (
                  <div key={String(l)} className="glass glass-hover px-4 py-3.5">
                    <dt className="font-display text-2xl font-extrabold tabular-nums text-ink">
                      <CountUp value={Number(n)} />
                    </dt>
                    <dd className="mt-0.5 text-xs text-mute">{l}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Right 5 cols — Live Skill Studio Preview */}
            <div className="lg:col-span-5 rise-in rise-delay-2">
              <div className="glass-accent sheen-border relative overflow-hidden p-4 sm:p-5">
                <HeroStudioInteractive
                  title={t('heroCardTitle')}
                  sub={t('heroCardSub')}
                  tabs={{
                    video: t('heroTabVideo'),
                    ppt: t('heroTabPpt'),
                    ui: t('heroTabUi'),
                  }}
                  askAiLabel={t('studioAskAi')}
                />

                <Link
                  href="/tools/need-ai"
                  className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber/30 bg-amber/[0.08] px-3.5 py-2.5 text-xs transition-colors hover:border-amber/55 hover:bg-amber/[0.12]"
                >
                  <span className="flex items-center gap-2 font-medium text-amber">
                    <ShieldQuestion size={15} className="shrink-0" />
                    {t('antiFomoTitle')}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-ink/90">
                    {t('antiFomoCta')} <ArrowUpRight size={13} />
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Job Goals Bento Grid */}
      <Section title={t('goalsTitle')} desc={t('goalsDesc')} action={<Link href="/skills" className="text-sm text-cyan hover:underline">{tc('viewAll')} →</Link>}>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {JOB_GOALS.map((g, idx) => {
            const Icon = GOAL_ICON_MAP[g.key as keyof typeof GOAL_ICON_MAP] ?? Sparkles;
            return (
              <Reveal key={g.key} delayMs={Math.min(idx, 4) * 25} className="h-full">
                <Spotlight className="h-full rounded-[16px]">
                  <Link
                    href={{ pathname: '/skills', query: { goal: g.key } }}
                    className="group glass glass-hover flex h-full flex-col p-4 sm:p-5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="grid h-10 w-10 place-items-center rounded-xl border border-cyan/25 bg-cyan/10 text-cyan transition-all duration-300 group-hover:scale-105 group-hover:border-cyan/50 group-hover:bg-cyan/15">
                        <Icon size={18} strokeWidth={1.75} />
                      </div>
                      <ArrowUpRight size={16} className="text-mute/60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold leading-snug text-ink group-hover:text-cyan transition-colors">
                      {locale === 'en' ? g.en : g.vi}
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-[13px] text-mute leading-relaxed line-clamp-2">
                      {locale === 'en' ? g.descEn : g.descVi}
                    </p>
                  </Link>
                </Spotlight>
              </Reveal>
            );
          })}
        </div>
      </Section>

      {/* Professions Strip */}
      <Section title={t('professions')} className="!py-4">
        <Reveal>
          <div className="flex flex-wrap gap-2">
            {cats.map((c) => (
              <Link
                key={c.id}
                href={{ pathname: '/skills', query: { category: c.key } }}
                className="pill"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </Reveal>
      </Section>

      {/* Featured Skills */}
      <Section title={t('featuredSkills')} action={<Link href="/skills" className="text-sm text-cyan hover:underline">{tc('viewAll')} →</Link>}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {skills.slice(0, 6).map((s, idx) => (
            <Reveal key={s.id} delayMs={Math.min(idx, 3) * 30} className="h-full">
              <SkillCard s={s} />
            </Reveal>
          ))}
        </div>
      </Section>

      {/* How It Works */}
      <Section title={t('how')}>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            [Wand2, t('how1t'), t('how1d')],
            [QrCode, t('how2t'), t('how2d')],
            [Sparkles, t('how3t'), t('how3d')],
          ].map(([Icon, title, desc], i) => {
            const I = Icon as typeof Wand2;
            return (
              <Reveal key={i} delayMs={i * 40} className="h-full">
                <Spotlight className="h-full rounded-[16px]">
                  <div className="glass glass-hover relative h-full overflow-hidden p-6">
                    <div className="flex items-center justify-between">
                      <div className="grid h-10 w-10 place-items-center rounded-xl border border-cyan/30 bg-cyan/10 text-cyan">
                        <I size={18} />
                      </div>
                      <span className="font-mono text-xs font-semibold text-mute/70">0{i + 1}</span>
                    </div>
                    <h3 className="mt-5 font-display text-lg font-bold">{String(title)}</h3>
                    <p className="mt-2 text-sm text-mute leading-relaxed">{String(desc)}</p>
                  </div>
                </Spotlight>
              </Reveal>
            );
          })}
        </div>
      </Section>

      {/* Featured Courses */}
      <Section title={t('featuredCourses')} action={<Link href="/courses" className="text-sm text-cyan hover:underline">{tc('viewAll')} →</Link>}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.slice(0, 3).map((c, idx) => (
            <Reveal key={c.id} delayMs={idx * 35} className="h-full">
              <CourseCard c={c} />
            </Reveal>
          ))}
        </div>
      </Section>

      {/* Latest Blog Articles */}
      {posts.length > 0 && (
        <Section title={t('latestBlog')} action={<Link href="/blog" className="text-sm text-cyan hover:underline">{tc('viewAll')} →</Link>}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {posts.slice(0, 3).map((p, idx) => (
              <Reveal key={p.id} delayMs={idx * 65}>
                <Spotlight className="h-full rounded-[16px]">
                  <Link
                    href={{ pathname: '/blog/[slug]', params: { slug: p.slug } }}
                    className="group glass glass-hover flex h-full flex-col p-5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {p.goal && <Badge tone="cyan">{goalLabel(p.goal, locale)}</Badge>}
                      {p.isFeatured && <Badge tone="amber">{tb('featured')}</Badge>}
                      <span className="ml-auto inline-flex items-center gap-1 text-xs text-mute tabular-nums">
                        <Clock size={12} />
                        {tb('readMin', { min: p.readingMin })}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold leading-snug line-clamp-2 transition-colors group-hover:text-cyan">
                      {p.title}
                    </h3>
                    <p className="mt-2 text-sm text-mute leading-relaxed line-clamp-2">{p.excerpt}</p>
                    <div className="mt-auto pt-5">
                      <div className="flex items-center justify-between border-t border-white/[0.07] pt-3.5 text-xs text-mute">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <BookOpen size={12} className="text-cyan/80" />
                          {p.categoryName ?? p.tags.slice(0, 2).join(' · ')}
                        </span>
                        <ArrowUpRight size={14} className="shrink-0 text-mute/70 transition-colors group-hover:text-cyan" />
                      </div>
                    </div>
                  </Link>
                </Spotlight>
              </Reveal>
            ))}
          </div>
        </Section>
      )}

      {/* Bundles */}
      {bundles.length > 0 && (
        <Section title={t('bundles')}>
          <div className="grid gap-4 md:grid-cols-2">
            {bundles.map((b, idx) => (
              <Reveal key={b.id} delayMs={idx * 75}>
                <Spotlight className="h-full rounded-[16px]">
                  <Link href={{ pathname: '/bundles/[slug]', params: { slug: b.slug } }} className="group glass-accent sheen-border glass-hover flex h-full flex-col p-6">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">{b.savings > 0 && <Badge tone="amber">{tc('save', { pct: b.savings })}</Badge>}</div>
                      <ArrowUpRight size={16} className="text-mute transition-colors group-hover:text-cyan" />
                    </div>
                    <h3 className="mt-3 font-display text-xl font-bold transition-colors group-hover:text-cyan">{b.name}</h3>
                    <p className="mt-2 text-sm text-mute leading-relaxed">{b.description}</p>
                    <ul className="mt-4 space-y-1.5 text-sm text-mute">{b.parts.map((p) => <li key={p.id}>• {p.title}</li>)}</ul>
                    <div className="mt-auto pt-5 flex items-baseline gap-3 tabular-nums">
                      <span className="font-display text-2xl font-extrabold">{formatVnd(b.price, locale)}</span>
                      {b.savings > 0 && <span className="text-sm text-mute line-through">{formatVnd(b.sumPrice, locale)}</span>}
                    </div>
                  </Link>
                </Spotlight>
              </Reveal>
            ))}
          </div>
        </Section>
      )}

      {/* Anti-FOMO Spotlight */}
      <Section>
        <Reveal>
          <Spotlight className="rounded-[16px]">
            <div className="glass relative overflow-hidden p-8 sm:p-12">
              <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet/20 blur-3xl" aria-hidden />
              <div className="absolute -left-20 -bottom-24 h-56 w-56 rounded-full bg-amber/10 blur-3xl" aria-hidden />
              <div className="relative">
                <div className="grid h-12 w-12 place-items-center rounded-2xl border border-amber/35 bg-amber/10 text-amber">
                  <ShieldQuestion size={26} strokeWidth={1.7} />
                </div>
                <h2 className="mt-5 font-display text-2xl font-bold sm:text-3xl">{t('antiFomoTitle')}</h2>
                <p className="mt-3 max-w-2xl text-mute leading-relaxed">{t('antiFomoText')}</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link href="/tools/need-ai" className="btn btn-primary">{t('antiFomoCta')} <ArrowRight size={16} /></Link>
                  <OpenAssistantButton label={t('ctaAi')} variant="ghost" prompt={locale === 'en' ? 'Do I need AI for my work?' : 'Khi nào KHÔNG nên dùng AI?'} />
                </div>
              </div>
            </div>
          </Spotlight>
        </Reveal>
      </Section>

      {/* FAQ */}
      <Section title={t('faq')}>
        <div className="grid gap-3 md:grid-cols-2">
          {faq.map((f) => (
            <details key={f.q} className="glass p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="cursor-pointer font-display font-semibold">{f.q}</summary>
              <p className="mt-3 text-sm text-mute leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
          })}
        />
      </Section>
    </>
  );
}
