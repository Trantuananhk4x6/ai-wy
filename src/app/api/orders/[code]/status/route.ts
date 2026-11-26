import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/modules/identity';
import { checkoutService } from '@/modules/commerce';

// Trang QR hỏi trạng thái mỗi 3 giây; chỉ trả trạng thái và số tiền
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const o = await checkoutService.orderForUser((await params).code, user.id);
  if (!o) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ status: o.status, totalVnd: o.totalVnd, paidVnd: o.paidVnd }, { headers: { 'Cache-Control': 'no-store' } });
}
