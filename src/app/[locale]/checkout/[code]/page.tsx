import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { getCurrentUser } from '@/modules/identity';
import { checkoutService, driveDeliveryService } from '@/modules/commerce';
import { bankInfo, qrImage } from '@/modules/payments';
import { QRPanel } from '@/modules/payments/ui/QRPanel';
import { formatVnd } from '@/shared/lib/format';
import { localizedPath } from '@/shared/lib/seo';
import { redirect } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';
import { Download, ExternalLink } from 'lucide-react';

export const metadata: Metadata = { robots: { index: false } };

export default async function CheckoutPage({ params }: { params: Promise<{ locale: Locale; code: string }> }) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/login', locale });
  const order = await checkoutService.orderForUser(code, user.id);
  if (!order) notFound();
  const items = await checkoutService.orderItems(order.id);
  const driveGrants = order.status === 'PAID' ? await driveDeliveryService.grantsForOrder(order.id) : [];
  const m = (await getMessages()) as { checkout: Record<string, string> };
  const bank = bankInfo();
  const due = order.totalVnd - order.paidVnd;
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-extrabold sm:text-3xl">{m.checkout.title.replace('{code}', order.code)}</h1>
      <ul className="mt-4 text-sm text-mute">{items.map((i) => <li key={i.id}>• {i.nameSnapshot} – {formatVnd(i.unitPriceVnd, locale)}</li>)}
        {order.discountVnd > 0 && <li className="text-ok">• {order.couponCode}: −{formatVnd(order.discountVnd, locale)}</li>}</ul>
      <div className="mt-8">
        <QRPanel code={order.code} qrUrl={await qrImage(order.code, due)} amount={formatVnd(due, locale)} totalVnd={order.totalVnd}
          bank={bank.bank} accountNo={bank.accountNo} holder={bank.accountName} expiresAt={order.expiresAt.toISOString()}
          initialStatus={order.status} t={m.checkout} libraryHref={localizedPath(locale, '/account')} locale={locale} />
      </div>
      {driveGrants.length > 0 && (
        <section className="glass mt-6 border-ok/30 bg-ok/5 p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-ok">
            <Download size={18} />{m.checkout.driveTitle}
          </h2>
          <p className="mt-1 text-sm text-mute">{m.checkout.driveDesc}</p>
          <ul className="mt-4 divide-y divide-white/5">
            {driveGrants.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="font-semibold">{g.resourceTitle}</p>
                  {g.driveFileName && <p className="truncate text-xs text-mute">{g.driveFileName}</p>}
                </div>
                <a href={g.driveUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary shrink-0">
                  <ExternalLink size={15} />{m.checkout.driveOpen}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
