'use server';
// Tầng trình bày (server actions): đọc form → gọi use case → điều hướng. Không chứa nghiệp vụ.
import { revalidatePath } from 'next/cache';
import { getLocale } from 'next-intl/server';
import { redirect as nextRedirect } from 'next/navigation';
import { redirect } from '@/shared/i18n/navigation';
import { isDomainError } from '@/shared/lib/errors';
import type { Locale } from '@/shared/i18n/routing';
import { authService, getCurrentUser } from './index';

export type FormState = { error?: string; ok?: boolean } | undefined;
export type ProfileActionState = { ok: true } | { error: string } | null;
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
    // `ref` là mã giới thiệu đến từ link mời `/register?ref=MA` (FR-GRW-01).
    // Use case tự bỏ qua mã sai/trùng nên đăng ký không bao giờ hỏng vì chuyện giới thiệu.
    await authService.register({
      name: form.get('name'), email: String(form.get('email') || ''), password: form.get('password'),
      agreed: form.get('agree') === 'on', locale, referralCode: form.get('ref'),
    });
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

export async function updateProfileAction(_: ProfileActionState, form: FormData): Promise<ProfileActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: 'UNAUTHENTICATED' };
  try {
    await authService.updateProfile(user.id, {
      name: String(form.get('name') ?? ''),
      profession: form.get('profession') != null ? String(form.get('profession')) : null,
    });
    revalidatePath('/[locale]/account', 'page');
    return { ok: true };
  } catch (e) {
    if (isDomainError(e)) return { error: e.code };
    throw e;
  }
}

export async function changePasswordAction(_: ProfileActionState, form: FormData): Promise<ProfileActionState> {
  const user = await getCurrentUser();
  if (!user) return { error: 'UNAUTHENTICATED' };
  try {
    await authService.changePassword(
      user.id,
      String(form.get('currentPassword') ?? ''),
      String(form.get('newPassword') ?? ''),
    );
    return { ok: true };
  } catch (e) {
    if (isDomainError(e)) return { error: e.code };
    throw e;
  }
}
