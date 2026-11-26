import Link from 'next/link';
import { requireRole } from '@/modules/identity';
import { backofficeService } from '@/modules/backoffice';
import { formatVnd } from '@/shared/lib/format';

export const dynamic = 'force-dynamic';
const afterVat = (v: number) => Math.round(v / 1.08); // giá đã gồm VAT 8% (giả định – kế toán xác nhận)

export default async function AdminHome() {
  const actor = await requireRole('ADMIN', 'EDITOR', 'SUPPORT');
  if (!backofficeService.can(actor.role, 'orders.view')) {
    return <div><h1 className="text-2xl font-bold">Tổng quan</h1><p className="mt-4 text-mute">Vào mục <Link href="/admin/skills" className="text-cyan">Skill</Link> để biên tập nội dung.</p></div>;
  }
  const s = await backofficeService.dashboard(actor);
  const showRevenue = backofficeService.can(actor.role, 'revenue.view');
  const cards: [string, string, string][] = [
    ...(showRevenue ? ([
      ['Doanh thu hôm nay', formatVnd(s.revenue1, 'vi'), `Sau VAT: ${formatVnd(afterVat(s.revenue1), 'vi')}`],
      ['7 ngày', formatVnd(s.revenue7, 'vi'), `Sau VAT: ${formatVnd(afterVat(s.revenue7), 'vi')}`],
      ['30 ngày', formatVnd(s.revenue30, 'vi'), `Sau VAT: ${formatVnd(afterVat(s.revenue30), 'vi')}`],
    ] as [string, string, string][]) : []),
    ['Đơn chờ thanh toán', String(s.pendingOrders), ''],
    ['Giao dịch chưa khớp', String(s.unmatchedPayments), s.unmatchedPayments > 0 ? 'Cần xử lý' : ''],
    ['Người dùng / Email', `${s.users} / ${s.subscribers}`, ''],
  ];
  return (
    <div>
      <h1 className="text-2xl font-bold">Tổng quan</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(([k, v, sub]) => (
          <div key={k} className="glass p-5">
            <p className="text-sm text-mute">{k}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">{v}</p>
            {sub && <p className={`mt-1 text-xs ${sub === 'Cần xử lý' ? 'text-amber' : 'text-mute'}`}>{sub}</p>}
          </div>
        ))}
      </div>
      {s.unmatchedPayments > 0 && <Link href="/admin/payments" className="btn btn-primary mt-6">Xử lý giao dịch chưa khớp</Link>}
      <h2 className="mt-10 text-lg font-bold">Bán chạy</h2>
      <div className="glass mt-3 divide-y divide-white/5">
        {s.topSellers.length === 0 && <p className="p-4 text-sm text-mute">Chưa có đơn đã thanh toán.</p>}
        {s.topSellers.map((t) => <div key={t.name} className="flex justify-between px-4 py-3 text-sm"><span>{t.name}</span><span className="tabular-nums text-mute">{t.n}</span></div>)}
      </div>
    </div>
  );
}
