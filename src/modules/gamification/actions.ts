'use server';
// Server actions của trò chơi hóa. Luôn lấy người dùng từ phiên, KHÔNG tin userId từ form.
import { getLocale } from 'next-intl/server';
import { getCurrentUser } from '@/modules/identity';
import { redirect } from '@/shared/i18n/navigation';
import { isDomainError } from '@/shared/lib/errors';
import type { Locale } from '@/shared/i18n/routing';
import { gamificationService } from './index';

const back = (locale: Locale, query: Record<string, string> = {}) =>
  redirect({ href: { pathname: '/achievements', query }, locale });

/** FR-GAM-04: người dùng tự bật/tắt hồ sơ công khai và chọn đường dẫn */
export async function setPublicProfileAction(form: FormData) {
  const locale = (await getLocale()) as Locale;
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/login', locale });

  const slug = String(form.get('slug') ?? '').trim();
  try {
    await gamificationService.setPublicProfile(user.id, {
      enabled: form.get('enabled') === 'on',
      // Bỏ trống = giữ đường dẫn đang có, không coi là muốn xóa
      slug: slug || undefined,
    });
  } catch (e) {
    if (isDomainError(e)) return back(locale, { error: e.code });
    throw e;
  }
  back(locale, { saved: 'profile' });
}

/** FR-GAM-06: đổi XP lấy mã giảm giá. Service trừ XP bằng cập nhật có điều kiện nên bấm 2 lần không ra 2 mã. */
export async function redeemXpAction() {
  const locale = (await getLocale()) as Locale;
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/login', locale });

  let code: string;
  let percentOff: number;
  try {
    const r = await gamificationService.redeemXpForCoupon(user.id);
    code = r.code;
    percentOff = r.percentOff;
  } catch (e) {
    if (isDomainError(e)) return back(locale, { error: e.code });
    throw e;
  }
  back(locale, { redeemed: code, percent: String(percentOff) });
}
