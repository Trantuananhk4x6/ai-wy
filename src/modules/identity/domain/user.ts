import { z } from 'zod';

export type Role = 'MEMBER' | 'EDITOR' | 'SUPPORT' | 'ADMIN';
export type CurrentUser = { id: string; email: string; name: string; role: Role; profession: string | null; sessionId: string };

export const isStaff = (u: Pick<CurrentUser, 'role'> | null) => !!u && u.role !== 'MEMBER';

const PasswordSchema = z.string().min(8).max(100).regex(/[A-Za-z]/).regex(/[0-9]/);
export const isValidPassword = (p: string) => PasswordSchema.safeParse(p).success;

/** Chính sách mật khẩu & dữ liệu đăng ký (FR-AUTH-01) */
export const RegisterInput = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().pipe(z.email().max(160)),
  password: PasswordSchema,
});
export type RegisterInput = z.infer<typeof RegisterInput>;

export const normalizeEmail = (e: string) => e.trim().toLowerCase();

/** Phiên vượt giới hạn thiết bị: trả về các phiên cũ nhất cần hủy để còn chỗ cho phiên mới (FR-AUTH-08) */
export function sessionsToEvict<T extends { createdAt: Date }>(active: T[], maxDevices: number): T[] {
  const sorted = [...active].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return sorted.slice(0, Math.max(0, sorted.length - maxDevices + 1));
}

export const CONSENT_VERSION = '2026-11';
