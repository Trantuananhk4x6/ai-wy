import type { Role } from '../domain/user';

export interface UserRecord { id: string; email: string; name: string; role: Role; passwordHash: string | null }
export interface SessionRecord { id: string; userId: string; createdAt: Date; expiresAt: Date }

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  create(input: { name: string; email: string; passwordHash: string; preferredLocale: string }): Promise<UserRecord>;
  recordConsents(userId: string, types: string[], version: string): Promise<void>;
}
export interface SessionRepository {
  listActive(userId: string): Promise<SessionRecord[]>;
  create(input: { userId: string; userAgent: string | null; ip: string | null; expiresAt: Date }): Promise<SessionRecord>;
  delete(sessionId: string): Promise<void>;
  findUserBySession(sessionId: string): Promise<UserRecord | null>;
}
export interface PasswordHasher { hash(p: string): Promise<string>; verify(p: string, hash: string): Promise<boolean> }
export interface TokenSigner { sign(sessionId: string, userId: string, maxAgeSec: number): Promise<string>; verify(token: string): Promise<{ sessionId: string } | null> }
/** Lưu token phiên phía trình duyệt (cookie) + thông tin client */
export interface SessionTransport {
  read(): Promise<string | null>;
  write(token: string, maxAgeSec: number): Promise<void>;
  clear(): Promise<void>;
  clientInfo(): Promise<{ userAgent: string | null; ip: string | null }>;
}
export interface RateLimiter { isBlocked(key: string): boolean; hit(key: string): void; reset(key: string): void }
