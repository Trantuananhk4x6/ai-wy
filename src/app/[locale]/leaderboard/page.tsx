import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Sparkles } from 'lucide-react';
import { getCurrentUser } from '@/modules/identity';
import { gamificationService } from '@/modules/gamification';
import { Link } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';

export const dynamic = 'force-dynamic';

export default async function LeaderboardPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('gamification');
  const user = await getCurrentUser();

  // FR-GAM-05: service chỉ trả tên hiển thị + XP. Email không bao giờ rời repository.
  const { from, to, rows } = await gamificationService.weeklyLeaderboard({ viewerId: user?.id ?? null });

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{t('leaderboard')}</h1>
      <p className="mt-1 text-sm text-mute">{t('leaderboardRange', { from, to })}</p>

      {rows.length === 0 ? (
        <p className="glass mt-6 p-6 text-sm text-mute">{t('leaderboardEmpty')}</p>
      ) : (
        <div className="glass mt-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/[0.07] text-left text-xs text-mute">
                <th className="px-4 py-3 font-medium">{t('rank')}</th>
                <th className="px-4 py-3 font-medium">{t('learner')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('xpShort')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.rank}-${r.name}-${i}`} className={`border-b border-white/[0.04] last:border-0 ${r.isYou ? 'bg-cyan/[0.06]' : ''}`}>
                  <td className="px-4 py-3 tabular-nums text-mute">{r.rank}</td>
                  <td className="px-4 py-3">
                    {r.name}
                    {r.isYou && <span className="badge ml-2 border-cyan/35 bg-cyan/10 text-cyan">{t('you')}</span>}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{r.xp.toLocaleString(locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 flex items-start gap-1.5 text-xs text-mute"><Sparkles size={13} className="mt-0.5 shrink-0" />{t('leaderboardNote')}</p>

      {user && <Link href="/achievements" className="mt-6 inline-block text-sm text-cyan hover:underline">{t('title')} →</Link>}
    </div>
  );
}
