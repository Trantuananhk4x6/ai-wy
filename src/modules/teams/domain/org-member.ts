// Quy tắc thành viên tổ chức – thuần, không IO (FR-B2B-01, FR-B2B-02, UC-18). Có test riêng.
export type OrgRole = 'OWNER' | 'ADMIN' | 'MEMBER';
export type OrgMemberStatus = 'INVITED' | 'ACTIVE' | 'REVOKED';
export type OrgStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';

/** Phần thông tin tối thiểu để quyết định quyền trong tổ chức */
export interface MembershipLite {
  organizationId: string;
  role: OrgRole;
  status: OrgMemberStatus;
}

/** Vai trò quản trị tổ chức: được mời người, thu hồi ghế, xem bảng tiến độ */
export const ORG_MANAGER_ROLES: OrgRole[] = ['OWNER', 'ADMIN'];

/** Vai trò admin tổ chức có thể gán khi mời (OWNER chỉ do Wyskil đặt khi tạo tổ chức) */
export const ORG_INVITABLE_ROLES: OrgRole[] = ['ADMIN', 'MEMBER'];

export const isInvitableRole = (r: string): r is OrgRole => (ORG_INVITABLE_ROLES as string[]).includes(r);

/** FR-B2B-02: chỉ OWNER/ADMIN đang hoạt động được mời và thu hồi ghế; MEMBER thì không */
export function canManageMembers(m: MembershipLite | null | undefined): boolean {
  return !!m && m.status === 'ACTIVE' && ORG_MANAGER_ROLES.includes(m.role);
}

/**
 * FR-B2B-03: bảng tiến độ đội (có tên + email thành viên) chỉ dành cho người quản trị tổ chức.
 * MEMBER thường không được xem dữ liệu của đồng nghiệp.
 */
export function canViewTeamBoard(m: MembershipLite | null | undefined): boolean {
  return canManageMembers(m);
}

/** Chỉ OWNER được đổi vai trò của một ADMIN khác, và không ai hạ cấp OWNER */
export function canChangeMemberRole(actor: MembershipLite | null | undefined, target: Pick<MembershipLite, 'role'>): boolean {
  if (!canManageMembers(actor)) return false;
  if (target.role === 'OWNER') return false;
  return target.role === 'MEMBER' || actor!.role === 'OWNER';
}

/** Không thu hồi ghế của OWNER (tổ chức luôn còn người chịu trách nhiệm) */
export const canRevokeMember = (actor: MembershipLite | null | undefined, target: Pick<MembershipLite, 'role'>): boolean =>
  canManageMembers(actor) && target.role !== 'OWNER';

/**
 * Cách ly dữ liệu giữa các tổ chức: người của tổ chức A không được chạm vào tổ chức B.
 * Luôn kiểm cả `organizationId` của bản ghi quyền, không chỉ dựa vào tham số đầu vào.
 */
export function isScopedTo(m: MembershipLite | null | undefined, organizationId: string): boolean {
  return !!m && m.organizationId === organizationId;
}

/** Tổ chức bị tạm ngưng/đóng thì không mời thêm và không nhận lời mời được nữa */
export const isOrgOperational = (status: OrgStatus): boolean => status === 'ACTIVE';

export const normalizeOrgEmail = (e: string): string => e.trim().toLowerCase();

const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
export const isPlausibleEmail = (e: string): boolean => {
  const v = normalizeOrgEmail(e);
  return v.length >= 5 && v.length <= 160 && EMAIL_RE.test(v);
};

/** Tách danh sách email dán từ Excel/Sheet: phân cách bằng dấu phẩy, chấm phẩy, khoảng trắng hoặc dòng mới */
export function parseEmailList(raw: string, max = 200): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(/[\s,;]+/)) {
    const e = normalizeOrgEmail(part);
    if (e) seen.add(e);
    if (seen.size >= max) break;
  }
  return [...seen];
}
