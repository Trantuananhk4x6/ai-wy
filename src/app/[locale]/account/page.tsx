import type { Metadata } from 'next';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';
import { getDb, schema as S } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { logoutAction } from '@/app/actions';
import { formatVnd } from '@/lib/format';
import { Link, redirect } from '@/i18n/navigation';
import { Badge } from '@/components/ui';
import type { Locale } from '@/i18n/routing';

export const metadata: Metadata = { robots: { index: false } };

export default async function AccountPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect({ href: '/login', locale });
  const t = await getTranslations('account');
  const nav = await getTranslations('nav');
  const f = await getFormatter();
  const db = await getDb();
  const now = new Date();
  const ents = (await db.select().from(S.entitlements).where(eq(S.entitlements.userId, user!.id)))
    .filter((e) => !e.revokedAt && (!e.expiresAt || e.expiresAt > now));
  const orders = await db.select().from(S.orders).where(eq(S.orders.userId, user!.id)).orderBy(desc(S.orders.createdAt)).limit(20);

  // Gom thư viện: khóa, skill, tài nguyên (trực tiếp + qua combo)
  const pkgIds = ents.filter((e) => e.resourceType === 'PACKAGE').map((e) => e.resourceId);
  const pkgItems = pkgIds.length ? await db.select().from(S.packageItems).where(inArray(S.packageItems.productId, pkgIds)) : [];
  const ids = (type: 'COURSE' | 'SKILL' | 'RESOURCE') => [...new Set([...ents.filter((e) => e.resourceType === type).map((e) => e.resourceId), ...pkgItems.filter((p) => p.itemType === type).map((p) => p.itemId)])];
  const courseIds = ids('COURSE'), skillIds = ids('SKILL');
  const courses = courseIds.length ? await db.select().from(S.courseTranslations).where(and(inArray(S.courseTranslations.courseId, courseIds), eq(S.courseTranslations.locale, locale))) : [];
  const skills = skillIds.length ? await db.select().from(S.skillTranslations).where(and(inArray(S.skillTranslations.skillId, skillIds), eq(S.skillTranslations.locale, locale))) : [];
  const membership = ents.filter((e) => e.resourceType === 'MEMBERSHIP').sort((a, b) => (b.expiresAt?.getTime() ?? Infinity) - (a.expiresAt?.getTime() ?? Infinity))[0];

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-3xl font-extrabold">{t('title')}</h1><p className="text-mute">{user!.name} · {user!.email}</p></div>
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
