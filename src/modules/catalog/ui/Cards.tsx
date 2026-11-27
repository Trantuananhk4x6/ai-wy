import { getTranslations, getLocale } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { formatVnd } from '@/shared/lib/format';
import { goalLabel } from '@/modules/catalog/domain/goals';
import { Badge, Price } from '@/shared/ui/primitives';
import { Spotlight } from '@/shared/ui/Motion';
import { ArrowUpRight, Clock, PlayCircle, Sparkles } from 'lucide-react';

type SkillCardData = {
  slug: string;
  title: string;
  summary: string;
  level: string;
  estMinutes: number;
  accessMode: string;
  aiTools: string[];
  price: { price: number; listPrice: number } | null;
  goals?: string[];
  categoryName?: string | null;
};

export async function SkillCard({ s, owned }: { s: SkillCardData; owned?: boolean }) {
  const t = await getTranslations('common');
  const locale = await getLocale();
  const primaryGoal = s.goals && s.goals.length > 0 ? goalLabel(s.goals[0], locale) : null;

  return (
    <Spotlight className="h-full rounded-[16px]">
      <Link
        href={{ pathname: '/skills/[slug]', params: { slug: s.slug } }}
        className="group glass glass-hover relative flex h-full flex-col overflow-hidden p-5 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-cyan/60 before:to-transparent before:opacity-0 before:transition-opacity hover:before:opacity-100"
      >
      <div className="flex flex-wrap items-center gap-2">
        {owned ? <Badge tone="ok">{t('owned')}</Badge> : s.accessMode === 'FREE' ? <Badge tone="ok">{t('free')}</Badge> : <Badge tone="violet">{t('pro')}</Badge>}
        <Badge tone="mute">{t(`level_${s.level}` as 'level_BEGINNER')}</Badge>
        <span className="ml-auto inline-flex items-center gap-1 text-xs text-mute tabular-nums">
          <Clock size={12} />
          {t('minutes', { n: s.estMinutes })}
        </span>
      </div>

      {(s.categoryName || primaryGoal) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-mute/90">
          {s.categoryName && <span className="text-cyan/85">{s.categoryName}</span>}
          {s.categoryName && primaryGoal && <span className="text-white/25">·</span>}
          {primaryGoal && <span className="truncate">{primaryGoal}</span>}
        </div>
      )}

      <h3 className="mt-2.5 font-display text-lg font-bold leading-snug line-clamp-2 transition-colors group-hover:text-cyan">
        {s.title}
      </h3>
      <p className="mt-2 text-sm text-mute leading-relaxed line-clamp-2">{s.summary}</p>

      <div className="mt-auto pt-5">
        <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] pt-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {s.aiTools.slice(0, 3).map((tool) => (
              <span
                key={tool}
                className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10.5px] text-mute"
              >
                {tool}
              </span>
            ))}
          </div>
          <div className="shrink-0">
            {s.accessMode === 'FREE' ? (
              <span className="text-sm font-bold text-ok">{t('free')}</span>
            ) : (
              s.price && (
                <Price
                  value={formatVnd(s.price.price, locale)}
                  list={s.price.listPrice > s.price.price ? formatVnd(s.price.listPrice, locale) : null}
                />
              )
            )}
          </div>
        </div>
      </div>
      </Link>
    </Spotlight>
  );
}

type CourseCardData = {
  slug: string;
  title: string;
  subtitle: string;
  level: string;
  durationMin: number;
  lessons: number;
  price: { price: number; listPrice: number } | null;
};

export async function CourseCard({ c }: { c: CourseCardData }) {
  const t = await getTranslations('common');
  const locale = await getLocale();
  return (
    <Spotlight className="h-full rounded-[16px]">
      <Link
        href={{ pathname: '/courses/[slug]', params: { slug: c.slug } }}
        className="group glass glass-hover relative flex h-full flex-col overflow-hidden"
      >
      <div className="relative aspect-[16/8] overflow-hidden dot-grid bg-gradient-to-br from-navy-2/70 via-navy-1 to-base">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-cyan/15 blur-2xl transition-opacity group-hover:bg-cyan/25" aria-hidden />
        <div className="absolute inset-0 grid place-items-center">
          <div className="grid h-12 w-12 place-items-center rounded-full border border-cyan/30 bg-base/60 backdrop-blur-md transition-transform duration-300 group-hover:scale-110">
            <PlayCircle className="text-cyan" size={26} strokeWidth={1.6} />
          </div>
        </div>
        <div className="absolute left-4 top-4">
          <Badge tone="cyan"><Sparkles size={10} />{t('lessons', { n: c.lessons })}</Badge>
        </div>
        <div className="absolute right-3.5 bottom-3 text-mute/70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan">
          <ArrowUpRight size={16} />
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-lg font-bold leading-snug transition-colors group-hover:text-cyan">{c.title}</h3>
        <p className="mt-2 text-sm text-mute leading-relaxed line-clamp-2">{c.subtitle}</p>
        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between border-t border-white/[0.07] pt-3.5 text-sm">
            <span className="text-mute tabular-nums">{t(`level_${c.level}` as 'level_BEGINNER')} · {t('minutes', { n: c.durationMin })}</span>
            {c.price && <Price value={formatVnd(c.price.price, locale)} />}
          </div>
        </div>
      </div>
      </Link>
    </Spotlight>
  );
}
