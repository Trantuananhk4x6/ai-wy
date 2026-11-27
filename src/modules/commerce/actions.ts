'use server';
import { getLocale } from 'next-intl/server';
import { redirect } from '@/shared/i18n/navigation';
import { isDomainError } from '@/shared/lib/errors';
import type { Locale } from '@/shared/i18n/routing';
import { getCurrentUser } from '@/modules/identity';
import { checkoutService, refundService } from './index';

const toCart = (locale: Locale, error?: string) => redirect({ href: { pathname: '/cart', query: error ? { error } : {} }, locale });

export async function addToCartAction(form: FormData) {
  const locale = (await getLocale()) as Locale;
  await checkoutService.add(String(form.get('productId') || ''));
  if (form.get('buyNow')) redirect({ href: '/cart', locale });
}

export async function removeFromCartAction(form: FormData) {
  await checkoutService.remove(String(form.get('productId') || ''));
}

export async function applyCouponAction(form: FormData) {
  const locale = (await getLocale()) as Locale;
  const user = await getCurrentUser();
  try {
    await checkoutService.applyCoupon(String(form.get('code') || ''), locale, user?.id);
  } catch (e) {
    if (isDomainError(e)) return toCart(locale, e.code);
    throw e;
  }
  toCart(locale);
}

export async function removeCouponAction() {
  await checkoutService.removeCoupon();
}

/** UC-16: học viên gửi yêu cầu hoàn tiền từ trang tài khoản */
export async function requestRefundAction(form: FormData) {
  const locale = (await getLocale()) as Locale;
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/login', locale });
  try {
    await refundService.request(user.id, {
      orderCode: String(form.get('orderCode') || ''),
      reason: String(form.get('reason') || ''),
      reasonDetail: String(form.get('reasonDetail') || ''),
      bankAccount: String(form.get('bankAccount') || ''),
      bankName: String(form.get('bankName') || ''),
    });
  } catch (e) {
    if (isDomainError(e)) return redirect({ href: { pathname: '/account', query: { refundError: e.code } }, locale });
    throw e;
  }
  redirect({ href: { pathname: '/account', query: { refund: 'requested' } }, locale });
}

export async function checkoutAction(form: FormData) {
  const locale = (await getLocale()) as Locale;
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/login', locale });
  if (form.get('agree') !== 'on') return toCart(locale);
  let code: string;
  try {
    code = (await checkoutService.placeOrder(user.id, locale)).code;
  } catch (e) {
    if (isDomainError(e)) return toCart(locale, e.code);
    throw e;
  }
  redirect({ href: { pathname: '/checkout/[code]', params: { code } }, locale });
}
