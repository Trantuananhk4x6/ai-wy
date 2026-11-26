import { getTranslations, getLocale } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { formatVnd } from '@/shared/lib/format';
import { Badge, Price } from '@/shared/ui/primitives';
import { Clock, PlayCircle, Sparkles } from 'lucide-react';

type SkillCardData = { slug: string; title: string; summary: string; level: string; estMinutes: number; accessMode: string; aiTools: string[]; price: { price: number; listPrice: number } | null };

export async function SkillCard({ s, owned }: { s: SkillCardData; owned?: boolean }) {
  const t = await getTranslations('common');
  const locale = await getLocale();
  return (
    <Link href={{ pathname: '/skills/[slug]', params: { slug: s.slug } }} className="glass glass-hover flex flex-col p-5">
      <div className="flex flex-wrap items-center gap-2">
        {owned ? <Badge tone="ok">{t('owned')}</Badge> : s.accessMode === 'FREE' ? <Badge tone="ok">{t('free')}</Badge> : <Badge tone="violet">{t('pro')}</Badge>}
        <Badge tone="mute">{t(`level_${s.level}` as 'level_BEGINNER')}</Badge>
        <span className="ml-auto inline-flex items-center gap-1 text-xs text-mute"><Clock size={12} />{t('minutes', { n: s.estMinutes })}</span>
      </div>
      <h3 className="mt-4 text-lg font-semibold leading-snug line-clamp-2">{s.title}</h3>
      <p className="mt-2 text-sm text-mute line-clamp-2">{s.summary}</p>
      <div className="mt-auto flex items-center justify-between pt-5">
        <span className="text-xs text-mute">{s.aiTools.slice(0, 3).join(' · ')}</span>
        {s.accessMode === 'FREE' ? <span className="font-bold text-ok">{t('free')}</span> : s.price && <Price value={formatVnd(s.price.price, locale)} list={s.price.listPrice > s.price.price ? formatVnd(s.price.listPrice, locale) : null} />}
      </div>
    </Link>
  );
}

type CourseCardData = { slug: string; title: string; subtitle: string; level: string; durationMin: number; lessons: number; price: { price: number; listPrice: number } | null };

export async function CourseCard({ c }: { c: CourseCardData }) {
  const t = await getTranslations('common');
  const locale = await getLocale();
  return (
    <Link href={{ pathname: '/courses/[slug]', params: { slug: c.slug } }} className="glass glass-hover flex flex-col overflow-hidden">
      <div className="relative aspect-[16/8] dot-grid bg-gradient-to-br from-navy-2/60 to-navy-1">
        <div className="absolute inset-0 grid place-items-center"><PlayCircle className="text-cyan/80" size={40} strokeWidth={1.2} /></div>
        <div className="absolute left-4 top-4"><Badge tone="cyan"><Sparkles size={10} />{t('lessons', { n: c.lessons })}</Badge></div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold leading-snug">{c.title}</h3>
        <p className="mt-2 text-sm text-mute line-clamp-2">{c.subtitle}</p>
        <div className="mt-auto flex items-center justify-between pt-5 text-sm">
          <span className="text-mute">{t(`level_${c.level}` as 'level_BEGINNER')} · {t('minutes', { n: c.durationMin })}</span>
          {c.price && <Price value={formatVnd(c.price.price, locale)} />}
        </div>
      </div>
    </Link>
  );
}
