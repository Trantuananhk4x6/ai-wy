/**
 * Fake trong bộ nhớ để test use case teams mà không cần database.
 *
 * Hai điểm mô phỏng đúng hành vi SQLite/libSQL:
 * 1. `claimSeat` = CHÈN CÓ ĐIỀU KIỆN: đếm ghế và chèn dòng xảy ra liền nhau (không có `await`
 *    ở giữa), đúng như `INSERT … SELECT … WHERE used < seats_total`.
 * 2. `makeFakeUow` KHÔNG tuần tự hóa các transaction nhưng có hoàn tác (rollback) theo nhật ký
 *    thao tác của riêng từng transaction. Nhờ vậy, nếu service đọc số ghế trước rồi mới ghi thì
 *    test đua ghế sẽ phát hiện ra ngay.
 */
import type { OrgMemberStatus, OrgRole } from '../domain/org-member';
import type { SeatPlan } from '../domain/seats';
import type { B2bOrderRow, CourseLessonLite, ProgressEventLite, TeamMemberLite } from '../domain/reports';
import type {
  AuditWriter, B2bBillingReader, InviteTokens, MailSender, MembershipRecord, OrganizationRecord,
  OrganizationRepository, TeamProgressReader, TeamsTxRepos, TeamsUow,
} from './ports';

/** Bản ghi thành viên trong store có thêm băm token (port không lộ trường này ra service) */
export type StoredMember = MembershipRecord & { inviteTokenHash: string | null };
export interface StoredSeat {
  id: string; organizationId: string; userId: string; resourceId: string;
  expiresAt: Date | null; revokedAt: Date | null; note: string;
}

export interface Store {
  orgs: OrganizationRecord[];
  members: StoredMember[];
  /** entitlements của tổ chức – ghế đã dùng = số dòng có revokedAt === null */
  seats: StoredSeat[];
  plans: Record<string, SeatPlan[]>;
  users: { id: string; email: string; name: string }[];
  audits: { action: string; entityId: string; actorId: string | null }[];
  mails: { to: string; subject: string; text: string }[];
}

export function org(p: Partial<OrganizationRecord> = {}): OrganizationRecord {
  const base: OrganizationRecord = {
    id: 'org-a', name: 'Công ty ABC', taxCode: '0101234567', address: null, invoiceEmail: 'kt@abc.vn',
    contactPhone: null, ownerUserId: 'u-owner', seatsTotal: 3, status: 'ACTIVE', note: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };
  return { ...base, ...p };
}

export function member(p: Partial<StoredMember> = {}): StoredMember {
  const base: StoredMember = {
    id: 'm-1', organizationId: 'org-a', userId: null, email: 'an@abc.vn', role: 'MEMBER', status: 'INVITED',
    inviteTokenHash: null, inviteExpiresAt: new Date('2099-01-01T00:00:00Z'),
    invitedAt: new Date('2026-01-01T00:00:00Z'), acceptedAt: null, revokedAt: null,
  };
  return { ...base, ...p };
}

export const PLAN: SeatPlan = { productId: 'p-pro', resourceType: 'MEMBERSHIP', resourceId: 'p-pro', accessDays: 365 };

export function emptyStore(p: Partial<Store> = {}): Store {
  const base: Store = {
    orgs: [], members: [], seats: [], plans: { 'org-a': [PLAN] },
    users: [{ id: 'u-owner', email: 'owner@abc.vn', name: 'Chủ tổ chức' }],
    audits: [], mails: [],
  };
  return { ...base, ...p };
}

let seq = 0;
const nextId = (p: string) => `${p}-${++seq}`;

/** Đọc từ DB trả về BẢN SAO (ảnh chụp lúc đọc), không phải tham chiếu sống */
const copy = <T extends object>(row: T | undefined): T | null => (row ? { ...row } : null);

type Undo = () => void;

