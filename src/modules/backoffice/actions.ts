'use server';
// Server actions quản trị: requireRole (chặn ở trình bày) + service tự kiểm tra quyền (chặn ở nghiệp vụ)
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireRole } from '@/modules/identity';
import { backofficeService } from './index';
import type { SkillInput, SkillTextInput } from './application/ports';

export async function confirmOrderAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const note = String(form.get('note') || '');
  if (note.trim().length < 3) return;
  await backofficeService.confirmOrder(actor, String(form.get('orderId')), note);
  revalidatePath('/admin/orders');
}

export async function assignPaymentAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  await backofficeService.assignPayment(actor, String(form.get('paymentId')), String(form.get('code') || '').trim().toUpperCase());
  revalidatePath('/admin/payments');
}

export async function dismissPaymentAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  await backofficeService.dismissPayment(actor, String(form.get('paymentId')));
  revalidatePath('/admin/payments');
}

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const text = (f: FormData, l: string): SkillTextInput => ({
  title: str(f, `${l}.title`), slug: str(f, `${l}.slug`), summary: str(f, `${l}.summary`), problem: str(f, `${l}.problem`),
  audience: str(f, `${l}.audience`), prerequisites: str(f, `${l}.prerequisites`), promptBody: str(f, `${l}.promptBody`),
  exampleOutput: str(f, `${l}.exampleOutput`), whenNotToUseAI: str(f, `${l}.whenNotToUseAI`),
  metaTitle: str(f, `${l}.metaTitle`) || null, metaDesc: str(f, `${l}.metaDesc`) || null,
});

export async function saveSkillAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const input: SkillInput = {
    id: str(form, 'id') || undefined,
    categoryId: str(form, 'categoryId') || null,
    level: (str(form, 'level') || 'BEGINNER') as SkillInput['level'],
    estMinutes: Number(str(form, 'estMinutes') || 10),
    accessMode: (str(form, 'accessMode') || 'PAID') as SkillInput['accessMode'],
    isProLibrary: form.get('isProLibrary') === 'on',
    aiTools: str(form, 'aiTools').split(',').map((x) => x.trim()).filter(Boolean),
    status: (str(form, 'status') || 'DRAFT') as SkillInput['status'],
    videoId: str(form, 'videoId') || null,
    teaserId: str(form, 'teaserId') || null,
    priceVnd: Number(str(form, 'priceVnd') || 0),
    texts: { vi: text(form, 'vi'), en: text(form, 'en') },
  };
  await backofficeService.saveSkill(actor, input);
  revalidatePath('/', 'layout');
  redirect('/admin/skills');
}
