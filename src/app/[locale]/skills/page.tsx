import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { catalogService } from '@/modules/catalog';
import { JOB_GOALS } from '@/modules/catalog/domain/goals';
import { getCurrentUser } from '@/modules/identity';
import { SkillCard } from '@/modules/catalog/ui/Cards';
import { Section } from '@/shared/ui/primitives';
import { alternates } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'skill' });
  return { title: t('list'), description: t('listDesc'), alternates: alternates(locale, { vi: '/skills', en: '/skills' }) };
}

type SkillFilter = { category?: string; goal?: string; mode?: string; userId?: string | null };

export default async function SkillsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ category?: string; goal?: string; mode?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('skill');
  const tc = await getTranslations('common');
  const user = await getCurrentUser();

  const listSkillsFn = catalogService.listSkills as (l: string, f?: SkillFilter) => ReturnType<typeof catalogService.listSkills>;
  const [skills, cats] = await Promise.all([
    listSkillsFn(locale, { category: sp.category, goal: sp.goal, mode: sp.mode, userId: user?.id }),
    catalogService.categories(locale),
  ]);

  function buildHref(overrides: { mode?: string | null; goal?: string | null; category?: string | null }) {
    const next: Record<string, string> = {};
    const mode = overrides.mode === null ? undefined : (overrides.mode ?? sp.mode);
    const goal = overrides.goal === null ? undefined : (overrides.goal ?? sp.goal);
    const category = overrides.category === null ? undefined : (overrides.category ?? sp.category);
    if (mode) next.mode = mode;
    if (goal) next.goal = goal;
    if (category) next.category = category;
    if (Object.keys(next).length === 0) return '/skills' as const;
    return { pathname: '/skills' as const, query: next };
  }

  const hasFilter = Boolean(sp.mode || sp.goal || sp.category);

  return (
    <Section
      title={<h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">{t('list')}</h1>}
      desc={t('listDesc')}
      action={
        hasFilter ? (
          <Link href="/skills" className="pill hover:text-cyan">
            <RotateCcw size={13} />
            {t('resetFilter')}
          </Link>
        ) : undefined
      }
    >
      <div className="glass mb-8 space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex min-w-[125px] items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-mute">
            <SlidersHorizontal size={12} className="text-cyan" />
            {t('filterMode')}
          </span>
          <div className="flex flex-wrap gap-1.5">
            <Link href={buildHref({ mode: null })} className={!sp.mode ? 'pill pill-active' : 'pill'}>
              {tc('all')}
            </Link>
            <Link
              href={buildHref({ mode: sp.mode === 'free' ? null : 'free' })}
              className={sp.mode === 'free' ? 'pill pill-active' : 'pill'}
            >
              {tc('free')}
            </Link>
            <Link
              href={buildHref({ mode: sp.mode === 'paid' ? null : 'paid' })}
              className={sp.mode === 'paid' ? 'pill pill-active' : 'pill'}
            >
              {tc('paid')}
            </Link>
          </div>
        </div>

        <div className="h-px bg-white/[0.06]" />

        <div className="flex flex-wrap items-start gap-2">
          <span className="inline-flex min-w-[125px] pt-1.5 text-xs font-semibold uppercase tracking-wider text-mute">
            {t('filterGoal')}
          </span>
          <div className="flex flex-1 flex-wrap gap-1.5">
            <Link href={buildHref({ goal: null })} className={!sp.goal ? 'pill pill-active' : 'pill'}>
              {tc('all')}
            </Link>
            {JOB_GOALS.map((g) => (
              <Link
                key={g.key}
                href={buildHref({ goal: sp.goal === g.key ? null : g.key })}
                className={sp.goal === g.key ? 'pill pill-active' : 'pill'}
              >
                {locale === 'en' ? g.en : g.vi}
              </Link>
            ))}
          </div>
        </div>

        <div className="h-px bg-white/[0.06]" />

        <div className="flex flex-wrap items-start gap-2">
          <span className="inline-flex min-w-[125px] pt-1.5 text-xs font-semibold uppercase tracking-wider text-mute">
            {t('filterProfession')}
          </span>
          <div className="flex flex-1 flex-wrap gap-1.5">
            <Link href={buildHref({ category: null })} className={!sp.category ? 'pill pill-active' : 'pill'}>
              {tc('all')}
            </Link>
            {cats.map((c) => (
              <Link
                key={c.id}
                href={buildHref({ category: sp.category === c.key ? null : c.key })}
                className={sp.category === c.key ? 'pill pill-active' : 'pill'}
              >
                {c.name}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {skills.length === 0 ? (
        <div className="glass flex flex-col items-center justify-center px-6 py-14 text-center">
          <p className="text-base text-mute">{t('emptyFilter')}</p>
          <Link href="/skills" className="btn btn-primary mt-5">
            <RotateCcw size={15} />
            {t('resetFilter')}
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {skills.map((s) => (
            <SkillCard key={s.id} s={s} owned={s.owned} />
          ))}
        </div>
      )}
    </Section>
  );
}
