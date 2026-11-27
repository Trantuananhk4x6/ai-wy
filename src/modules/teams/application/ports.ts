// Cổng (port) của module teams – tầng infrastructure hiện thực bằng Drizzle / crypto / mailer.
import type { Role } from '@/modules/identity/domain/user';
import type { OrgMemberStatus, OrgRole, OrgStatus } from '../domain/org-member';
import type { SeatPlan } from '../domain/seats';
import type { LeadInput, LeadStatus } from '../domain/leads';
import type { B2bOrderRow, CourseLessonLite, ProgressEventLite, TeamMemberLite } from '../domain/reports';

/** Nhân sự Wyskil (quyền kiểm bằng `can(role, permission)` của backoffice) */
export interface StaffActor { id: string; email: string; role: Role }
/** Người dùng đang đăng nhập, hành động trong phạm vi tổ chức của họ */
export interface UserActor { id: string; email: string; name: string }

export interface OrganizationRecord {
  id: string;
  name: string;
  taxCode: string | null;
  address: string | null;
  invoiceEmail: string | null;
  contactPhone: string | null;
  ownerUserId: string | null;
  seatsTotal: number;
  status: OrgStatus;
  note: string | null;
  createdAt: Date;
}

export interface CreateOrganizationInput {
  name: string;
  taxCode: string | null;
  address: string | null;
  invoiceEmail: string | null;
  contactPhone: string | null;
  ownerUserId: string;
  seatsTotal: number;
  note: string | null;
  /** Gói mà mỗi ghế mở ra. null = suy từ đơn B2B đã thanh toán gần nhất. */
  seatProductId?: string | null;
}
export type UpdateOrganizationInput = Partial<Omit<CreateOrganizationInput, 'ownerUserId'>> & { status?: OrgStatus };

export interface MembershipRecord {
  id: string;
  organizationId: string;
  userId: string | null;
  email: string;
  role: OrgRole;
  status: OrgMemberStatus;
  inviteExpiresAt: Date | null;
  invitedAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
}

/** Thành viên hiện trên trang quản trị tổ chức (email chỉ rời máy chủ trong phạm vi này) */
export interface MemberAdminRow extends MembershipRecord {
  name: string | null;
  hasSeat: boolean;
}

export interface OrganizationAdminRow extends OrganizationRecord {
  seatsUsed: number;
  memberCount: number;
  ownerEmail: string | null;
}

export interface MyTeamRow {
  organization: OrganizationRecord;
  role: OrgRole;
  seatsUsed: number;
}

/** Đọc/ghi tổ chức ngoài transaction (tạo tổ chức đi qua `TeamsTxRepos` vì ghi hai bảng) */
export interface OrganizationRepository {
  update(id: string, patch: UpdateOrganizationInput): Promise<void>;
  findById(id: string): Promise<OrganizationRecord | null>;
  existsByTaxCode(taxCode: string): Promise<boolean>;
  list(limit?: number): Promise<OrganizationAdminRow[]>;
  /** Quyền của một người trong MỘT tổ chức – khóa theo (organizationId, userId) nên không lẫn tổ chức khác */
  membership(organizationId: string, userId: string): Promise<MembershipRecord | null>;
  myTeams(userId: string): Promise<MyTeamRow[]>;
  seatsUsed(organizationId: string): Promise<number>;
  members(organizationId: string): Promise<MemberAdminRow[]>;
  userIdByEmail(email: string): Promise<string | null>;
}

/** FR-B2B-03: gom tiến độ cả đội bằng truy vấn `inArray`, không lặp N lần tới Turso */
export interface TeamProgressReader {
  activeMembers(organizationId: string): Promise<TeamMemberLite[]>;
  progressForUsers(userIds: string[]): Promise<ProgressEventLite[]>;
  lessonsOfCourses(courseIds: string[], locale: string): Promise<CourseLessonLite[]>;
}

