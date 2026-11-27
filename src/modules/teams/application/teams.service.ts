import { DomainError } from '@/shared/lib/errors';
import { can, type Permission } from '@/modules/backoffice/domain/permissions';
import {
  canManageMembers, canRevokeMember, canViewTeamBoard, isInvitableRole, isOrgOperational,
  isPlausibleEmail, normalizeOrgEmail, parseEmailList, type MembershipLite, type OrgRole,
} from '../domain/org-member';
import { checkInvite, inviteExpiry, inviteOutcome, isTokenShape, type InviteOutcome } from '../domain/invite';
import { hasFreeSeat, normalizeSeatsTotal, pickSeatPlan, remainingSeats, seatExpiry } from '../domain/seats';
import { b2bOrdersCsv, buildTeamProgress, teamProgressCsv, type TeamProgressRow } from '../domain/reports';
import { inviteEmail } from '../domain/emails';
import type {
  AuditWriter, B2bBillingReader, InviteTokens, InviteUrls, MailSender, OrganizationRepository,
  StaffActor, TeamProgressReader, TeamsUow, UpdateOrganizationInput, UserActor,
} from './ports';

export interface CreateOrgCommand {
  name: string;
  ownerEmail: string;
  seatsTotal: unknown;
  taxCode?: string | null;
  address?: string | null;
  invoiceEmail?: string | null;
  contactPhone?: string | null;
  note?: string | null;
}

/** Sửa tổ chức: `seatsTotal` nhận chuỗi từ form, được chuẩn hóa trong use case */
export type UpdateOrgCommand = Omit<UpdateOrganizationInput, 'seatsTotal'> & { seatsTotal?: unknown };

export type InviteResult = { email: string; outcome: InviteOutcome | 'INVALID_EMAIL' };

interface Deps {
  repo: OrganizationRepository;
  progress: TeamProgressReader;
  billing: B2bBillingReader;
  audit: AuditWriter;
  tokens: InviteTokens;
  mailer: MailSender;
  urls: InviteUrls;
  uow: TeamsUow;
  now?: () => Date;
}

/**
 * Use case Doanh nghiệp / Nhóm (FR-B2B-01, 02, 03, 06 – UC-18).
 *
 * - Thao tác của nhân sự Wyskil: tự kiểm quyền bằng `can(role, permission)` + ghi `audit_logs`.
 * - Thao tác trong tổ chức: kiểm quyền theo `organization_members` của ĐÚNG tổ chức đó,
 *   nên người của tổ chức A không đọc/sửa được dữ liệu tổ chức B.
 * - Ghế: không có cột đếm; số ghế đã dùng = số entitlements còn hiệu lực của tổ chức.
 * - Chống vượt ghế: CHÈN CÓ ĐIỀU KIỆN so với `seats_total` trong cùng transaction (`claimSeat`).
 */
