import 'server-only';
import { cookies, headers } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { and, asc, eq, gt } from 'drizzle-orm';
import { cache } from 'react';
import { getDb, schema } from '@/db';

const COOKIE = 'wys_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 ngày

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === 'production') throw new Error('Thiếu AUTH_SECRET');
    return new TextEncoder().encode('dev-only-secret-change-me-please');
  }
  return new TextEncoder().encode(s);
}

export type CurrentUser = { id: string; email: string; name: string; role: 'MEMBER' | 'EDITOR' | 'SUPPORT' | 'ADMIN'; sessionId: string };

/** Tạo phiên mới; nếu vượt số thiết bị cho phép thì đăng xuất phiên cũ nhất (FR-AUTH-08) */
export async function createSession(userId: string) {
  const db = await getDb();
  const h = await headers();
  const maxDevices = Number(process.env.MAX_DEVICES || 3);
  const active = await db.select().from(schema.sessions)
    .where(and(eq(schema.sessions.userId, userId), gt(schema.sessions.expiresAt, new Date())))
    .orderBy(asc(schema.sessions.createdAt));
  for (const old of active.slice(0, Math.max(0, active.length - maxDevices + 1))) {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, old.id));
  }
  const [session] = await db.insert(schema.sessions).values({
    userId,
    userAgent: h.get('user-agent')?.slice(0, 250) ?? null,
    ip: h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    expiresAt: new Date(Date.now() + MAX_AGE * 1000),
  }).returning();
  const token = await new SignJWT({ sid: session.id }).setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId).setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: MAX_AGE });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, secret());
      const db = await getDb();
      await db.delete(schema.sessions).where(eq(schema.sessions.id, String(payload.sid)));
    } catch { /* bỏ qua token hỏng */ }
  }
  jar.delete(COOKIE);
}

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const db = await getDb();
    const rows = await db.select({ u: schema.users, sid: schema.sessions.id }).from(schema.sessions)
      .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
      .where(and(eq(schema.sessions.id, String(payload.sid)), gt(schema.sessions.expiresAt, new Date())))
      .limit(1);
    if (!rows[0]) return null;
    const { u, sid } = rows[0];
    return { id: u.id, email: u.email, name: u.name, role: u.role, sessionId: sid };
  } catch {
    return null;
  }
});

export function isStaff(u: CurrentUser | null) {
  return !!u && (u.role === 'ADMIN' || u.role === 'EDITOR' || u.role === 'SUPPORT');
}
