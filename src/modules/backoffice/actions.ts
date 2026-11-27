'use server';
// Server actions quản trị: requireRole (chặn ở trình bày) + service tự kiểm tra quyền (chặn ở nghiệp vụ)
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireRole } from '@/modules/identity';
import type { Role } from '@/modules/identity/domain/user';
import { isDomainError } from '@/shared/lib/errors';
import { refundService } from '@/modules/commerce';
import type { BundleRule } from '@/modules/catalog/domain/bundle-rule';
import type { PricingRule } from '@/modules/catalog/domain/pricing-rule';
import { apiTokenService, backofficeService, bundleAdmin, contentAdmin } from './index';
import type { CouponInput, CourseInput, CourseTextInput, GrantEntitlementInput, LessonInput, PostInput, PostTextInput, ProductInput, ResourceInput, ResourceTextInput, SkillInput, SkillTextInput } from './application/ports';

export async function confirmOrderAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const note = String(form.get('note') || '');
  if (note.trim().length < 3) return;
  await backofficeService.confirmOrder(actor, String(form.get('orderId')), note);
  revalidatePath('/admin/orders');
}

export async function retryOrderDriveAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const orderId = str(form, 'orderId');
  if (!orderId) return;
  await backofficeService.retryOrderDrive(actor, orderId);
  revalidatePath('/admin/orders');
}

// ---------- Token cho máy gọi vào API ----------

/**
 * Tạo token. Token thô đi về trang qua tham số URL MỘT LẦN rồi thôi — khác với số
 * tài khoản hoàn tiền (lịch sử trình duyệt giữ lại), ở đây chấp nhận được vì token
 * này vốn sẽ được người dùng copy đi dán chỗ khác ngay, và họ thu hồi được một nút.
 */
export async function issueApiTokenAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  try {
    const t = await apiTokenService.issue(actor, {
      name: str(form, 'name'),
      scopes: form.getAll('scopes').map(String),
      days: str(form, 'days'),
    });
    revalidatePath('/admin/api-tokens');
    redirect(`/admin/api-tokens?token=${encodeURIComponent(t.token)}&name=${encodeURIComponent(t.name)}`);
  } catch (e) {
    if (isDomainError(e)) redirect(`/admin/api-tokens?error=${e.code}`);
    throw e;
  }
}

export async function revokeApiTokenAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const id = str(form, 'id');
  if (!id) return;
  try {
    await apiTokenService.revoke(actor, id, str(form, 'reason'));
  } catch (e) {
    if (isDomainError(e)) redirect(`/admin/api-tokens?error=${e.code}`);
    throw e;
  }
  revalidatePath('/admin/api-tokens');
  redirect('/admin/api-tokens?revoked=1');
}

// ---------- Đóng gói combo bằng luật + bậc giá ----------

const list = (f: FormData, k: string) => f.getAll(k).map((v) => String(v).trim()).filter(Boolean);
const vnd = (f: FormData, k: string) => { const v = str(f, k).replace(/[^\d-]/g, ''); return v ? Number(v) : null; };
const vndOr = (f: FormData, k: string, fallback: number) => { const v = vnd(f, k); return v == null ? fallback : v; };

function readRule(f: FormData): BundleRule {
  return {
    mode: (str(f, 'mode') || 'MANUAL') as BundleRule['mode'],
    categoryKeys: list(f, 'categoryKeys'),
    professions: list(f, 'professions'),
    goals: list(f, 'goals'),
    levels: list(f, 'levels') as BundleRule['levels'],
    itemTypes: list(f, 'itemTypes') as BundleRule['itemTypes'],
    includeFree: f.get('includeFree') === 'on',
    // Ô nhập một dòng, phân cách bằng dấu phẩy hoặc khoảng trắng
    excludeProductIds: str(f, 'excludeProductIds').split(/[\s,]+/).filter(Boolean),
    maxItems: vnd(f, 'maxItems'),
    sortBy: (str(f, 'sortBy') || 'PRICE_DESC') as BundleRule['sortBy'],
  };
}

function readPricing(f: FormData): PricingRule {
  return {
    strategy: (str(f, 'strategy') || 'MANUAL') as PricingRule['strategy'],
    discountPercent: vndOr(f, 'discountPercent', 40),
    perItemVnd: vndOr(f, 'perItemVnd', 0),
    roundToVnd: vndOr(f, 'roundToVnd', 10_000),
    floorVnd: vnd(f, 'floorVnd'),
    capVnd: vnd(f, 'capVnd'),
  };
}