export function makeTeamsService(d: Deps) {
  const now = () => d.now?.() ?? new Date();
  const assertStaff = (a: StaffActor, p: Permission) => {
    if (!can(a.role, p)) throw new DomainError('FORBIDDEN', `${a.role} thiếu quyền ${p}`);
  };
  /** Quyền trong tổ chức: luôn đọc membership theo (organizationId, userId) */
  const assertManager = (m: MembershipLite | null) => {
    if (!m) throw new DomainError('NOT_ORG_MEMBER');
    if (!canManageMembers(m)) throw new DomainError('FORBIDDEN');
    return m;
  };

  async function requireBoardAccess(actor: UserActor, organizationId: string) {
    const m = await d.repo.membership(organizationId, actor.id);
    if (!m) throw new DomainError('NOT_ORG_MEMBER');
    if (!canViewTeamBoard(m)) throw new DomainError('FORBIDDEN');
    return m;
  }

  /** Chỉ tên + tiến độ (không email). Gom bằng 3 truy vấn cố định, không lặp theo số thành viên. */
  async function teamProgress(actor: UserActor, organizationId: string, locale = 'vi'): Promise<TeamProgressRow[]> {
    await requireBoardAccess(actor, organizationId);
    const members = await d.progress.activeMembers(organizationId);
    if (!members.length) return [];
    const events = await d.progress.progressForUsers(members.map((m) => m.userId));
    const courseIds = [...new Set(events.map((e) => e.courseId))];
    const lessons = courseIds.length ? await d.progress.lessonsOfCourses(courseIds, locale) : [];
    return buildTeamProgress(members, events, lessons);
  }

  return {
    // ---------- FR-B2B-01: Wyskil tạo và sửa tổ chức ----------

    /** Admin Wyskil tạo tổ chức và gắn người quản trị làm OWNER (cùng một transaction) */
    async createOrganization(a: StaffActor, cmd: CreateOrgCommand) {
      assertStaff(a, 'pricing.edit');
      const name = cmd.name.trim();
      if (name.length < 2) throw new DomainError('ORG_NAME_REQUIRED');
      const seatsTotal = normalizeSeatsTotal(cmd.seatsTotal);
      if (seatsTotal === null) throw new DomainError('INVALID_SEATS');
      const taxCode = cmd.taxCode?.trim() || null;
      if (taxCode && await d.repo.existsByTaxCode(taxCode)) throw new DomainError('TAX_CODE_EXISTS');

      const ownerEmail = normalizeOrgEmail(cmd.ownerEmail);
      if (!isPlausibleEmail(ownerEmail)) throw new DomainError('INVALID_EMAIL');
      const ownerUserId = await d.repo.userIdByEmail(ownerEmail);
      if (!ownerUserId) throw new DomainError('OWNER_NOT_FOUND');

      const at = now();
      const id = await d.uow((r) => r.createOrganization({
        name, taxCode, address: cmd.address?.trim() || null,
        invoiceEmail: cmd.invoiceEmail ? normalizeOrgEmail(cmd.invoiceEmail) : null,
        contactPhone: cmd.contactPhone?.trim() || null,
        ownerUserId, ownerEmail, seatsTotal, note: cmd.note?.trim() || null, now: at,
      }));
      await d.audit.write(a.id, 'ORG_CREATE', 'organization', id, { name, seatsTotal, ownerEmail });
      return id;
    },

    /** Sửa thông tin tổ chức / số ghế đã mua. Không hạ số ghế xuống dưới số ghế đang dùng. */
    async updateOrganization(a: StaffActor, organizationId: string, patch: UpdateOrgCommand) {
      assertStaff(a, 'pricing.edit');
      const org = await d.repo.findById(organizationId);
      if (!org) throw new DomainError('NOT_FOUND');

      const clean: UpdateOrganizationInput = {};
      if (patch.name !== undefined) {
        const name = String(patch.name).trim();
        if (name.length < 2) throw new DomainError('ORG_NAME_REQUIRED');
        clean.name = name;
      }
      if (patch.seatsTotal !== undefined) {
        const seats = normalizeSeatsTotal(patch.seatsTotal);
        if (seats === null) throw new DomainError('INVALID_SEATS');
        const used = await d.repo.seatsUsed(organizationId);
        if (seats < used) throw new DomainError('SEATS_BELOW_USED', `Đang dùng ${used} ghế`);
        clean.seatsTotal = seats;
      }
      if (patch.taxCode !== undefined) clean.taxCode = patch.taxCode?.trim() || null;
      if (patch.address !== undefined) clean.address = patch.address?.trim() || null;
      if (patch.contactPhone !== undefined) clean.contactPhone = patch.contactPhone?.trim() || null;
      if (patch.invoiceEmail !== undefined) clean.invoiceEmail = patch.invoiceEmail ? normalizeOrgEmail(patch.invoiceEmail) : null;
      if (patch.note !== undefined) clean.note = patch.note?.trim() || null;
      if (patch.status !== undefined) clean.status = patch.status;

      await d.repo.update(organizationId, clean);
      await d.audit.write(a.id, 'ORG_UPDATE', 'organization', organizationId, clean);
    },

    async organizations(a: StaffActor, limit?: number) {
      assertStaff(a, 'orders.view');
      return d.repo.list(limit);
    },

    // ---------- Phạm vi tổ chức ----------

    /** Tổ chức mà người dùng đang đăng nhập thuộc về (không cần quyền đặc biệt) */
    myTeams(userId: string) {
      return d.repo.myTeams(userId);
    },

    /** Trang quản trị tổ chức: ghế, danh sách thành viên (email chỉ hiện trong phạm vi này) */
    async overview(actor: UserActor, organizationId: string) {
      const me = await requireBoardAccess(actor, organizationId);
      const [org, seatsUsed, members] = await Promise.all([
        d.repo.findById(organizationId),
        d.repo.seatsUsed(organizationId),
        d.repo.members(organizationId),
      ]);
      if (!org) throw new DomainError('NOT_FOUND');
      const usage = { seatsTotal: org.seatsTotal, seatsUsed };
      return { organization: org, myRole: me.role, members, ...usage, seatsLeft: remainingSeats(usage), canInvite: hasFreeSeat(usage) };
    },

    async seatUsage(actor: UserActor, organizationId: string) {
      const me = await d.repo.membership(organizationId, actor.id);
      if (!me) throw new DomainError('NOT_ORG_MEMBER');
      const org = await d.repo.findById(organizationId);
      if (!org) throw new DomainError('NOT_FOUND');
      const usage = { seatsTotal: org.seatsTotal, seatsUsed: await d.repo.seatsUsed(organizationId) };
      return { ...usage, seatsLeft: remainingSeats(usage) };
    },

    // ---------- FR-B2B-02: mời nhân viên ----------

    /**
     * Mời bằng email. Mời trùng không gây lỗi: đang INVITED → gửi lại token mới,
     * đã ACTIVE → bỏ qua (ALREADY_MEMBER). Email gửi SAU khi transaction commit.
     */
    async inviteMembers(actor: UserActor, organizationId: string, emailsRaw: string | string[], roleRaw = 'MEMBER', locale = 'vi') {
      const role: string = roleRaw;
      if (!isInvitableRole(role)) throw new DomainError('INVALID_ROLE');
      const emails = Array.isArray(emailsRaw) ? parseEmailList(emailsRaw.join(',')) : parseEmailList(emailsRaw);
      if (!emails.length) throw new DomainError('NO_EMAILS');

      const at = now();
      const expiresAt = inviteExpiry(at);
      const { results, pending, organizationName, seatsLeft } = await d.uow(async (r) => {
        const org = await r.findOrganization(organizationId);
        if (!org) throw new DomainError('NOT_FOUND');
        assertManager(await r.membership(organizationId, actor.id));
        if (!isOrgOperational(org.status)) throw new DomainError('ORG_INACTIVE');

        const out: InviteResult[] = [];
        const toMail: { email: string; token: string }[] = [];
        for (const email of emails) {
          if (!isPlausibleEmail(email)) { out.push({ email, outcome: 'INVALID_EMAIL' }); continue; }
          const existing = await r.findMemberByEmail(organizationId, email);
          const outcome = inviteOutcome(existing);
          if (outcome === 'ALREADY_MEMBER') { out.push({ email, outcome }); continue; }
          const { token, hash } = d.tokens.create();
          await r.upsertInvite({ organizationId, email, role: role as OrgRole, tokenHash: hash, expiresAt, invitedBy: actor.id, now: at });
          out.push({ email, outcome });
          toMail.push({ email, token });
        }
        const used = await r.seatsUsed(organizationId);
        return { results: out, pending: toMail, organizationName: org.name, seatsLeft: remainingSeats({ seatsTotal: org.seatsTotal, seatsUsed: used }) };
      });

      // Gọi mạng ngoài transaction; lỗi gửi email không làm hỏng lời mời đã lưu
      let mailed = 0;
      for (const p of pending) {
        const mail = inviteEmail({ organizationName, inviterName: actor.name, inviteUrl: d.urls.accept(locale, p.token), expiresAt, locale });
        if (await d.mailer.send({ to: p.email, ...mail }).catch(() => false)) mailed++;
      }
      if (pending.length) {
        await d.audit.write(actor.id, 'ORG_MEMBER_INVITE', 'organization', organizationId, { emails: pending.map((p) => p.email), role, mailed });
      }
      return { results, seatsLeft, mailed };
    },

    /**
     * Nhận lời mời (UC-18): INVITED → ACTIVE, gắn user_id, đặt accepted_at, rồi cấp
     * entitlement `source = 'B2B'` gắn `organization_id`. Hai bước nằm trong cùng
     * transaction; `claimSeat` chèn có điều kiện nên nhiều người nhận cùng lúc cũng
     * không bao giờ vượt `seats_total`.
     */
    async acceptInvite(user: { id: string; email: string }, token: string) {
      if (!isTokenShape(token)) throw new DomainError('INVITE_NOT_FOUND');
      const tokenHash = d.tokens.hash(token);
      const at = now();

      const res = await d.uow(async (r) => {
        const member = await r.findMemberByTokenHash(tokenHash);
        const org = member ? await r.findOrganization(member.organizationId) : null;
        const verdict = checkInvite(member, org?.status ?? null, at);
        if (verdict !== 'OK' || !member || !org) throw new DomainError(`INVITE_${verdict === 'OK' ? 'NOT_FOUND' : verdict}`);

        // một người chỉ chiếm một ghế của cùng một tổ chức
        const mine = await r.membership(org.id, user.id);
        if (mine && mine.status === 'ACTIVE') throw new DomainError('ALREADY_IN_ORG');

        const plan = pickSeatPlan(await r.seatPlans(org.id));
        if (!plan) throw new DomainError('NO_SEAT_PLAN');

        if (!await r.activateMemberIfInvited(member.id, user.id, at)) throw new DomainError('INVITE_ALREADY_ACCEPTED');
        const claimed = await r.claimSeat({
          organizationId: org.id, userId: user.id, plan,
          expiresAt: seatExpiry(plan, at), note: `Ghế B2B: ${org.name}`, now: at,
        });
        // hết ghế → rollback cả việc kích hoạt thành viên ở trên
        if (!claimed) throw new DomainError('NO_SEATS_AVAILABLE');

        return { organizationId: org.id, organizationName: org.name, role: member.role, memberId: member.id };
      });

      await d.audit.write(user.id, 'ORG_SEAT_CLAIM', 'organization', res.organizationId, { memberId: res.memberId, email: user.email });
      return res;
    },

    /** Thu hồi ghế: thành viên REVOKED + entitlement revoked_at → ghế trống cấp lại cho người khác */
    async revokeSeat(actor: UserActor, organizationId: string, memberId: string, note = '') {
      const at = now();
      const cleanNote = note.trim() || `Thu hồi bởi ${actor.email}`;
      const res = await d.uow(async (r) => {
        const me = assertManager(await r.membership(organizationId, actor.id));
        const target = await r.findMemberById(organizationId, memberId);
        if (!target) throw new DomainError('NOT_FOUND');
        if (!canRevokeMember(me, target)) throw new DomainError('CANNOT_REVOKE_OWNER');
        if (target.status === 'REVOKED') return { revoked: false, seatsUsed: await r.seatsUsed(organizationId) };
        const revoked = await r.revokeSeat({ organizationId, memberId, userId: target.userId, at, note: cleanNote });
        return { revoked, seatsUsed: await r.seatsUsed(organizationId) };
      });
      if (res.revoked) await d.audit.write(actor.id, 'ORG_SEAT_REVOKE', 'organization_member', memberId, { organizationId, note: cleanNote });
      return res;
    },

    // ---------- FR-B2B-03: bảng tiến độ đội ----------

    teamProgress,

    /** Xuất báo cáo tiến độ đội dạng CSV (FR-B2B-03) */
    async teamProgressCsv(actor: UserActor, organizationId: string, locale = 'vi') {
      const rows = await teamProgress(actor, organizationId, locale);
      await d.audit.write(actor.id, 'ORG_PROGRESS_EXPORT', 'organization', organizationId, { members: rows.length });
      return teamProgressCsv(rows);
    },

    // ---------- FR-B2B-06: đơn mua ghế cho kế toán ----------

    async b2bOrders(a: StaffActor, organizationId: string | null = null, limit?: number) {
      assertStaff(a, 'revenue.view');
      return d.billing.orders(organizationId, limit);
    },

    /** Danh sách đơn B2B dạng CSV cho kế toán xuất hóa đơn điện tử */
    async b2bOrdersCsv(a: StaffActor, organizationId: string | null = null) {
      assertStaff(a, 'revenue.view');
      const rows = await d.billing.orders(organizationId);
      await d.audit.write(a.id, 'B2B_BILLING_EXPORT', 'organization', organizationId ?? 'all', { orders: rows.length });
      return b2bOrdersCsv(rows);
    },

    /** Đơn mua ghế của chính tổ chức (người quản trị tổ chức xem được) */
    async myOrgOrders(actor: UserActor, organizationId: string) {
      await requireBoardAccess(actor, organizationId);
      return d.billing.orders(organizationId);
    },
  };
}

export type TeamsService = ReturnType<typeof makeTeamsService>;
