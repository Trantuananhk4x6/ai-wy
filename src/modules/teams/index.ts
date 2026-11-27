// Composition root của module teams (Doanh nghiệp / Nhóm). Tầng trình bày chỉ import từ đây.
import 'server-only';
import { getDb, transaction } from '@/shared/db/client';
import { resendMailer } from '@/shared/infrastructure/mailer';
import { siteUrl } from '@/shared/lib/seo';
import { makeTeamsService } from './application/teams.service';
import { makeLeadsService } from './application/leads.service';
import type { TeamsUow } from './application/ports';
import {
  makeAuditWriter, makeB2bBillingReader, makeOrganizationRepository,
  makeTeamProgressReader, makeTeamsTxRepos,
} from './infrastructure/organization.repository';
import { makeLeadRepository } from './infrastructure/lead.repository';
import { inviteTokens } from './infrastructure/invite-token';

const audit = makeAuditWriter(getDb);

/**
 * Unit of Work: mời / nhận lời mời / thu hồi ghế ghi `organization_members` và
 * `entitlements` trong CÙNG một transaction (xem mẫu `payments/index.ts`).
 */
const teamsUow: TeamsUow = (fn) => transaction((tx) => fn(makeTeamsTxRepos(() => Promise.resolve(tx))));

/**
 * Đường dẫn nhận lời mời. CHƯA có trong `shared/i18n/routing.ts` nên dựng tay ở đây;
 * khi thêm pathname `/teams/invite/[token]` thì đổi sang `localizedPath` (xem báo cáo).
 */
const INVITE_PATH: Record<'vi' | 'en', string> = { vi: '/nhom/loi-moi', en: '/teams/invite' };
const inviteUrl = (locale: string, token: string) => {
  const l = locale === 'en' ? 'en' : 'vi';
  return `${siteUrl()}/${l}${INVITE_PATH[l]}/${encodeURIComponent(token)}`;
};

export const teamsService = makeTeamsService({
  repo: makeOrganizationRepository(getDb),
  progress: makeTeamProgressReader(getDb),
  billing: makeB2bBillingReader(getDb),
  audit,
  tokens: inviteTokens,
  mailer: resendMailer,
  urls: { accept: inviteUrl },
  uow: teamsUow,
});

export const leadsService = makeLeadsService({ leads: makeLeadRepository(getDb), audit });

export type { CreateOrgCommand, InviteResult } from './application/teams.service';
export type {
  MemberAdminRow, MyTeamRow, OrganizationAdminRow, OrganizationRecord, LeadRecord,
} from './application/ports';
export type { OrgRole, OrgStatus, OrgMemberStatus } from './domain/org-member';
export type { LeadStatus } from './domain/leads';
export type { TeamProgressRow, B2bOrderRow } from './domain/reports';
export { withBom } from './domain/reports';
