import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { catalogService } from '@/modules/catalog';
import { getCurrentUser } from '@/modules/identity';
import { SkillCard } from '@/modules/catalog/ui/Cards';
import { Section } from '@/shared/ui/primitives';
import { alternates } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'skill' });
  return { title: t('list'), description: t('listDesc'), alternates: alternates(locale, { vi: '/skills', en: '/skills' }) };
}

export default async function SkillsPage({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<{ category?: string; mode?: string }> }) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('skill');
  const tc = await getTranslations('common');
  const user = await getCurrentUser();
  const [skills, cats] = await Promise.all([catalogService.listSkills(locale, { category: sp.category, mode: sp.mode, userId: user?.id }), catalogService.categories(locale)]);
  const chip = (active: boolean) => `rounded-full px-3 py-1.5 text-sm border ${active ? 'border-cyan/50 bg-cyan/10 text-cyan' : 'border-white/10 text-mute hover:text-ink'}`;
  return (
    <Section title={<h1 className="text-3xl sm:text-4xl font-bold">{t('list')}</h1>} desc={t('listDesc')}>
      <div className="mb-6 flex flex-wrap gap-2">
        <Link href="/skills" className={chip(!sp.category && !sp.mode)}>{tc('all')}</Link>
        <Link href={{ pathname: '/skills', query: { mode: 'free' } }} className={chip(sp.mode === 'free')}>{tc('free')}</Link>
        <Link href={{ pathname: '/skills', query: { mode: 'paid' } }} className={chip(sp.mode === 'paid')}>{tc('paid')}</Link>
        <span className="mx-1 w-px bg-white/10" />
        {cats.map((c) => <Link key={c.id} href={{ pathname: '/skills', query: { category: c.key } }} className={chip(sp.category === c.key)}>{c.name}</Link>)}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {skills.map((s) => <SkillCard key={s.id} s={s} owned={s.owned} />)}
      </div>
    </Section>
  );
}
