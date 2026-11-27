import { DomainError } from '@/shared/lib/errors';
import { can, type Permission } from '@/modules/backoffice/domain/permissions';
import { canTransitionLead, LeadInput, nextLeadStatuses, type LeadStatus } from '../domain/leads';
import type { AuditWriter, LeadRepository, StaffActor } from './ports';

/**
 * FR-B2B-05: form "Wyskil cho doanh nghiệp" → `organization_leads`.
 * Khách gửi form (không cần đăng nhập); admin đổi trạng thái NEW → CONTACTED → QUOTED → WON/LOST
 * và mọi lần đổi đều ghi `audit_logs`.
 */
export function makeLeadsService(d: { leads: LeadRepository; audit: AuditWriter }) {
  const assertStaff = (a: StaffActor, p: Permission) => {
    if (!can(a.role, p)) throw new DomainError('FORBIDDEN', `${a.role} thiếu quyền ${p}`);
  };

  return {
    /** Gửi form: validate bằng zod, dữ liệu sai → DomainError để trang hiện thông báo */
    async submit(raw: unknown) {
      const parsed = LeadInput.safeParse(raw);
      if (!parsed.success) throw new DomainError('INVALID_INPUT', parsed.error.issues.map((i) => i.path.join('.')).join(','));
      return d.leads.create(parsed.data);
    },

    async list(a: StaffActor, status?: LeadStatus, limit?: number) {
      assertStaff(a, 'orders.view');
      return d.leads.list(status, limit);
    },

    async detail(a: StaffActor, id: string) {
      assertStaff(a, 'orders.view');
      const lead = await d.leads.findById(id);
      if (!lead) throw new DomainError('NOT_FOUND');
      return { lead, nextStatuses: nextLeadStatuses(lead.status) };
    },

    /** Đổi trạng thái: chỉ theo đúng vòng đời, cập nhật có điều kiện để hai admin không ghi đè nhau */
    async setStatus(a: StaffActor, id: string, to: LeadStatus) {
      assertStaff(a, 'orders.confirm');
      const lead = await d.leads.findById(id);
      if (!lead) throw new DomainError('NOT_FOUND');
      const from = lead.status;
      if (from === to) return false;
      if (!canTransitionLead(from, to)) throw new DomainError('INVALID_LEAD_TRANSITION', `${from} → ${to}`);
      const changed = await d.leads.setStatusIf(id, from, to);
      if (!changed) throw new DomainError('LEAD_CHANGED_ELSEWHERE');
      await d.audit.write(a.id, 'ORG_LEAD_STATUS', 'organization_lead', id, { from, to });
      return true;
    },
  };
}

export type LeadsService = ReturnType<typeof makeLeadsService>;