export function makeFakeTx(s: Store, undo: Undo[] = []): TeamsTxRepos {
  const seatsUsed = (orgId: string) => s.seats.filter((e) => e.organizationId === orgId && !e.revokedAt).length;
  const patch = <T extends object>(row: T, values: Partial<T>) => {
    const before = { ...row };
    undo.push(() => Object.assign(row, before));
    Object.assign(row, values);
  };
  const push = <T>(arr: T[], row: T) => {
    arr.push(row);
    undo.push(() => { const i = arr.indexOf(row); if (i >= 0) arr.splice(i, 1); });
  };

  return {
    async createOrganization(i) {
      const o = org({
        id: nextId('org'), name: i.name, taxCode: i.taxCode, address: i.address, invoiceEmail: i.invoiceEmail,
        contactPhone: i.contactPhone, ownerUserId: i.ownerUserId, seatsTotal: i.seatsTotal, note: i.note,
        status: 'ACTIVE', createdAt: i.now,
      });
      push(s.orgs, o);
      push(s.members, member({
        id: nextId('m'), organizationId: o.id, userId: i.ownerUserId, email: i.ownerEmail,
        role: 'OWNER', status: 'ACTIVE', acceptedAt: i.now, inviteExpiresAt: null,
      }));
      return o.id;
    },

    async findOrganization(id) { return copy(s.orgs.find((o) => o.id === id)); },

    async membership(organizationId, userId) {
      return copy(s.members.find((m) => m.organizationId === organizationId && m.userId === userId));
    },
    async findMemberByEmail(organizationId, email) {
      return copy(s.members.find((m) => m.organizationId === organizationId && m.email === email));
    },
    async findMemberById(organizationId, memberId) {
      return copy(s.members.find((m) => m.organizationId === organizationId && m.id === memberId));
    },
    async findMemberByTokenHash(hash) { return copy(s.members.find((m) => m.inviteTokenHash === hash)); },

    async upsertInvite(i) {
      const values = {
        role: i.role, status: 'INVITED' as OrgMemberStatus, userId: null, inviteTokenHash: i.tokenHash,
        inviteExpiresAt: i.expiresAt, invitedAt: i.now, acceptedAt: null, revokedAt: null,
      };
      const existing = s.members.find((m) => m.organizationId === i.organizationId && m.email === i.email);
      if (existing) { patch(existing, values); return existing.id; }
      const row = member({ id: nextId('m'), organizationId: i.organizationId, email: i.email, ...values });
      push(s.members, row);
      return row.id;
    },

    async activateMemberIfInvited(memberId, userId, at) {
      const m = s.members.find((x) => x.id === memberId && x.status === 'INVITED');
      if (!m) return false;
      patch(m, { status: 'ACTIVE', userId, acceptedAt: at, revokedAt: null, inviteTokenHash: null, inviteExpiresAt: null });
      return true;
    },

    async seatPlans(organizationId) { return s.plans[organizationId] ?? []; },

    async claimSeat({ organizationId, userId, plan, expiresAt, note }) {
      const o = s.orgs.find((x) => x.id === organizationId);
      // kiểm và chèn liền nhau: không có await ở giữa, giống INSERT … SELECT … WHERE
      if (!o || o.status !== 'ACTIVE' || seatsUsed(organizationId) >= o.seatsTotal) return false;
      push(s.seats, { id: nextId('ent'), organizationId, userId, resourceId: plan.resourceId, expiresAt, revokedAt: null, note });
      return true;
    },

    async revokeSeat({ organizationId, memberId, userId, at, note }) {
      const m = s.members.find((x) => x.id === memberId && x.organizationId === organizationId && x.status !== 'REVOKED');
      if (!m) return false;
      patch(m, { status: 'REVOKED', revokedAt: at, inviteTokenHash: null, inviteExpiresAt: null });
      if (userId) {
        for (const e of s.seats) {
          if (e.organizationId === organizationId && e.userId === userId && !e.revokedAt) patch(e, { revokedAt: at, note });
        }
      }
      return true;
    },

    async seatsUsed(organizationId) { return seatsUsed(organizationId); },
  };
}

