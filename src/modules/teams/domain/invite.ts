/**
 * Quy tắc lời mời nhân viên – thuần, không IO (FR-B2B-02).
 *
 * Link mời chứa TOKEN GỐC, database chỉ lưu BĂM SHA-256 (`invite_token_hash`).
 * Việc sinh token (crypto.randomBytes) và băm là của tầng infrastructure;
 * ở đây chỉ có luật về hạn dùng, trạng thái và cách xử lý mời trùng.
 */
import type { OrgMemberStatus, OrgRole, OrgStatus } from './org-member';

/** Lời mời hết hạn sau 14 ngày; mời lại sẽ cấp token mới và gia hạn */
export const INVITE_TTL_DAYS = 14;

export const inviteExpiry = (now: Date, ttlDays: number = INVITE_TTL_DAYS): Date =>
  new Date(now.getTime() + ttlDays * 86_400_000);

export const isInviteExpired = (expiresAt: Date | null | undefined, now: Date = new Date()): boolean =>
  !!expiresAt && expiresAt.getTime() <= now.getTime();

/** Băm SHA-256 dạng hex: 64 ký tự – dùng để chặn truy vấn rác trước khi gọi DB */
export const isTokenHashShape = (h: string): boolean => /^[0-9a-f]{64}$/.test(h);

/** Token gốc trong link mời: base64url, tối thiểu 32 ký tự */
export const isTokenShape = (t: string): boolean => /^[A-Za-z0-9_-]{32,128}$/.test(t);

export interface InviteRecordLite {
  organizationId: string;
  email: string;
  role: OrgRole;
  status: OrgMemberStatus;
  inviteExpiresAt: Date | null;
}

export type InviteVerdict = 'OK' | 'NOT_FOUND' | 'EXPIRED' | 'ALREADY_ACCEPTED' | 'REVOKED' | 'ORG_INACTIVE';

/**
 * Lời mời có dùng được không. Chủ sở hữu token chính là người được mời, nên KHÔNG bắt
 * email tài khoản phải khớp email được mời (nhân viên thường đăng ký bằng email khác).
 */
export function checkInvite(
  invite: InviteRecordLite | null | undefined,
  orgStatus: OrgStatus | null | undefined,
  now: Date = new Date(),
): InviteVerdict {
  if (!invite) return 'NOT_FOUND';
  if (invite.status === 'ACTIVE') return 'ALREADY_ACCEPTED';
  if (invite.status === 'REVOKED') return 'REVOKED';
  if (isInviteExpired(invite.inviteExpiresAt, now)) return 'EXPIRED';
  if (orgStatus !== 'ACTIVE') return 'ORG_INACTIVE';
  return 'OK';
}

/**
 * Mời trùng email phải xử lý tử tế (`organization_members` có unique `(organization_id, email)`):
 * - chưa có       → CREATE   (tạo lời mời mới)
 * - đang INVITED  → RESEND   (cấp token mới, gia hạn – không tạo dòng thứ hai)
 * - đã ACTIVE     → ALREADY_MEMBER (bỏ qua, KHÔNG phải lỗi)
 * - đã REVOKED    → REACTIVATE (mời lại, ghế sẽ cấp lại khi nhận lời mời)
 */
export type InviteOutcome = 'CREATE' | 'RESEND' | 'REACTIVATE' | 'ALREADY_MEMBER';

export function inviteOutcome(existing: Pick<InviteRecordLite, 'status'> | null | undefined): InviteOutcome {
  if (!existing) return 'CREATE';
  switch (existing.status) {
    case 'ACTIVE': return 'ALREADY_MEMBER';
    case 'REVOKED': return 'REACTIVATE';
    default: return 'RESEND';
  }
}

/** Lời mời mới có cần ghi token hay không (ALREADY_MEMBER thì giữ nguyên dòng cũ) */
export const outcomeWritesToken = (o: InviteOutcome): boolean => o !== 'ALREADY_MEMBER';
