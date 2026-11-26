import { cookies, headers } from 'next/headers';
import { env } from '@/shared/config/env';
import type { SessionTransport } from '../application/ports';

const COOKIE = 'wys_session';

export const cookieTransport: SessionTransport = {
  async read() { return (await cookies()).get(COOKIE)?.value ?? null; },
  async write(token, maxAge) {
    (await cookies()).set(COOKIE, token, { httpOnly: true, secure: env().NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge });
  },
  async clear() { (await cookies()).delete(COOKIE); },
  async clientInfo() {
    const h = await headers();
    return { userAgent: h.get('user-agent')?.slice(0, 250) ?? null, ip: h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null };
  },
};