const bundleBack = (id: string, q?: Record<string, string>) =>
  `/admin/bundles/${id}${q ? `?${new URLSearchParams(q)}` : ''}`;

export async function saveBundleConfigAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const id = str(form, 'productId');
  if (!id) return;
  try {
    await bundleAdmin.saveConfig(actor, id, readRule(form), readPricing(form));
  } catch (e) {
    if (isDomainError(e)) redirect(bundleBack(id, { error: e.code }));
    throw e;
  }
  revalidatePath('/admin/bundles');
  revalidatePath(`/admin/bundles/${id}`);
  redirect(bundleBack(id, { saved: '1' }));
}

/** Kết tinh luật xuống package_items – đây là chỗ duy nhất quyền người đã mua thay đổi */
export async function syncBundleAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const id = str(form, 'productId');
  if (!id) return;
  try {
    const r = await bundleAdmin.sync(actor, id, { applyPrice: form.get('applyPrice') === 'on' });
    revalidatePath('/admin/bundles');
    revalidatePath(`/admin/bundles/${id}`);
    redirect(bundleBack(id, {
      synced: String(r.count),
      added: String(r.diff.added.length),
      removed: String(r.diff.removed.length),
      ...(r.appliedPriceVnd ? { price: String(r.appliedPriceVnd) } : {}),
    }));
  } catch (e) {
    if (isDomainError(e)) redirect(bundleBack(id, { error: e.code }));
    throw e;
  }
}

/** Đồng bộ mọi combo đang bật luật – dùng sau khi đổi % giảm chung hoặc thêm skill mới */
export async function syncAllBundlesAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const res = await bundleAdmin.syncAll(actor, { applyPrice: form.get('applyPrice') === 'on' });
  revalidatePath('/admin/bundles');
  const failed = res.filter((r) => r.error).length;
  redirect(`/admin/bundles?syncedAll=${res.length}&failed=${failed}`);
}

export async function savePriceTierAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  try {
    await bundleAdmin.savePriceTier(actor, {
      id: str(form, 'id') || undefined,
      key: str(form, 'key'),
      minVnd: vndOr(form, 'minVnd', 0),
      maxVnd: vnd(form, 'maxVnd'),
      sortOrder: vndOr(form, 'sortOrder', 0),
      isActive: form.get('isActive') === 'on',
      texts: {
        vi: { name: str(form, 'nameVi'), audience: str(form, 'audienceVi') },
        en: { name: str(form, 'nameEn'), audience: str(form, 'audienceEn') },
      },
    });
  } catch (e) {
    if (isDomainError(e)) redirect(`/admin/price-tiers?error=${e.code}`);
    throw e;
  }
  revalidatePath('/admin/price-tiers');
  redirect('/admin/price-tiers?saved=1');
}

export async function deletePriceTierAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const id = str(form, 'id');
  if (!id) return;
  try {
    await bundleAdmin.deletePriceTier(actor, id);
  } catch (e) {
    if (isDomainError(e)) redirect(`/admin/price-tiers?error=${e.code}`);
    throw e;
  }
  revalidatePath('/admin/price-tiers');
  redirect('/admin/price-tiers?saved=1');
}

export async function setProductTierAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const productId = str(form, 'productId');
  if (!productId) return;
  await bundleAdmin.setProductTier(actor, productId, str(form, 'tierId') || null);
  revalidatePath(`/admin/bundles/${productId}`);
  redirect(bundleBack(productId, { saved: '1' }));
}

// ---------- Hoàn tiền (UC-16): CSKH tiếp nhận → Admin duyệt/từ chối → kế toán nhập mã giao dịch ----------
// `refundService` tự kiểm `can(role, permission)` và tự ghi audit, nên ở đây chỉ
// cần chặn vai trò và dịch mã lỗi nghiệp vụ ra tham số URL cho trang hiển thị.

const refundBack = (id: string, q?: Record<string, string>) =>
  `/admin/refunds/${id}${q ? `?${new URLSearchParams(q)}` : ''}`;

async function runRefundStep(id: string, step: () => Promise<unknown>) {
  try {
    await step();
  } catch (e) {
    if (isDomainError(e)) redirect(refundBack(id, { error: e.code }));
    throw e;
  }
  revalidatePath('/admin/refunds');
  revalidatePath(`/admin/refunds/${id}`);
  redirect(refundBack(id, { ok: '1' }));
}

