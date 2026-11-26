import 'server-only';
import { redirect } from 'next/navigation';
import { getCurrentUser, type CurrentUser } from '@/lib/auth';

type Role = CurrentUser['role'];
/** Kiểm tra quyền ở máy chủ cho mọi trang/thao tác quản trị (FR-AUTH-05) */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect('/vi/dang-nhap?next=/admin');
  if (!roles.includes(u.role)) redirect('/vi');
  return u;
}
