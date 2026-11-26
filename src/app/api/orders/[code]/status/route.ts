import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, schema as S } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { expireIfNeeded } from '@/lib/orders';

// Trang QR hỏi trạng thái mỗi 3 giây; chỉ trả trạng thái và số tiền, không có dữ liệu cá nhân
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = await getDb();
  const [o] = await db.select().from(S.orders).where(and(eq(S.orders.code, code), eq(S.orders.userId, user.id))).limit(1);
  if (!o) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const status = await expireIfNeeded(o);
  return NextResponse.json({ status, totalVnd: o.totalVnd, paidVnd: o.paidVnd }, { headers: { 'Cache-Control': 'no-store' } });
}
