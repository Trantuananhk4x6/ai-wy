import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { checkoutService } from '@/modules/commerce';
import { checkoutAction, removeFromCartAction } from '@/modules/commerce/actions';
import { getCurrentUser } from '@/modules/identity';
import { formatVnd } from '@/shared/lib/format';
import { Link } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';
import { X } from 'lucide-react';

export const metadata: Metadata = { robots: { index: false } };

export default async function CartPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('cart');
  const user = await getCurrentUser();
  const lines = await checkoutService.cartLines(locale, user?.id);
  const total = lines.filter((l) => !l.owned).reduce((a, l) => a + l.price, 0);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold">{t('title')}</h1>
      {lines.length === 0 ? (
        <div className="glass mt-8 p-8 text-center text-mute">{t('empty')} <Link href="/skills" className="text-cyan hover:underline">→</Link></div>
      ) : (
        <>
          <ul className="glass mt-8 divide-y divide-white/5">
            {lines.map((l) => (
              <li key={l.productId} className="flex items-center gap-4 px-5 py-4">
                <div className="flex-1">
                  <p className="font-medium">{l.name}</p>
                  {l.owned && <p className="text-xs text-amber">{t('ownedNote')}</p>}
                </div>
                <span className={l.owned ? 'text-mute line-through' : 'font-semibold'}>{formatVnd(l.price, locale)}</span>
                <form action={removeFromCartAction}><input type="hidden" name="productId" value={l.productId} /><button className="btn btn-ghost !min-h-8 !px-2" aria-label={t('remove')}><X size={14} /></button></form>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex items-center justify-between text-xl"><span>{t('total')}</span><span className="font-extrabold">{formatVnd(total, locale)}</span></div>
          {user ? (
            <form action={checkoutAction} className="mt-6 space-y-4">
              <label className="flex items-start gap-3 text-sm text-mute"><input type="checkbox" name="agree" required className="mt-1 h-4 w-4 accent-cyan" />{t('terms')}</label>
              <button className="btn btn-primary w-full" disabled={total === 0 && lines.every((l) => l.owned)}>{t('checkout')}</button>
            </form>
          ) : (
            <Link href={{ pathname: '/login', query: { next: `/${locale}/${locale === 'vi' ? 'gio-hang' : 'cart'}` } }} className="btn btn-primary mt-6 w-full">{t('loginFirst')}</Link>
          )}
        </>
      )}
    </div>
  );
}
