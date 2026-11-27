import type { Metadata } from 'next';
import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';
import { getCurrentUser } from '@/modules/identity';
import { logoutAction } from '@/modules/identity/actions';
import { ProfileSettings } from '@/modules/identity/ui/ProfileSettings';
import { accessService } from '@/modules/access';
import { catalogService } from '@/modules/catalog';
import { checkoutService, driveDeliveryService, refundService } from '@/modules/commerce';
import { requestRefundAction } from '@/modules/commerce/actions';
import { REFUND_REASON_LIST, isOpenRefund } from '@/modules/commerce/domain/refund';
import { learningService } from '@/modules/learning';
import { formatVnd } from '@/shared/lib/format';
import { Link, redirect } from '@/shared/i18n/navigation';
import { Badge } from '@/shared/ui/primitives';
import type { Locale } from '@/shared/i18n/routing';
import { ArrowRight, BookOpen, ExternalLink, FolderGit2, Play, Sparkles } from 'lucide-react';

export const metadata: Metadata = { robots: { index: false } };

type Search = { refund?: string; refundError?: string; refundFor?: string };

export default async function AccountPage(
  { params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<Search> },
) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/login', locale });
  const q = await searchParams;
  const t = await getTranslations('account');
  const tr = await getTranslations('refund');
  const tc = await getTranslations('common');
  const nav = await getTranslations('nav');
  const f = await getFormatter();

  const refunds = await refundService.myRequests(user.id);
  // Mỗi đơn chỉ được một yêu cầu đang mở – đơn đã có thì không hiện nút gửi nữa
  const openRefundCodes = new Set(refunds.filter((r) => isOpenRefund(r.status)).map((r) => r.orderCode));

  const [lib, orders, driveGrants, freeSkills] = await Promise.all([
    accessService.library(user.id),
    checkoutService.ordersForUser(user.id),
    driveDeliveryService.grantsForUser(user.id),
    catalogService.listSkills(locale, { mode: 'free', userId: user.id }),
  ]);

  // Chỉ mở form cho đơn ĐÃ TRẢ của chính người này và chưa có yêu cầu đang mở:
  // không tin tham số trên URL.
  const refundForOrder = q.refundFor
    ? orders.find((o) => o.code === q.refundFor && o.status === 'PAID' && !openRefundCodes.has(o.code)) ?? null
    : null;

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
                  <td className="px-4 py-3 text-right">
                    {o.status === 'PENDING' && <Link href={{ pathname: '/checkout/[code]', params: { code: o.code } }} className="text-cyan hover:underline">QR →</Link>}
                    {/* Quá 7 ngày vẫn cho gửi (UC-16 luồng 2a): CSKH từ chối kèm lý do, học viên còn được phản hồi */}
                    {o.status === 'PAID' && !openRefundCodes.has(o.code) && (
                      <Link href={{ pathname: '/account', query: { refundFor: o.code } }} className="text-xs text-mute hover:text-ink">
                        {t('requestRefund')}
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Hoàn tiền (UC-16) */}
      <h2 className="font-display mb-1 mt-10 text-xl font-bold">{t('refunds')}</h2>
      <p className="mb-3 text-sm text-mute">{tr('policyNote')}</p>

      {q.refund === 'requested' && (
        <p className="mb-3 rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm text-ok">{t('refundSubmitted')}</p>
      )}
      {q.refundError && (
        <p role="alert" className="mb-3 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {tr(`err_${q.refundError}` as 'err_NOT_FOUND')}
        </p>
      )}

      {/* Form chỉ hiện khi người dùng bấm "Yêu cầu hoàn tiền" ở một đơn cụ thể */}
      {refundForOrder && (
        <form action={requestRefundAction} className="glass mb-4 space-y-3 p-5">
          <input type="hidden" name="orderCode" value={refundForOrder.code} />
          <h3 className="text-sm font-semibold">{tr('formTitle', { code: refundForOrder.code })}</h3>

          <label className="block">
            <span className="text-xs text-mute">{tr('reason')}</span>
            <select name="reason" required className="input mt-1 w-full max-w-sm text-sm">
              {REFUND_REASON_LIST.map((r) => (
                <option key={r} value={r}>{tr(`reason_${r}` as 'reason_OTHER')}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs text-mute">{tr('reasonDetail')}</span>
            <textarea name="reasonDetail" rows={2} className="input mt-1 w-full text-sm" />
            <span className="mt-1 block text-xs text-mute">{tr('reasonDetailHint')}</span>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-mute">{tr('bankAccount')}</span>
              <input name="bankAccount" required inputMode="numeric" className="input mt-1 w-full text-sm" />
              <span className="mt-1 block text-xs text-mute">{tr('bankAccountHint')}</span>
            </label>
            <label className="block">
              <span className="text-xs text-mute">{tr('bankName')}</span>
              <input name="bankName" className="input mt-1 w-full text-sm" />
            </label>
          </div>

          <button className="btn btn-primary !min-h-9 text-sm">{tr('submit')}</button>
        </form>
      )}

      {refunds.length === 0 ? <p className="text-mute">{t('noRefunds')}</p> : (
        <div className="glass divide-y divide-white/5">
          {refunds.map((r) => (
            <div key={r.id} className="flex flex-wrap items-start gap-4 p-4">
              <div className="min-w-48 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm">{r.orderCode}</span>
                  <Badge tone={r.status === 'REFUNDED' ? 'ok' : r.status === 'REJECTED' ? 'mute' : 'amber'}>
                    {tr(`status_${r.status}` as 'status_REQUESTED')}
                  </Badge>
                </p>
                <p className="mt-1 text-xs text-mute">
                  {tr(`reason_${r.reason}` as 'reason_OTHER')} · {tr('requestedAt')} {f.dateTime(r.createdAt, { dateStyle: 'short', timeStyle: 'short' })}
                </p>
                {/* Chỉ 4 số cuối – số tài khoản đầy đủ không bao giờ trả về trang này */}
                {r.bankAccountLast4 && <p className="mt-1 text-xs text-mute">{tr('accountMasked', { last4: r.bankAccountLast4 })}</p>}
                {r.reviewNote && <p className="mt-1 text-xs text-mute">{tr('reviewNote')}: {r.reviewNote}</p>}
                {r.refundTxnRef && <p className="mt-1 text-xs text-ok">{tr('txnRef')}: <span className="font-mono">{r.refundTxnRef}</span></p>}
              </div>
              <div className="text-right">
                <p className="tabular-nums font-semibold">{formatVnd(r.approvedVnd ?? r.requestedVnd, locale)}</p>
                {r.approvedVnd !== null && r.approvedVnd !== r.requestedVnd && (
                  <p className="text-xs text-mute">{tr('partialNote')}</p>
                )}
              </div>
            </div>
          ))}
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
