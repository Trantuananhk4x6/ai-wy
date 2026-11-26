'use server';
// Server actions quản trị: requireRole (chặn ở trình bày) + service tự kiểm tra quyền (chặn ở nghiệp vụ)
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireRole } from '@/modules/identity';
import { isDomainError } from '@/shared/lib/errors';
import { backofficeService, contentAdmin } from './index';
import type { CouponInput, CourseInput, CourseTextInput, LessonInput, ProductInput, SkillInput, SkillTextInput } from './application/ports';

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

// ================= Khóa học, bài học, combo/Pro, mã giảm giá =================

const num = (f: FormData, k: string) => { const v = str(f, k); return v === '' ? null : Number(v); };
/** Ô datetime-local gửi giờ Việt Nam không kèm múi giờ → gắn +07:00 để máy chủ UTC hiểu đúng */
const date = (f: FormData, k: string) => { const v = str(f, k); if (!v) return null; const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(v) ? v : `${v}:00+07:00`); return Number.isNaN(d.getTime()) ? null : d; };
/** Lỗi nghiệp vụ → quay lại trang kèm ?error=MÃ (không văng lỗi 500) */
async function guard(back: string, fn: () => Promise<string | void>) {
  let to: string | void;
  try { to = await fn(); } catch (e) {
    if (isDomainError(e)) redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(e.code)}`);
    throw e;
  }
  revalidatePath('/', 'layout');
  redirect(to || back);
}

const courseText = (f: FormData, l: string): CourseTextInput => ({
  title: str(f, `${l}.title`), slug: str(f, `${l}.slug`), subtitle: str(f, `${l}.subtitle`), description: str(f, `${l}.description`),
  outcomes: str(f, `${l}.outcomes`).split('\n').map((x) => x.trim()).filter(Boolean),
});

export async function saveCourseAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const id = str(form, 'id') || undefined;
  const input: CourseInput = {
    id, categoryId: str(form, 'categoryId') || null, level: (str(form, 'level') || 'BEGINNER') as CourseInput['level'],
    durationMin: Number(str(form, 'durationMin') || 60), isProLibrary: form.get('isProLibrary') === 'on', includeSkills: form.get('includeSkills') === 'on',
    teaserId: str(form, 'teaserId') || null, status: (str(form, 'status') || 'DRAFT') as CourseInput['status'], priceVnd: Number(str(form, 'priceVnd') || 0),
    skillIds: form.getAll('skillIds').map(String), texts: { vi: courseText(form, 'vi'), en: courseText(form, 'en') },
  };
  await guard(`/admin/courses/${id ?? 'new'}`, async () => `/admin/courses/${await contentAdmin.saveCourse(actor, input)}?saved=1`);
}

export async function saveLessonAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const courseId = str(form, 'courseId');
  const t = (l: string) => ({ title: str(form, `${l}.title`), slug: str(form, `${l}.slug`), content: str(form, `${l}.content`) });
  const input: LessonInput = {
    id: str(form, 'id') || undefined, courseId, sortOrder: Number(str(form, 'sortOrder') || 1), isFreePreview: form.get('isFreePreview') === 'on',
    videoId: str(form, 'videoId') || null, durationSec: Math.round(Number(str(form, 'durationMin') || 10) * 60), texts: { vi: t('vi'), en: t('en') },
  };
  await guard(`/admin/courses/${courseId}`, async () => { await contentAdmin.saveLesson(actor, input); return `/admin/courses/${courseId}?saved=1#lessons`; });
}

export async function deleteLessonAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const courseId = str(form, 'courseId');
  await guard(`/admin/courses/${courseId}`, () => contentAdmin.deleteLesson(actor, str(form, 'id')));
}

export async function saveProductAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const id = str(form, 'id') || undefined;
  const t = (l: string) => ({ name: str(form, `${l}.name`), slug: str(form, `${l}.slug`), description: str(form, `${l}.description`) });
  const input: ProductInput = {
    id, type: str(form, 'type') === 'MEMBERSHIP' ? 'MEMBERSHIP' : 'COMBO', priceVnd: Number(str(form, 'priceVnd') || 0),
    salePriceVnd: num(form, 'salePriceVnd'), saleEndsAt: date(form, 'saleEndsAt'), accessDays: num(form, 'accessDays'),
    isActive: form.get('isActive') === 'on', isFeatured: form.get('isFeatured') === 'on', sortOrder: Number(str(form, 'sortOrder') || 0),
    items: form.getAll('items').map(String).map((v) => { const [type, itemId] = v.split(':'); return { type: type as 'COURSE' | 'SKILL' | 'RESOURCE', id: itemId }; }),
    texts: { vi: t('vi'), en: t('en') },
  };
  await guard(`/admin/products/${id ?? `new?type=${input.type}`}`, async () => `/admin/products/${await contentAdmin.saveProduct(actor, input)}?saved=1`);
}

export async function createCouponAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const kind = str(form, 'kind');
  const value = Number(str(form, 'value') || 0);
  const input: CouponInput = {
    code: str(form, 'code'), percentOff: kind === 'percent' ? value : null, amountOff: kind === 'amount' ? value : null,
    minSubtotalVnd: Number(str(form, 'minSubtotalVnd') || 0), maxUses: num(form, 'maxUses'), onePerUser: form.get('onePerUser') === 'on',
    validFrom: date(form, 'validFrom'), validTo: date(form, 'validTo'), note: str(form, 'note') || null,
  };
  await guard('/admin/coupons', async () => { await contentAdmin.createCoupon(actor, input); return '/admin/coupons?saved=1'; });
}

export async function toggleCouponAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  await guard('/admin/coupons', () => contentAdmin.setCouponActive(actor, str(form, 'id'), str(form, 'active') === '1'));
}
