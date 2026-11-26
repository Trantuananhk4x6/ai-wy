'use server';
import { getLocale } from 'next-intl/server';
import { redirect } from '@/shared/i18n/navigation';
import { isDomainError } from '@/shared/lib/errors';
import type { Locale } from '@/shared/i18n/routing';
import { getCurrentUser } from '@/modules/identity';
import { checkoutService } from './index';

export async function addToCartAction(form: FormData) {
  const locale = (await getLocale()) as Locale;
  await checkoutService.add(String(form.get('productId') || ''));
  if (form.get('buyNow')) redirect({ href: '/cart', locale });
}

export async function removeFromCartAction(form: FormData) {
  await checkoutService.remove(String(form.get('productId') || ''));
}

export async function checkoutAction(form: FormData) {
  const locale = (await getLocale()) as Locale;
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/login', locale });
  if (form.get('agree') !== 'on') return redirect({ href: '/cart', locale });
  let code: string;
  try {
    code = (await checkoutService.placeOrder(user.id, locale)).code;
  } catch (e) {
    if (isDomainError(e)) return redirect({ href: '/cart', locale });
    throw e;
  }
  redirect({ href: { pathname: '/checkout/[code]', params: { code } }, locale });
}
