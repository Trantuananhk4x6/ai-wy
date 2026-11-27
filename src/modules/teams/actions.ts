'use server';
// Server actions của module teams: đọc form → gọi use case → trả mã lỗi. Không chứa nghiệp vụ.
import { revalidatePath } from 'next/cache';
import { getLocale } from 'next-intl/server';
import { getCurrentUser, requireRole } from '@/modules/identity';
import { isDomainError } from '@/shared/lib/errors';
import { localizedPath } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';
import { leadsService, teamsService, withBom } from './index';
import type { InviteResult } from './application/teams.service';
import type { LeadStatus } from './domain/leads';

export type FormState = { error?: string; ok?: boolean } | undefined;
export type InviteState = { error?: string; results?: InviteResult[]; seatsLeft?: number; mailed?: number } | undefined;
export type AcceptState = { error?: string; organizationName?: string } | undefined;
/** Báo cáo CSV trả về dạng chuỗi; trình duyệt tự dựng tệp để tải (không cần route riêng) */
export type CsvState = { error?: string; csv?: string; filename?: string };

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const fail = (e: unknown) => {
  if (isDomainError(e)) return { error: e.code };
  throw e;
};

/** Làm mới dữ liệu trang bảng điều khiển tổ chức sau khi mời / thu hồi ghế */
async function revalidateTeam(organizationId: string) {
  if (!organizationId) return;
  const locale = (await getLocale()) as Locale;
  revalidatePath(localizedPath(locale, { pathname: '/teams/[orgId]', params: { orgId: organizationId } }));
}

const isoDay = () => new Date().toISOString().slice(0, 10);

/** FR-B2B-05: form "Wyskil cho doanh nghiệp" (khách chưa đăng nhập cũng gửi được) */
export async function submitLeadAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = await getLocale();
  try {
    await leadsService.submit({
      companyName: str(form, 'companyName'),
      contactName: str(form, 'contactName'),
      email: str(form, 'email'),
      phone: str(form, 'phone') || null,
      seats: str(form, 'seats') || null,
      note: str(form, 'note') || null,
      locale,
    });
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** FR-B2B-02: mời nhân viên bằng email (dán được nhiều email một lần) */
export async function inviteMembersAction(_: InviteState, form: FormData): Promise<InviteState> {
  const user = await getCurrentUser();
  if (!user) return { error: 'UNAUTHENTICATED' };
  const locale = await getLocale();
  const organizationId = str(form, 'organizationId');
  try {
    const res = await teamsService.inviteMembers(user, organizationId, str(form, 'emails'), str(form, 'role') || 'MEMBER', locale);
    await revalidateTeam(organizationId);
    return res;
  } catch (e) { return fail(e); }
}

/** UC-18: nhân viên bấm link trong email mời → nhận ghế */
export async function acceptInviteAction(_: AcceptState, form: FormData): Promise<AcceptState> {
  const user = await getCurrentUser();
  if (!user) return { error: 'UNAUTHENTICATED' };
  try {
    const res = await teamsService.acceptInvite(user, str(form, 'token'));
    return { organizationName: res.organizationName };
  } catch (e) { return fail(e); }
}

/** Thu hồi ghế của một thành viên (ghế trống cấp lại cho người khác) */
export async function revokeSeatAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: 'UNAUTHENTICATED' };
  try {
    await teamsService.revokeSeat(user, str(form, 'organizationId'), str(form, 'memberId'), str(form, 'note'));
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** FR-B2B-01: admin Wyskil tạo tổ chức */
export async function createOrganizationAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireRole('ADMIN');
  try {
    await teamsService.createOrganization(actor, {
      name: str(form, 'name'),
      ownerEmail: str(form, 'ownerEmail'),
      seatsTotal: str(form, 'seatsTotal'),
      taxCode: str(form, 'taxCode') || null,
      address: str(form, 'address') || null,
      invoiceEmail: str(form, 'invoiceEmail') || null,
      contactPhone: str(form, 'contactPhone') || null,
      note: str(form, 'note') || null,
    });
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Sửa tổ chức / số ghế đã mua */
export async function updateOrganizationAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireRole('ADMIN');
  const patch: Parameters<typeof teamsService.updateOrganization>[2] = {};
  if (form.has('name')) patch.name = str(form, 'name');
  if (form.has('seatsTotal')) patch.seatsTotal = str(form, 'seatsTotal');
  if (form.has('taxCode')) patch.taxCode = str(form, 'taxCode') || null;
  if (form.has('address')) patch.address = str(form, 'address') || null;
  if (form.has('invoiceEmail')) patch.invoiceEmail = str(form, 'invoiceEmail') || null;
  if (form.has('contactPhone')) patch.contactPhone = str(form, 'contactPhone') || null;
  if (form.has('note')) patch.note = str(form, 'note') || null;
  if (form.has('status')) patch.status = str(form, 'status') as 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
  try {
    await teamsService.updateOrganization(actor, str(form, 'organizationId'), patch);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** FR-B2B-05: admin đổi trạng thái khách doanh nghiệp (ghi audit trong service) */
export async function updateLeadStatusAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  try {
    await leadsService.setStatus(actor, str(form, 'leadId'), str(form, 'status') as LeadStatus);
    return { ok: true };
  } catch (e) { return fail(e); }
}
