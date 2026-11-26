'use server';
// Tầng trình bày (server actions): đọc form → gọi use case → điều hướng. Không chứa nghiệp vụ.
import { getLocale } from 'next-intl/server';
import { redirect as nextRedirect } from 'next/navigation';
import { redirect } from '@/shared/i18n/navigation';
import { isDomainError } from '@/shared/lib/errors';
import type { Locale } from '@/shared/i18n/routing';
import { authService } from './index';

export type FormState = { error?: string; ok?: boolean } | undefined;
const safeNext = (n: unknown) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : null);

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = (await getLocale()) as Locale;
  try {
    await authService.login(String(form.get('email') || ''), String(form.get('password') || ''));
  } catch (e) {
    if (isDomainError(e)) return { error: e.code };
    throw e;
  }
  const next = safeNext(form.get('next'));
  if (next) nextRedirect(next);
  redirect({ href: '/account', locale });
}

export async function registerAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = (await getLocale()) as Locale;
  try {
    await authService.register({ name: form.get('name'), email: String(form.get('email') || ''), password: form.get('password'), agreed: form.get('agree') === 'on', locale });
  } catch (e) {
    if (isDomainError(e)) return { error: e.code };
    throw e;
  }
  const next = safeNext(form.get('next'));
  if (next) nextRedirect(next);
  redirect({ href: '/account', locale });
}

export async function logoutAction() {
  const locale = (await getLocale()) as Locale;
  await authService.logout();
  redirect({ href: '/', locale });
}