export async function startRefundReviewAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const id = str(form, 'id');
  if (!id) return;
  await runRefundStep(id, () => refundService.startReview(actor, id, str(form, 'note')));
}

export async function approveRefundAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const id = str(form, 'id');
  if (!id) return;
  // Bỏ trống "số tiền hoàn" = hoàn đủ; có nhập = hoàn một phần (combo đã dùng dở)
  const raw = str(form, 'approvedVnd');
  const approvedVnd = raw ? Number(raw.replace(/[^\d]/g, '')) : null;
  await runRefundStep(id, () => refundService.approve(actor, id, { approvedVnd, note: str(form, 'note') }));
}

export async function rejectRefundAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const id = str(form, 'id');
  if (!id) return;
  await runRefundStep(id, () => refundService.reject(actor, id, str(form, 'note')));
}

/** Kế toán đã chuyển trả ngoài hệ thống rồi nhập mã giao dịch vào đây */
export async function markRefundedAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const id = str(form, 'id');
  if (!id) return;
  await runRefundStep(id, () => refundService.markRefunded(actor, id, str(form, 'txnRef')));
}

/**
 * Lộ số tài khoản đầy đủ – hành động riêng, người có quyền phải chủ động bấm.
 * Trang quản trị mặc định chỉ hiện 4 số cuối: số đầy đủ không bao giờ được
 * render sẵn trong HTML. `payoutAccount` tự kiểm quyền và tự ghi audit.
 *
 * TRẢ VỀ giá trị cho component gọi, KHÔNG redirect kèm query string: số tài khoản
 * đi qua URL sẽ nằm lại trong history trình duyệt và log máy chủ – đúng thứ mà
 * việc mã hóa rồi xóa `bank_account_enc` đang cố tránh.
 */
export async function revealRefundAccountAction(id: string): Promise<
  { ok: true; bankAccount: string; bankName: string | null } | { ok: false; error: string }
> {
  const actor = await requireRole('ADMIN');
  if (!id.trim()) return { ok: false, error: 'NOT_FOUND' };
  try {
    const { bankAccount, bankName } = await refundService.payoutAccount(actor, id);
    return { ok: true, bankAccount, bankName };
  } catch (e) {
    if (isDomainError(e)) return { ok: false, error: e.code };
    throw e;
  }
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
  const id = str(form, 'id') || undefined;
  const input: SkillInput = {
    id,
    categoryId: str(form, 'categoryId') || null,
    level: (str(form, 'level') || 'BEGINNER') as SkillInput['level'],
    estMinutes: Number(str(form, 'estMinutes') || 10),
    accessMode: (str(form, 'accessMode') || 'PAID') as SkillInput['accessMode'],
    isProLibrary: form.get('isProLibrary') === 'on',
    aiTools: str(form, 'aiTools').split(',').map((x) => x.trim()).filter(Boolean),
    goals: form.getAll('goals').map(String),
    status: (str(form, 'status') || 'DRAFT') as SkillInput['status'],
    videoId: str(form, 'videoId') || null,
    teaserId: str(form, 'teaserId') || null,
    driveUrl: str(form, 'driveUrl') || null,
    driveFileId: str(form, 'driveFileId') || null,
    driveFileName: str(form, 'driveFileName') || null,
    priceVnd: Number(str(form, 'priceVnd') || 0),
    texts: { vi: text(form, 'vi'), en: text(form, 'en') },
  };
  await guard(`/admin/skills/${id ?? 'new'}`, async () => `/admin/skills/${await backofficeService.saveSkill(actor, input)}?saved=1`);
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
    teaserId: str(form, 'teaserId') || null,
    driveUrl: str(form, 'driveUrl') || null,
    driveFileId: str(form, 'driveFileId') || null,
    driveFileName: str(form, 'driveFileName') || null,
    status: (str(form, 'status') || 'DRAFT') as CourseInput['status'], priceVnd: Number(str(form, 'priceVnd') || 0),
    skillIds: form.getAll('skillIds').map(String), texts: { vi: courseText(form, 'vi'), en: courseText(form, 'en') },
  };
  await guard(`/admin/courses/${id ?? 'new'}`, async () => `/admin/courses/${await contentAdmin.saveCourse(actor, input)}?saved=1`);
}

const resourceText = (f: FormData, l: string): ResourceTextInput => ({
  title: str(f, `${l}.title`), slug: str(f, `${l}.slug`), description: str(f, `${l}.description`), setupGuide: str(f, `${l}.setupGuide`),
});

