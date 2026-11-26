import { cookies } from 'next/headers';
import type { CartStore } from '../application/ports';

const COOKIE = 'wys_cart';

/** Giỏ hàng lưu trong cookie httpOnly (chỉ id sản phẩm, giá luôn tính lại ở máy chủ) */
export const cookieCart: CartStore = {
  async read() {
    try {
      const raw = (await cookies()).get(COOKIE)?.value;
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string' && x.length < 64).slice(0, 50) : [];
    } catch { return []; }
  },
  async write(ids) {
    (await cookies()).set(COOKIE, JSON.stringify([...new Set(ids)].slice(0, 50)), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
  },
};
