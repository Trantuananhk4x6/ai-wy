import type { Metadata } from 'next';
import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';
import { getCurrentUser } from '@/modules/identity';
import { logoutAction } from '@/modules/identity/actions';
import { ProfileSettings } from '@/modules/identity/ui/ProfileSettings';
import { accessService } from '@/modules/access';
import { catalogService } from '@/modules/catalog';
import { checkoutService, driveDeliveryService } from '@/modules/commerce';
import { learningService } from '@/modules/learning';
import { formatVnd } from '@/shared/lib/format';
import { Link, redirect } from '@/shared/i18n/navigation';
import { Badge } from '@/shared/ui/primitives';
import type { Locale } from '@/shared/i18n/routing';
import { ArrowRight, BookOpen, ExternalLink, FolderGit2, Play, Sparkles } from 'lucide-react';

export const metadata: Metadata = { robots: { index: false } };

export default async function AccountPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/login', locale });
  const t = await getTranslations('account');
  const tc = await getTranslations('common');
  const nav = await getTranslations('nav');
  const f = await getFormatter();

  const [lib, orders, driveGrants, freeSkills] = await Promise.all([
    accessService.library(user.id),
    checkoutService.ordersForUser(user.id),
    driveDeliveryService.grantsForUser(user.id),
    catalogService.listSkills(locale, { mode: 'free', userId: user.id }),
  ]);

  const [{ skills, resources }, courseProgress] = await Promise.all([
    catalogService.titlesByIds(locale, lib.courseIds, lib.skillIds, lib.resourceIds),
    learningService.myCoursesProgress(user.id, lib.courseIds, locale),
  ]);
  const membership = lib.membership;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold">{t('title')}</h1>
          <p className="mt-1 text-mute">{user.name} · {user.email}</p>
        </div>
        <form action={logoutAction}><button className="btn btn-ghost">{nav('logout')}</button></form>
      </div>

      {/* Gói Pro */}
      <div className="glass-accent mt-8 flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-xs uppercase tracking-wider text-mute">{t('membership')}</p>
          {membership ? (
            <p className="mt-1 font-semibold text-violet">
              Wyskil Pro – {membership.expiresAt ? t('until', { date: f.dateTime(membership.expiresAt, { dateStyle: 'medium' }) }) : t('forever')}
            </p>
          ) : (
            <p className="mt-1 text-mute">{t('noPro')}</p>
          )}
        </div>
        {!membership && (
          <Link href="/pricing" className="btn btn-ghost !min-h-9 text-xs">
            {nav('pricing')} <ArrowRight size={14} />
          </Link>
        )}
      </div>

      {/* Khóa học của tôi */}
      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display flex items-center gap-2 text-xl font-bold">
            <BookOpen size={18} className="text-cyan" />
            {t('myCourses')} ({courseProgress.length})
          </h2>
          <Link href="/courses" className="text-sm text-cyan hover:underline">{t('exploreCourses')} →</Link>
        </div>
        {courseProgress.length === 0 ? (
          <div className="glass flex flex-wrap items-center justify-between gap-4 p-5">
            <p className="text-sm text-mute">{t('noCourses')}</p>
            <Link href="/courses" className="btn btn-primary !min-h-9 text-xs">{t('exploreCourses')}</Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {courseProgress.map((c) => {
              const pct = c.totalLessons > 0 ? Math.round((c.completedLessons / c.totalLessons) * 100) : 0;
              return (
                <div key={c.courseId} className="glass glass-hover flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="cyan">COURSE</Badge>
                      <span className="text-xs font-semibold tabular-nums text-cyan">{pct}%</span>
                    </div>
                    <h3 className="mt-3 font-semibold leading-snug">{c.title}</h3>
                    <p className="mt-1 text-xs text-mute tabular-nums">
                      {t('progress', { done: c.completedLessons, total: c.totalLessons })}
                    </p>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-cyan transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="mt-5 flex items-center justify-between gap-2">
                    <Link href={{ pathname: '/courses/[slug]', params: { slug: c.slug } }} className="text-xs text-mute hover:text-ink">
                      {tc('viewAll')}
                    </Link>
                    {c.nextLessonSlug && (
                      <Link
                        href={{ pathname: '/learn/[course]/[lesson]', params: { course: c.slug, lesson: c.nextLessonSlug } }}
                        className="btn btn-primary !min-h-9 text-xs"
                      >
                        <Play size={13} />
                        {c.completedLessons > 0 ? t('continueLearning') : t('startLearning')}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Skill của tôi */}
      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display flex items-center gap-2 text-xl font-bold">
            <Sparkles size={18} className="text-violet" />
            {t('mySkills')} ({skills.length})
          </h2>
          <Link href="/skills" className="text-sm text-cyan hover:underline">{t('exploreSkills')} →</Link>
        </div>
        {skills.length === 0 ? (
          <div className="glass p-5">
            <p className="text-sm text-mute">{t('noSkills')}</p>
            {freeSkills.length > 0 && (
              <div className="mt-4">
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-ok">{t('freeReady')}</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {freeSkills.map((s) => (
                    <Link key={s.id} href={{ pathname: '/skills/[slug]', params: { slug: s.slug } }} className="glass glass-hover p-4">
                      <Badge tone="ok">{tc('free')}</Badge>
                      <p className="mt-2 text-sm font-semibold leading-snug">{s.title}</p>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {skills.map((s) => (
              <Link key={s.id} href={{ pathname: '/skills/[slug]', params: { slug: s.slug } }} className="glass glass-hover p-4">
                <Badge tone="violet">SKILL</Badge>
                <p className="mt-2 font-semibold leading-snug">{s.title}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Tài nguyên của tôi */}
      {resources.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display mb-4 flex items-center gap-2 text-xl font-bold">
            <FolderGit2 size={18} className="text-ok" />
            {t('myResources')} ({resources.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {resources.map((r) => (
              <Link key={r.id} href="/resources" className="glass glass-hover p-4">
                <Badge tone="ok">RESOURCE</Badge>
                <p className="mt-2 font-semibold">{r.title}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Tệp Google Drive (chỉ nổi bật khi có tệp) */}
      {driveGrants.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display mb-1 text-xl font-bold">{t('driveFiles')}</h2>
          <p className="mb-3 text-sm text-mute">{t('driveEmailNote', { email: user.email })}</p>
          <div className="glass overflow-x-auto">
            <table className="w-full text-sm">
              <tbody>
                {driveGrants.map((g) => (
                  <tr key={g.id} className="border-b border-white/5 last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{g.resourceTitle}</p>
                      {g.driveFileName && <p className="text-xs text-mute">{g.driveFileName}</p>}
                    </td>
                    <td className="px-4 py-3">
                      {g.status === 'FAILED'
                        ? <span className="badge text-danger border-danger/40 bg-danger/10">{t('driveStatus_FAILED')}</span>
                        : <Badge tone={g.status === 'GRANTED' ? 'ok' : 'amber'}>{t(`driveStatus_${g.status}` as 'driveStatus_GRANTED')}</Badge>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a href={g.driveUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-cyan hover:underline">
                        {t('driveOpen')}<ExternalLink size={14} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Đơn hàng */}
      <h2 className="font-display mb-3 mt-10 text-xl font-bold">{t('orders')}</h2>
      {orders.length === 0 ? <p className="text-mute">{t('noOrders')}</p> : (
        <div className="glass overflow-x-auto">
          <table className="w-full text-sm">
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-white/5 last:border-0">
                  <td className="px-4 py-3 font-mono">{o.code}</td>
                  <td className="px-4 py-3 text-mute">{f.dateTime(o.createdAt, { dateStyle: 'short', timeStyle: 'short' })}</td>
                  <td className="px-4 py-3 tabular-nums">{formatVnd(o.totalVnd, locale)}</td>
                  <td className="px-4 py-3"><Badge tone={o.status === 'PAID' ? 'ok' : o.status === 'PENDING' ? 'amber' : 'mute'}>{t(`status_${o.status}` as 'status_PAID')}</Badge></td>
                  <td className="px-4 py-3 text-right">{o.status === 'PENDING' && <Link href={{ pathname: '/checkout/[code]', params: { code: o.code } }} className="text-cyan hover:underline">QR →</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Thông tin cá nhân & mật khẩu */}
      <ProfileSettings
        initialName={user.name}
        initialProfession={user.profession ?? ''}
        labels={{
          profileTitle: t('profileTitle'),
          name: t('name'),
          profession: t('profession'),
          saveProfile: t('saveProfile'),
          profileSaved: t('profileSaved'),
          changePassword: t('changePassword'),
          currentPassword: t('currentPassword'),
          newPassword: t('newPassword'),
          passwordSaved: t('passwordSaved'),
          errWrongPassword: t('errWrongPassword'),
          errWeakPassword: t('errWeakPassword'),
        }}
      />
    </div>
  );
}
