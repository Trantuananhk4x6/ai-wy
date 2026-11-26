import { and, count, desc, eq, gte, sum } from 'drizzle-orm';
import Link from 'next/link';
import { getDb, schema as S } from '@/db';
import { formatVnd } from '@/lib/format';
import { requireRole } from './guard';

export const dynamic = 'force-dynamic';

export default async function AdminHome() {
  await requireRole('ADMIN', 'EDITOR', 'SUPPORT');
  const db = await getDb();
  const since = (days: number) => new Date(Date.now() - days * 86400_000);
  const revenue = async (days: number) => Number((await db.select({ v: sum(S.orders.totalVnd) }).from(S.orders).where(and(eq(S.orders.status, 'PAID'), gte(S.orders.paidAt, since(days)))))[0]?.v ?? 0);
  const [r1, r7, r30] = await Promise.all([revenue(1), revenue(7), revenue(30)]);
  const [{ n: pending }] = await db.select({ n: count() }).from(S.orders).where(eq(S.orders.status, 'PENDING'));
  const [{ n: unmatched }] = await db.select({ n: count() }).from(S.payments).where(eq(S.payments.matchStatus, 'UNMATCHED'));
  const [{ n: users }] = await db.select({ n: count() }).from(S.users);
  const [{ n: subs }] = await db.select({ n: count() }).from(S.subscribers);
  const top = await db.select({ name: S.orderItems.nameSnapshot, n: count() }).from(S.orderItems)
    .innerJoin(S.orders, eq(S.orders.id, S.orderItems.orderId)).where(eq(S.orders.status, 'PAID'))
    .groupBy(S.orderItems.nameSnapshot).orderBy(desc(count())).limit(5);
  const vat = (v: number) => Math.round(v / 1.08); // giá đã gồm VAT 8% (giả định – kế toán xác nhận)

  const cards = [
    ['Doanh thu hôm nay', formatVnd(r1, 'vi'), `Sau VAT: ${formatVnd(vat(r1), 'vi')}`],
    ['7 ngày', formatVnd(r7, 'vi'), `Sau VAT: ${formatVnd(vat(r7), 'vi')}`],
    ['30 ngày', formatVnd(r30, 'vi'), `Sau VAT: ${formatVnd(vat(r30), 'vi')}`],
    ['Đơn chờ thanh toán', String(pending), ''],
    ['Giao dịch chưa khớp', String(unmatched), unmatched > 0 ? 'Cần xử lý' : ''],
    ['Người dùng / Email', `${users} / ${subs}`, ''],
  ];
  return (
    <div>
      <h1 className="text-2xl font-bold">Tổng quan</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(([k, v, s]) => (
          <div key={k} className="glass p-5">
            <p className="text-sm text-mute">{k}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">{v}</p>
            {s && <p className={`mt-1 text-xs ${s === 'Cần xử lý' ? 'text-amber' : 'text-mute'}`}>{s}</p>}
          </div>
        ))}
      </div>
      {unmatched > 0 && <Link href="/admin/payments" className="btn btn-primary mt-6">Xử lý giao dịch chưa khớp</Link>}
      <h2 className="mt-10 text-lg font-bold">Bán chạy</h2>
      <div className="glass mt-3 divide-y divide-white/5">
        {top.length === 0 && <p className="p-4 text-sm text-mute">Chưa có đơn đã thanh toán.</p>}
        {top.map((t) => <div key={t.name} className="flex justify-between px-4 py-3 text-sm"><span>{t.name}</span><span className="tabular-nums text-mute">{t.n}</span></div>)}
      </div>
    </div>
  );
}
