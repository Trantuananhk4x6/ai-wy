'use server';
// Tầng trình bày (server actions): đọc form → gọi use case → trả mã lỗi để trang dịch. Không chứa nghiệp vụ.
import { revalidatePath } from 'next/cache';
import { getLocale } from 'next-intl/server';
import { isDomainError } from '@/shared/lib/errors';
import { getCurrentUser } from '@/modules/identity';
import { referralService } from './index';

export type ReferralFormState = { error?: string; ok?: boolean; skillId?: string } | undefined;

/** Lấy (tạo nếu chưa có) mã giới thiệu của người đang đăng nhập – dùng cho nút "Lấy mã của tôi" */
export async function myReferralCodeAction(): Promise<{ code?: string; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: 'UNAUTHENTICATED' };
  try {
    return { code: (await referralService.myCode(user.id)).code };
  } catch (e) {
    if (isDomainError(e)) return { error: e.code };
    throw e;
  }
}

/** Người giới thiệu chọn skill ≤ 49.000đ để nhận thưởng */
export async function claimReferralSkillAction(_: ReferralFormState, form: FormData): Promise<ReferralFormState> {
  const user = await getCurrentUser();
  if (!user) return { error: 'UNAUTHENTICATED' };
  const skillId = String(form.get('skillId') || '');
  try {
    await referralService.claimSkillReward(user.id, String(form.get('rewardId') || ''), skillId);
  } catch (e) {
    if (isDomainError(e)) return { error: e.code };
    throw e;
  }
  const locale = await getLocale();
  revalidatePath(`/${locale}/account`, 'page');
  return { ok: true, skillId };
}