export async function saveResourceAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const id = str(form, 'id') || undefined;
  const input: ResourceInput = {
    id,
    kind: str(form, 'kind') || 'REPO',
    repoUrl: str(form, 'repoUrl') || null,
    license: str(form, 'license') || null,
    isProLibrary: form.get('isProLibrary') === 'on',
    status: (str(form, 'status') || 'DRAFT') as ResourceInput['status'],
    priceVnd: Number(str(form, 'priceVnd') || 0),
    driveUrl: str(form, 'driveUrl') || null,
    driveFileId: str(form, 'driveFileId') || null,
    driveFileName: str(form, 'driveFileName') || null,
    texts: { vi: resourceText(form, 'vi'), en: resourceText(form, 'en') },
  };
  await guard(`/admin/resources/${id ?? 'new'}`, async () => `/admin/resources/${await contentAdmin.saveResource(actor, input)}?saved=1`);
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

const postText = (f: FormData, l: string): PostTextInput => ({
  title: str(f, `${l}.title`),
  slug: str(f, `${l}.slug`),
  excerpt: str(f, `${l}.excerpt`),
  content: str(f, `${l}.content`),
  metaTitle: str(f, `${l}.metaTitle`) || null,
  metaDesc: str(f, `${l}.metaDesc`) || null,
});

export async function savePostAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const id = str(form, 'id') || undefined;
  const input: PostInput = {
    id,
    categoryId: str(form, 'categoryId') || null,
    goal: str(form, 'goal') || null,
    coverUrl: str(form, 'coverUrl') || null,
    tags: str(form, 'tags').split(',').map((x) => x.trim()).filter(Boolean),
    readingMin: Math.max(1, Number(str(form, 'readingMin') || 5)),
    isFeatured: form.get('isFeatured') === 'on',
    relatedSkillId: str(form, 'relatedSkillId') || null,
    status: (str(form, 'status') || 'DRAFT') as PostInput['status'],
    texts: { vi: postText(form, 'vi'), en: postText(form, 'en') },
  };
  await guard(`/admin/posts/${id ?? 'new'}`, async () => `/admin/posts/${await contentAdmin.savePost(actor, input)}?saved=1`);
}

export async function deletePostAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const id = str(form, 'id');
  await guard(`/admin/posts/${id}`, async () => {
    await contentAdmin.deletePost(actor, id);
    return '/admin/posts?saved=1';
  });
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

export async function refundOrderAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const orderId = str(form, 'orderId');
  const note = str(form, 'note');
  await guard('/admin/orders', async () => {
    await backofficeService.refundOrder(actor, orderId, note);
    return '/admin/orders?saved=1';
  });
}

const VALID_ROLES: Role[] = ['MEMBER', 'EDITOR', 'SUPPORT', 'ADMIN'];

export async function updateUserRoleAction(form: FormData) {
  const actor = await requireRole('ADMIN');
  const userId = str(form, 'userId');
  const role = str(form, 'role') as Role;
  if (!userId || !VALID_ROLES.includes(role)) return;
  await guard('/admin/users', async () => {
    await backofficeService.updateUserRole(actor, userId, role);
    return '/admin/users?saved=1';
  });
}

const VALID_RESOURCE_TYPES: GrantEntitlementInput['resourceType'][] = ['COURSE', 'SKILL', 'RESOURCE', 'MEMBERSHIP'];

export async function grantEntitlementAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const userId = str(form, 'userId');
  const target = str(form, 'target');
  const sep = target.indexOf(':');
  const resourceType = (sep > 0 ? target.slice(0, sep) : target) as GrantEntitlementInput['resourceType'];
  const resourceId = sep > 0 ? target.slice(sep + 1) : 'PRO';
  const days = num(form, 'days');
  const note = str(form, 'note');
  if (!userId || !resourceId || !VALID_RESOURCE_TYPES.includes(resourceType)) return;
  const expiresAt = days != null && days > 0 ? new Date(Date.now() + days * 86_400_000) : null;
  await guard('/admin/users', async () => {
    await backofficeService.grantEntitlement(actor, { userId, resourceType, resourceId, expiresAt, note });
    return '/admin/users?saved=1';
  });
}

export async function revokeEntitlementAction(form: FormData) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const entitlementId = str(form, 'entitlementId');
  const note = str(form, 'note');
  if (!entitlementId) return;
  await guard('/admin/users', async () => {
    await backofficeService.revokeEntitlement(actor, entitlementId, note);
    return '/admin/users?saved=1';
  });
}
