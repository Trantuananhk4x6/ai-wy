'use server';
// Server actions của payments cho trang quản trị.
// Hai lớp chặn: `requireRole` ở tầng trình bày + `can(role, permission)` cho thao tác.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireRole } from '@/modules/identity';
import { can } from '@/modules/backoffice/domain/permissions';
import { env } from '@/shared/config/env';
import { paymentJobs } from './index';

const BACK = '/admin/reconciliation';

/**
 * Đã cấu hình token API SePay chưa – trang quản trị hỏi trước khi vẽ nút "Chạy ngay".
 * Thiếu token thì hiện cảnh báo, không để người dùng bấm rồi nhận một lần chạy FAILED.
 */
export async function sepayApiConfigured(): Promise<boolean> {
  await requireRole('ADMIN', 'SUPPORT');
  return env().SEPAY_API_TOKEN.trim().length > 0;
}

/**
 * FR-COM-14: chạy đối soát ngay, không chờ cron 20 phút.
 * Nghiệp vụ nằm trong `paymentJobs.reconcileSepay` – nó tự ghi một dòng
 * `reconciliation_runs` và tự bắt lỗi (status FAILED), nên action này không
 * bao giờ làm trang văng 500.
 */
export async function runSepayReconciliationAction() {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  if (!can(actor.role, 'payments.assign')) redirect(`${BACK}?error=FORBIDDEN`);
  if (!env().SEPAY_API_TOKEN.trim()) redirect(`${BACK}?error=SEPAY_API_TOKEN_MISSING`);

  const r = await paymentJobs.reconcileSepay();
  revalidatePath(BACK);
  redirect(`${BACK}?run=${r.status}&fetched=${r.fetched}&matched=${r.matched}&unmatched=${r.unmatched}`);
}