/** FR-B2B-06: đơn mua ghế (orders.organization_id) cho kế toán */
export interface B2bBillingReader {
  orders(organizationId: string | null, limit?: number): Promise<B2bOrderRow[]>;
}

export interface LeadRecord extends LeadInput {
  id: string;
  status: LeadStatus;
  createdAt: Date;
}
export interface LeadRepository {
  create(input: LeadInput): Promise<string>;
  findById(id: string): Promise<LeadRecord | null>;
  list(status?: LeadStatus, limit?: number): Promise<LeadRecord[]>;
  /** Cập nhật có điều kiện theo trạng thái hiện tại → chặn hai admin đổi cùng lúc */
  setStatusIf(id: string, from: LeadStatus, to: LeadStatus): Promise<boolean>;
}

export interface AuditWriter {
  write(actorId: string | null, action: string, entity: string, entityId: string, data?: unknown): Promise<void>;
}

/** Token mời: sinh bằng crypto.randomBytes, database chỉ lưu băm SHA-256 */
export interface InviteTokens {
  create(): { token: string; hash: string };
  hash(token: string): string;
}

export interface MailSender {
  send(m: { to: string; subject: string; html: string; text: string }): Promise<boolean>;
}

/** Link nhận lời mời (có tiền tố ngôn ngữ) – composition root dựng từ NEXT_PUBLIC_SITE_URL */
export interface InviteUrls {
  accept(locale: string, token: string): string;
}

export interface UpsertInviteInput {
  organizationId: string;
  email: string;
  role: OrgRole;
  tokenHash: string;
  expiresAt: Date;
  invitedBy: string;
  now: Date;
}

/**
 * Unit of Work: mọi thao tác DB của một lần mời / nhận lời mời / thu hồi ghế nằm trong
 * CÙNG một transaction. Gọi mạng (gửi email) làm sau khi commit.
 */
export interface TeamsTxRepos {
  /** FR-B2B-01: tạo tổ chức + gắn người quản trị làm thành viên OWNER/ACTIVE (hai bảng, một transaction) */
  createOrganization(input: CreateOrganizationInput & { ownerEmail: string; now: Date }): Promise<string>;
  findOrganization(id: string): Promise<OrganizationRecord | null>;
  membership(organizationId: string, userId: string): Promise<MembershipRecord | null>;
  findMemberByEmail(organizationId: string, email: string): Promise<MembershipRecord | null>;
  findMemberById(organizationId: string, memberId: string): Promise<MembershipRecord | null>;
  findMemberByTokenHash(tokenHash: string): Promise<MembershipRecord | null>;
  /** Mời/mời lại: chèn hoặc cập nhật theo unique (organization_id, email) → mời trùng không gây lỗi */
  upsertInvite(input: UpsertInviteInput): Promise<string>;
  /** Cập nhật CÓ ĐIỀU KIỆN `status = 'INVITED'` → chỉ một lần nhận lời mời thành công */
  activateMemberIfInvited(memberId: string, userId: string, at: Date): Promise<boolean>;
  /** Gói ghế lấy từ đơn B2B đã thanh toán của tổ chức */
  seatPlans(organizationId: string): Promise<SeatPlan[]>;
  /**
   * CHÈN CÓ ĐIỀU KIỆN: chỉ tạo entitlement khi
   * (số entitlement của tổ chức có revoked_at IS NULL) < organizations.seats_total.
   * Trả false khi không chèn được dòng nào (hết ghế) → service rollback transaction.
   */
  claimSeat(input: { organizationId: string; userId: string; plan: SeatPlan; expiresAt: Date | null; note: string; now: Date }): Promise<boolean>;
  /** Thu hồi ghế: entitlements.revoked_at + organization_members.revoked_at/status = REVOKED */
  revokeSeat(input: { organizationId: string; memberId: string; userId: string | null; at: Date; note: string }): Promise<boolean>;
  seatsUsed(organizationId: string): Promise<number>;
}
export type TeamsUow = <T>(fn: (r: TeamsTxRepos) => Promise<T>) => Promise<T>;
