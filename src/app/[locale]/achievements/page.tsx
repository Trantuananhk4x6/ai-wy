import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Flame, Lock, Share2, Sparkles, TicketPercent, Trophy } from 'lucide-react';
import { getCurrentUser } from '@/modules/identity';
import {
  BADGES, REDEEM_PERCENT_OFF, XP_PER_REDEMPTION, gamificationService,
} from '@/modules/gamification';
import { redeemXpAction, setPublicProfileAction } from '@/modules/gamification/actions';
import { Link, redirect } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';

// Trang riêng tư của từng người – không cho máy tìm kiếm lập chỉ mục.
export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type Search = { error?: string; saved?: string; redeemed?: string; percent?: string };

export default async function AchievementsPage(
  { params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<Search> },
) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/login', locale });

  const t = await getTranslations('gamification');
  const q = await searchParams;
  const p = await gamificationService.myProfile(user.id);

  const earned = new Set(p.badges);
  const pct = p.next ? Math.min(100, Math.round(((p.xp / (p.xp + p.remaining)) || 0) * 100)) : 100;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{t('title')}</h1>

      {q.error && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{t(`err_${q.error}` as 'err_XP_KHONG_DU')}</p>}
      {q.saved && <p className="mt-4 rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm text-ok">{t('publicProfileSaved')}</p>}
      {q.redeemed && (
        <p className="mt-4 rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm text-ok">
          {t('redeemDone', { code: q.redeemed, percent: q.percent ?? String(REDEEM_PERCENT_OFF) })}
        </p>
      )}

      {/* XP + cấp độ + chuỗi ngày */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="glass p-5">
          <p className="flex items-center gap-2 text-xs text-mute"><Sparkles size={14} />{t('xp')}</p>
          <p className="mt-1 text-3xl font-extrabold tabular-nums">{p.xp.toLocaleString(locale)}</p>
          <p className="mt-1 text-xs text-mute">{t('availableXp')}: <b className="tabular-nums">{p.availableXp.toLocaleString(locale)}</b></p>
        </div>

        <div className="glass p-5">
          <p className="flex items-center gap-2 text-xs text-mute"><Trophy size={14} />{t('level')}</p>
          <p className="mt-1 text-xl font-bold">{t(`level_${p.level}` as 'level_NEWCOMER')}</p>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
            <div className="h-full rounded-full bg-cyan/70" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs text-mute">
            {p.next ? t('toNextLevel', { remaining: p.remaining.toLocaleString(locale), level: t(`level_${p.next}` as 'level_EXPERT') }) : t('maxLevel')}
          </p>
        </div>

        <div className="glass p-5">
          <p className="flex items-center gap-2 text-xs text-mute"><Flame size={14} />{t('streak')}</p>
          <p className="mt-1 text-xl font-bold">{t('streakDays', { days: p.streakDays })}</p>
          <p className="mt-1 text-xs text-mute">{t('longestStreak')}: <b className="tabular-nums">{p.longestStreak}</b></p>
          <p className="mt-2 text-xs text-amber">{p.streakDays > 0 ? t('streakAtRisk', { days: p.streakDays }) : t('noStreak')}</p>
        </div>
      </div>

      {/* Huy hiệu: hiện cả cái chưa nhận kèm điều kiện, để biết cần làm gì tiếp */}
      <section className="mt-8">
        <h2 className="text-lg font-bold">{t('badges')}</h2>
        {earned.size === 0 && <p className="mt-2 text-sm text-mute">{t('noBadges')}</p>}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {BADGES.map((b) => {
            const got = earned.has(b.code);
            return (
              <div key={b.code} className={`glass flex items-start gap-3 p-4 ${got ? '' : 'opacity-60'}`}>
                <span className={`mt-0.5 shrink-0 ${got ? 'text-cyan' : 'text-mute'}`}>{got ? <Trophy size={18} /> : <Lock size={16} />}</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{t(b.titleKey.replace('gamification.', '') as 'badge_STREAK_7')}</p>
                  <p className="mt-0.5 text-xs text-mute">{t(b.descKey.replace('gamification.', '') as 'badgeDesc_STREAK_7')}</p>
                  {got && <p className="mt-1 text-xs text-ok">{t('badgeEarned')}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Đổi XP lấy mã giảm giá */}
      <section className="glass mt-8 p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold"><TicketPercent size={18} className="text-violet" />{t('redeem')}</h2>
        <p className="mt-1 text-sm text-mute">{t('redeemOffer', { xp: XP_PER_REDEMPTION.toLocaleString(locale), percent: REDEEM_PERCENT_OFF })}</p>
        <p className="mt-1 text-xs text-mute">{t('redeemHint')}</p>
        <form action={redeemXpAction} className="mt-3">
          <button disabled={!p.canRedeem} className="btn btn-primary !min-h-9 text-sm disabled:cursor-not-allowed disabled:opacity-45">
            {t('redeemButton', { xp: XP_PER_REDEMPTION.toLocaleString(locale) })}
          </button>
        </form>
        {!p.canRedeem && <p className="mt-2 text-xs text-mute">{t('err_XP_KHONG_DU')}</p>}
      </section>

      {/* Hồ sơ công khai – mặc định tắt, người dùng tự bật */}
      <section className="glass mt-4 p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Share2 size={18} className="text-cyan" />{t('publicProfile')}</h2>
        <form action={setPublicProfileAction} className="mt-3 space-y-3">
          <label className="block">
            <span className="text-xs text-mute">{t('publicSlug')}</span>
            <input name="slug" defaultValue={p.publicSlug ?? ''} placeholder="an-nguyen" className="input mt-1 w-full max-w-xs text-sm" />
            <span className="mt-1 block text-xs text-mute">{t('publicSlugHint')}</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="enabled" defaultChecked={p.publicProfile} className="mt-1" />
            <span>
              {t('publicProfileOn')}
              <span className="mt-0.5 block text-xs text-mute">{t('publicProfileHint', { url: `/u/${p.publicSlug || 'an-nguyen'}` })}</span>
            </span>
          </label>
          <button className="btn btn-ghost !min-h-9 text-sm">{t('savePublicProfile')}</button>
        </form>
        {!p.publicProfile && <p className="mt-2 text-xs text-mute">{t('publicProfileOff')}</p>}
        {p.publicProfile && p.publicSlug && (
          <Link href={{ pathname: '/u/[slug]', params: { slug: p.publicSlug } }} className="mt-2 inline-block text-xs text-cyan hover:underline">
            /u/{p.publicSlug}
          </Link>
        )}
      </section>

      <Link href="/leaderboard" className="mt-6 inline-block text-sm text-cyan hover:underline">{t('leaderboard')} →</Link>
    </div>
  );
}
