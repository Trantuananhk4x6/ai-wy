import type { Metadata } from 'next';
import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';
import { getCurrentUser } from '@/modules/identity';
import { logoutAction } from '@/modules/identity/actions';
import { accessService } from '@/modules/access';
import { catalogService } from '@/modules/catalog';
import { checkoutService } from '@/modules/commerce';
import { formatVnd } from '@/shared/lib/format';
import { Link, redirect } from '@/shared/i18n/navigation';
import { Badge } from '@/shared/ui/primitives';
import type { Locale } from '@/shared/i18n/routing';

export const metadata: Metadata = { robots: { index: false } };

export default async function AccountPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/login', locale });
  const t = await getTranslations('account');
  const nav = await getTranslations('nav');
  const f = await getFormatter();
  const [lib, orders] = await Promise.all([accessService.library(user.id), checkoutService.ordersForUser(user.id)]);
  const { courses, skills } = await catalogService.titlesByIds(locale, lib.courseIds, lib.skillIds);
  const membership = lib.membership;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-3xl font-extrabold">{t('title')}</h1><p className="text-mute">{user.name} · {user.email}</p></div>
        <form action={logoutAction}><button className="btn btn-ghost">{nav('logout')}</button></form>
      </div>

      <div className="glass mt-8 p-5">
        <p className="text-xs uppercase tracking-wider text-mute">{t('membership')}</p>
        {membership ? <p className="mt-1 font-semibold text-violet">Wyskil Pro – {membership.expiresAt ? t('until', { date: f.dateTime(membership.expiresAt, { dateStyle: 'medium' }) }) : t('forever')}</p>
          : <p className="mt-1 text-mute">{t('noPro')} · <Link href="/pricing" className="text-cyan hover:underline">→</Link></p>}
      </div>

      <h2 className="mb-3 mt-10 text-xl font-bold">{t('library')}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {courses.map((c) => <Link key={c.id} href={{ pathname: '/courses/[slug]', params: { slug: c.slug } }} className="glass glass-hover p-4"><Badge tone="cyan">COURSE</Badge><p className="mt-2 font-semibold">{c.title}</p></Link>)}
        {skills.map((s) => <Link key={s.id} href={{ pathname: '/skills/[slug]', params: { slug: s.slug } }} className="glass glass-hover p-4"><Badge tone="violet">SKILL</Badge><p className="mt-2 font-semibold">{s.title}</p></Link>)}
      </div>

      <h2 className="mb-3 mt-10 text-xl font-bold">{t('orders')}</h2>
      {orders.length === 0 ? <p className="text-mute">{t('noOrders')}</p> : (
        <div className="glass overflow-x-auto">
          <table className="w-full text-sm">
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-white/5 last:border-0">
                  <td className="px-4 py-3 font-mono">{o.code}</td>
                  <td className="px-4 py-3 text-mute">{f.dateTime(o.createdAt, { dateStyle: 'short', timeStyle: 'short' })}</td>
                  <td className="px-4 py-3">{formatVnd(o.totalVnd, locale)}</td>
                  <td className="px-4 py-3"><Badge tone={o.status === 'PAID' ? 'ok' : o.status === 'PENDING' ? 'amber' : 'mute'}>{t(`status_${o.status}` as 'status_PAID')}</Badge></td>
                  <td className="px-4 py-3 text-right">{o.status === 'PENDING' && <Link href={{ pathname: '/checkout/[code]', params: { code: o.code } }} className="text-cyan hover:underline">QR →</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
