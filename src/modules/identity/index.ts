// Composition root module identity
import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getDb } from '@/shared/db/client';
import { env } from '@/shared/config/env';
import { logger } from '@/shared/lib/logger';
import { referralService } from '@/modules/growth';
import { makeAuthService } from './application/auth.service';
import { makeSessionRepository, makeUserRepository } from './infrastructure/user.repository';
import { bcryptHasher, jwtSigner, makeMemoryRateLimiter } from './infrastructure/security';
import { cookieTransport } from './infrastructure/cookie-transport';
import type { CurrentUser, Role } from './domain/user';

export const authService = makeAuthService({
  users: makeUserRepository(getDb),
  sessions: makeSessionRepository(getDb),
  hasher: bcryptHasher,
  tokens: jwtSigner,
  transport: cookieTransport,
  limiter: makeMemoryRateLimiter(),
  maxDevices: () => env().MAX_DEVICES,
  // Giới thiệu bạn bè (FR-GRW-01): chỉ composition root được biết module `growth`
  referrals: { recordSignup: (invitedUserId, code) => referralService.recordSignup(invitedUserId, code) },
  log: (m, c) => logger.warn(m, c),
});

/** Người dùng hiện tại – gộp truy vấn trong cùng request */
export const getCurrentUser = cache(() => authService.currentUser());

/** Bảo vệ trang/thao tác quản trị ở máy chủ (FR-AUTH-05) */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect('/vi/dang-nhap?next=/admin');
  if (!roles.includes(u.role)) redirect('/vi');
  return u;
}

export { isStaff } from './domain/user';
export type { CurrentUser, Role } from './domain/user';
export {
  configuredOAuthProviders,
  createOAuthAuthorizeUrl,
  exchangeOAuthCallback,
  isOAuthProvider,
  isOAuthProviderConfigured,
  verifyOAuthState,
  type OAuthProvider,
} from './infrastructure/oauth';
