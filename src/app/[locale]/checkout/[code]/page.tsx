import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { getDb, schema as S } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { buildQrImage, bankConfig } from '@/lib/payments/vietqr';
import { expireIfNeeded } from '@/lib/orders';
import { formatVnd } from '@/lib/format';
import { localizedPath } from '@/lib/seo';
import { QRPanel } from '@/components/QRPanel';
import { redirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';

export const metadata: Metadata = { robots: { index: false } };

export default async function CheckoutPage({ params }: { params: Promise<{ locale: Locale; code: string }> }) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) redirect({ href: '/login', locale });
  const db = await getDb();
  const [order] = await db.select().from(S.orders).where(and(eq(S.orders.code, code), eq(S.orders.userId, user!.id))).limit(1);
  if (!order) notFound();
  const items = await db.select().from(S.orderItems).where(eq(S.orderItems.orderId, order.id));
  const status = await expireIfNeeded(order);
  const m = (await getMessages()) as { checkout: Record<string, string> };
  const bank = bankConfig();
  const due = order.totalVnd - order.paidVnd;
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-extrabold sm:text-3xl">{m.checkout.title.replace('{code}', order.code)}</h1>
      <ul className="mt-4 text-sm text-mute">{items.map((i) => <li key={i.id}>• {i.nameSnapshot} – {formatVnd(i.unitPriceVnd, locale)}</li>)}</ul>
      <div className="mt-8">
        <QRPanel code={order.code} qrUrl={await buildQrImage(order.code, due)} amount={formatVnd(due, locale)} totalVnd={order.totalVnd}
          bank={bank.bank} accountNo={bank.accountNo} holder={bank.accountName} expiresAt={order.expiresAt.toISOString()}
          initialStatus={status} t={m.checkout} libraryHref={localizedPath(locale, '/account')} locale={locale} />
      </div>
    </div>
  );
}
