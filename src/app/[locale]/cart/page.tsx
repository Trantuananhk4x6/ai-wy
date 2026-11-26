import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { checkoutService } from '@/modules/commerce';
import { applyCouponAction, checkoutAction, removeCouponAction, removeFromCartAction } from '@/modules/commerce/actions';
import { getCurrentUser } from '@/modules/identity';
import { formatVnd } from '@/shared/lib/format';
import { Link } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';
import { Tag, X } from 'lucide-react';

export const metadata: Metadata = { robots: { index: false } };

export default async function CartPage({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<{ error?: string }> }) {
  const { locale } = await params;
  const { error } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('cart');
  const user = await getCurrentUser();
  const s = await checkoutService.summary(locale, user?.id);
  const errKey = error && /^[A-Z_]+$/.test(error) && t.has(`err_${error}` as 'err_EMPTY_CART') ? (`err_${error}` as 'err_EMPTY_CART') : null;
  const couponErr = s.coupon?.error && t.has(`err_${s.coupon.error}` as 'err_EMPTY_CART') ? (`err_${s.coupon.error}` as 'err_EMPTY_CART') : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold">{t('title')}</h1>
      {errKey && <p className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">{t(errKey)}</p>}
      {s.items.length === 0 ? (
        <div className="glass mt-8 p-8 text-center text-mute">{t('empty')} <Link href="/skills" className="text-cyan hover:underline">→</Link></div>
      ) : (
        <>
          <ul className="glass mt-8 divide-y divide-white/5">
            {s.items.map((l) => (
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

          <div className="glass mt-4 p-4">
            {s.coupon && !s.coupon.error ? (
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="inline-flex items-center gap-2 text-ok"><Tag size={14} />{t('coupon')}: <b className="font-mono">{s.coupon.code}</b></span>
                <form action={removeCouponAction}><button className="text-mute hover:text-ink underline">{t('removeCoupon')}</button></form>
              </div>
            ) : (
              <form action={applyCouponAction} className="flex gap-2">
                <input name="code" placeholder={t('coupon')} className="input font-mono uppercase" aria-label={t('coupon')} maxLength={30} />
                <button className="btn btn-ghost shrink-0">{t('applyCoupon')}</button>
              </form>
            )}
            {couponErr && <p className="mt-2 text-xs text-danger">{t(couponErr)}</p>}
          </div>

          <dl className="mt-6 space-y-2">
            <div className="flex justify-between text-mute"><dt>{t('subtotal')}</dt><dd>{formatVnd(s.subtotal, locale)}</dd></div>
            {!!s.coupon?.discount && <div className="flex justify-between text-ok"><dt>{t('discount')}</dt><dd>−{formatVnd(s.coupon.discount, locale)}</dd></div>}
            <div className="flex items-center justify-between text-xl"><dt>{t('total')}</dt><dd className="font-extrabold">{formatVnd(s.total, locale)}</dd></div>
          </dl>
          {user ? (
            <form action={checkoutAction} className="mt-6 space-y-4">
              <label className="flex items-start gap-3 text-sm text-mute"><input type="checkbox" name="agree" required className="mt-1 h-4 w-4 accent-cyan" />{t('terms')}</label>
              <button className="btn btn-primary w-full" disabled={s.items.every((l) => l.owned)}>{t('checkout')}</button>
            </form>
          ) : (
            <Link href={{ pathname: '/login', query: { next: `/${locale}/${locale === 'vi' ? 'gio-hang' : 'cart'}` } }} className="btn btn-primary mt-6 w-full">{t('loginFirst')}</Link>
          )}
        </>
      )}
    </div>
  );
}
