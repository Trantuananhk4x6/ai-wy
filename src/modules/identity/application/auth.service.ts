import { DomainError } from '@/shared/lib/errors';
import { CONSENT_VERSION, RegisterInput, isValidPassword, normalizeEmail, sessionsToEvict, type CurrentUser } from '../domain/user';
import type { PasswordHasher, RateLimiter, ReferralRecorder, SessionRepository, SessionTransport, TokenSigner, UserRepository } from './ports';

const MAX_AGE = 60 * 60 * 24 * 30; // 30 ngày

type Deps = {
  users: UserRepository; sessions: SessionRepository; hasher: PasswordHasher; tokens: TokenSigner;
  transport: SessionTransport; limiter: RateLimiter; maxDevices: () => number;
  referrals?: ReferralRecorder; log?: (message: string, meta?: Record<string, unknown>) => void;
};

export function makeAuthService(d: Deps) {
  /**
   * Ghi nhận người giới thiệu sau khi tài khoản đã tạo xong (FR-GRW-01).
   * Mã sai, tự giới thiệu hay đã được ghi nhận trước đó CHỈ ghi log:
   * đăng ký đã thành công rồi, không được hỏng vì chuyện giới thiệu.
   */
  async function recordReferral(userId: string, rawCode: unknown) {
    const code = typeof rawCode === 'string' ? rawCode.trim() : '';
    if (!code || !d.referrals) return;
    try {
      await d.referrals.recordSignup(userId, code);
    } catch (e) {
      d.log?.('referral.recordSignup thất bại', { code, error: String(e) });
    }
  }

  async function startSession(userId: string) {
    for (const old of sessionsToEvict(await d.sessions.listActive(userId), d.maxDevices())) await d.sessions.delete(old.id);
    const info = await d.transport.clientInfo();
    const s = await d.sessions.create({ userId, ...info, expiresAt: new Date(Date.now() + MAX_AGE * 1000) });
    await d.transport.write(await d.tokens.sign(s.id, userId, MAX_AGE), MAX_AGE);
  }

  return {
    async login(emailRaw: string, password: string) {
      const email = normalizeEmail(emailRaw);
      const { ip } = await d.transport.clientInfo();
      const key = `${email}|${ip ?? 'local'}`;
      if (d.limiter.isBlocked(key)) throw new DomainError('rate');
      const user = await d.users.findByEmail(email);
      const ok = !!user?.passwordHash && (await d.hasher.verify(password, user.passwordHash));
      if (!ok || !user) { d.limiter.hit(key); throw new DomainError('invalid'); }
      d.limiter.reset(key);
      await startSession(user.id);
      return user;
    },

    async oauthLogin(raw: { email: string; name?: string | null; locale?: string }) {
      const email = normalizeEmail(raw.email);
      if (!email || !email.includes('@')) throw new DomainError('invalid');
      let user = await d.users.findByEmail(email);
      if (!user) {
        const fallbackName = raw.name?.trim() || email.split('@')[0] || 'Wyskil Member';
        user = await d.users.create({
          name: fallbackName.slice(0, 100),
          email,
          preferredLocale: raw.locale === 'en' ? 'en' : 'vi',
          passwordHash: null,
        });
        await d.users.recordConsents(user.id, ['TERMS', 'PRIVACY'], CONSENT_VERSION);
      }
      await startSession(user.id);
      return user;
    },

    async register(raw: { name: unknown; email: unknown; password: unknown; agreed: boolean; locale: string; referralCode?: unknown }) {
      if (!raw.agreed) throw new DomainError('mustAgree');
      const parsed = RegisterInput.safeParse(raw);
      if (!parsed.success) throw new DomainError(parsed.error.issues.some((i) => i.path[0] === 'password') ? 'weak' : 'invalid');
      if (await d.users.findByEmail(parsed.data.email)) throw new DomainError('exists');
      const user = await d.users.create({ name: parsed.data.name, email: parsed.data.email, preferredLocale: raw.locale, passwordHash: await d.hasher.hash(parsed.data.password) });
      // Bằng chứng đồng ý điều khoản (Luật BVDLCN 91/2025/QH15)
      await d.users.recordConsents(user.id, ['TERMS', 'PRIVACY'], CONSENT_VERSION);
      await startSession(user.id);
      await recordReferral(user.id, raw.referralCode);
      return user;
    },

    async logout() {
      const token = await d.transport.read();
      const payload = token ? await d.tokens.verify(token) : null;
      if (payload) await d.sessions.delete(payload.sessionId);
      await d.transport.clear();
    },

    async currentUser(): Promise<CurrentUser | null> {
      const token = await d.transport.read();
      const payload = token ? await d.tokens.verify(token) : null;
      if (!payload) return null;
      const u = await d.sessions.findUserBySession(payload.sessionId);
      return u ? { id: u.id, email: u.email, name: u.name, role: u.role, profession: u.profession ?? null, sessionId: payload.sessionId } : null;
    },

    async updateProfile(userId: string, input: { name: string; profession?: string | null }) {
      const name = input.name.trim();
      if (!name || name.length > 100) throw new DomainError('INVALID_NAME');
      const profession = input.profession?.trim() || null;
      await d.users.updateProfile(userId, { name, profession });
    },

    async changePassword(userId: string, currentPassword: string, newPassword: string) {
      const user = await d.users.findById(userId);
      const ok = !!user?.passwordHash && (await d.hasher.verify(currentPassword, user.passwordHash));
      if (!ok) throw new DomainError('WRONG_PASSWORD');
      if (!isValidPassword(newPassword)) throw new DomainError('WEAK_PASSWORD');
      await d.users.updatePassword(userId, await d.hasher.hash(newPassword));
    },
  };
}
export type AuthService = ReturnType<typeof makeAuthService>;
