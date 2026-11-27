import { getFormatter, getTranslations } from 'next-intl/server';
import { LEVEL_THRESHOLDS, type GamLevel } from '../domain/xp';
import { Sparkles } from 'lucide-react';

/**
 * XP + cấp độ hiện tại và thanh tiến tới cấp kế tiếp (FR-GAM-02).
 * Mọi ngưỡng đọc từ `LEVEL_THRESHOLDS` của domain – không gõ số cứng ở giao diện.
 */
export async function LevelMeter({ xp, level, next, remaining }: {
  xp: number;
  level: GamLevel;
  next: GamLevel | null;
  remaining: number;
}) {
  const t = await getTranslations('gamification');
  const f = await getFormatter();

  const minXp = (l: GamLevel) => LEVEL_THRESHOLDS.find((x) => x.level === l)?.minXp ?? 0;
  const from = minXp(level);
  const to = next ? minXp(next) : null;
  const pct = to && to > from ? Math.min(100, Math.max(0, Math.round(((xp - from) / (to - from)) * 100))) : 100;
  const caption = next
    ? t('toNextLevel', { remaining, level: t(`level_${next}` as 'level_NEWCOMER') })
    : t('maxLevel');

  return (
    <div className="glass-accent p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wider text-mute">{t('level')}</p>
          <p className="font-display mt-1 text-2xl font-bold text-cyan sm:text-3xl">
            {t(`level_${level}` as 'level_NEWCOMER')}
          </p>
        </div>
        <div className="min-w-0 sm:text-right">
          <p className="text-xs uppercase tracking-wider text-mute">{t('xp')}</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums sm:text-3xl">
            {f.number(xp)} <span className="text-sm font-semibold text-mute">{t('xpShort')}</span>
          </p>
        </div>
      </div>

      <div className="mt-5">
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={caption}
        >
          <div className="h-full rounded-full bg-cyan transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2.5 flex items-center gap-1.5 text-sm text-mute">
          <Sparkles size={14} className="shrink-0 text-cyan" aria-hidden />
          {caption}
        </p>
      </div>
    </div>
  );
}
