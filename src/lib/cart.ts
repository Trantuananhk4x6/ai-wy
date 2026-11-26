import 'server-only';
import { cookies } from 'next/headers';

const COOKIE = 'wys_cart';

export async function readCart(): Promise<string[]> {
  try {
    const raw = (await cookies()).get(COOKIE)?.value;
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string').slice(0, 50) : [];
  } catch {
    return [];
  }
}

export async function writeCart(ids: string[]) {
  (await cookies()).set(COOKIE, JSON.stringify([...new Set(ids)].slice(0, 50)), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
}