/** UoW không tuần tự hóa; hoàn tác đúng những thao tác của transaction bị lỗi */
export const makeFakeUow = (s: Store): TeamsUow => async (fn) => {
  const undo: Undo[] = [];
  try {
    return await fn(makeFakeTx(s, undo));
  } catch (err) {
    for (const u of undo.reverse()) u();
    throw err;
  }
};

export function makeFakeRepo(s: Store): OrganizationRepository {
  const seatsUsed = (orgId: string) => s.seats.filter((e) => e.organizationId === orgId && !e.revokedAt).length;
  return {
    async update(id, p) {
      const o = s.orgs.find((x) => x.id === id);
      if (o) Object.assign(o, p);
    },
    async findById(id) { return copy(s.orgs.find((o) => o.id === id)); },
    async existsByTaxCode(taxCode) { return s.orgs.some((o) => o.taxCode?.toLowerCase() === taxCode.toLowerCase()); },
    async list() {
      return s.orgs.map((o) => ({
        ...o,
        seatsUsed: seatsUsed(o.id),
        memberCount: s.members.filter((m) => m.organizationId === o.id && m.status !== 'REVOKED').length,
        ownerEmail: s.users.find((u) => u.id === o.ownerUserId)?.email ?? null,
      }));
    },
    async membership(organizationId, userId) {
      return copy(s.members.find((m) => m.organizationId === organizationId && m.userId === userId));
    },
    async myTeams(userId) {
      return s.members
        .filter((m) => m.userId === userId && m.status === 'ACTIVE')
        .flatMap((m) => {
          const o = s.orgs.find((x) => x.id === m.organizationId);
          return o ? [{ organization: o, role: m.role, seatsUsed: seatsUsed(o.id) }] : [];
        });
    },
    async seatsUsed(organizationId) { return seatsUsed(organizationId); },
    async members(organizationId) {
      return s.members.filter((m) => m.organizationId === organizationId).map((m) => ({
        ...m,
        name: s.users.find((u) => u.id === m.userId)?.name ?? null,
        hasSeat: !!m.userId && s.seats.some((e) => e.organizationId === organizationId && e.userId === m.userId && !e.revokedAt),
      }));
    },
    async userIdByEmail(email) { return s.users.find((u) => u.email === email)?.id ?? null; },
  };
}

export function makeFakeProgress(data: {
  members?: TeamMemberLite[]; events?: ProgressEventLite[]; lessons?: CourseLessonLite[];
} = {}): TeamProgressReader & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async activeMembers() { calls.push('activeMembers'); return data.members ?? []; },
    async progressForUsers(userIds) {
      calls.push(`progressForUsers:${userIds.length}`);
      return (data.events ?? []).filter((e) => userIds.includes(e.userId));
    },
    async lessonsOfCourses(courseIds) {
      calls.push(`lessonsOfCourses:${courseIds.length}`);
      return (data.lessons ?? []).filter((l) => courseIds.includes(l.courseId));
    },
  };
}

export const fakeAudit = (s: Store): AuditWriter => ({
  async write(actorId, action, _entity, entityId) { s.audits.push({ action, entityId, actorId }); },
});

export const fakeMailer = (s: Store): MailSender => ({
  async send(m) { s.mails.push({ to: m.to, subject: m.subject, text: m.text }); return true; },
});

/** Token tất định cho test; bản thật sinh bằng crypto.randomBytes */
export function fakeTokens(): InviteTokens & { issued: string[] } {
  let n = 0;
  const issued: string[] = [];
  return {
    issued,
    create() { const token = `tok${++n}-`.padEnd(40, 'x'); issued.push(token); return { token, hash: `h:${token}` }; },
    hash: (t) => `h:${t}`,
  };
}

export const fakeBilling = (rows: B2bOrderRow[] = []): B2bBillingReader => ({
  async orders() { return rows; },
});

export const ORG_ROLE_VALUES: OrgRole[] = ['OWNER', 'ADMIN', 'MEMBER'];
