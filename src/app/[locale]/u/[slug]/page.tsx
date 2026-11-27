import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BookOpen, Flame, Trophy } from 'lucide-react';
import { BADGES, gamificationService } from '@/modules/gamification';
import { Link } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ locale: Locale; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await gamificationService.publicProfile(slug, locale);
  if (!p) return { title: 'Wyskil', robots: { index: false, follow: false } };
  const t = await getTranslations({ locale, namespace: 'gamification' });
  return {
    title: `${p.name} · Wyskil`,
    description: t('completedCourses') + `: ${p.courses.length}`,
    // Hồ sơ cá nhân: không lập chỉ mục để bảo vệ dữ liệu người học
    robots: { index: false, follow: false },
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  // Hồ sơ tắt hoặc không tồn tại → service trả null và KHÔNG đọc thêm gì.
  // Hai trường hợp này cố ý trả cùng một kết quả 404 để không tiết lộ slug nào tồn tại.
  const p = await gamificationService.publicProfile(slug, locale);
  if (!p) notFound();

  const t = await getTranslations('gamification');
  const earned = new Set(p.badges);
  const badges = BADGES.filter((b) => earned.has(b.code));

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{p.name}</h1>
      <p className="mt-1 text-sm text-mute">/u/{p.slug}</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="glass p-4">
          <p className="text-xs text-mute">{t('level')}</p>
          <p className="mt-1 font-bold">{t(`level_${p.level}` as 'level_NEWCOMER')}</p>
        </div>
        <div className="glass p-4">
          <p className="text-xs text-mute">{t('xp')}</p>
          <p className="mt-1 font-bold tabular-nums">{p.xp.toLocaleString(locale)}</p>
        </div>
        <div className="glass p-4">
          <p className="flex items-center gap-1.5 text-xs text-mute"><Flame size={13} />{t('longestStreak')}</p>
          <p className="mt-1 font-bold tabular-nums">{p.longestStreak}</p>
        </div>
      </div>

      {badges.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-bold">{t('badges')}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {badges.map((b) => (
              <span key={b.code} className="badge flex items-center gap-1.5 border-cyan/35 bg-cyan/10 text-cyan">
                <Trophy size={13} />{t(b.titleKey.replace('gamification.', '') as 'badge_STREAK_7')}
              </span>
            ))}
          </div>
        </section>
      )}

      {p.courses.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-bold">{t('completedCourses')}</h2>
          <ul className="mt-3 space-y-2">
            {p.courses.map((c) => (
              <li key={c.slug}>
                <Link
                  href={{ pathname: '/courses/[slug]', params: { slug: c.slug } }}
                  className="glass flex items-center gap-2.5 p-3.5 text-sm hover:border-white/15"
                >
                  <BookOpen size={15} className="shrink-0 text-cyan" />
                  {c.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
