import { requireRole } from '@/modules/identity';
import { backofficeService } from '@/modules/backoffice';
import { confirmOrderAction } from '@/modules/backoffice/actions';
import type { OrderStatus } from '@/modules/commerce/domain/order';
import { formatVnd } from '@/shared/lib/format';

export const dynamic = 'force-dynamic';
const tone: Record<string, string> = { PAID: 'text-ok', PENDING: 'text-amber', PARTIAL: 'text-amber', EXPIRED: 'text-mute', CANCELLED: 'text-mute', REFUNDED: 'text-violet' };

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const { status } = await searchParams;
  const valid: OrderStatus[] = ['PENDING', 'PARTIAL', 'PAID', 'EXPIRED', 'CANCELLED', 'REFUNDED'];
  const rows = await backofficeService.orders(actor, valid.includes(status as OrderStatus) ? (status as OrderStatus) : undefined);
  return (
    <div>
      <h1 className="text-2xl font-bold">Đơn hàng</h1>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        {['', 'PENDING', 'PARTIAL', 'PAID', 'EXPIRED'].map((s) => <a key={s} href={s ? `?status=${s}` : '?'} className={`rounded-full border px-3 py-1 ${status === s || (!status && !s) ? 'border-cyan/50 text-cyan' : 'border-white/10 text-mute'}`}>{s || 'Tất cả'}</a>)}
      </div>
      <div className="glass mt-4 overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs uppercase text-mute"><tr><th className="p-3">Mã</th><th className="p-3">Khách</th><th className="p-3">Tổng</th><th className="p-3">Đã trả</th><th className="p-3">Trạng thái</th><th className="p-3">Tạo lúc</th><th className="p-3">Duyệt tay</th></tr></thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id} className="border-t border-white/5 align-top">
                <td className="p-3 font-mono">{o.code}</td>
                <td className="p-3">{o.email}</td>
                <td className="p-3 tabular-nums">{formatVnd(o.totalVnd, 'vi')}</td>
                <td className="p-3 tabular-nums">{formatVnd(o.paidVnd, 'vi')}</td>
                <td className={`p-3 font-semibold ${tone[o.status]}`}>{o.status}</td>
                <td className="p-3 text-mute">{o.createdAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</td>
                <td className="p-3">
                  {o.status !== 'PAID' && o.status !== 'REFUNDED' ? (
                    <form action={confirmOrderAction} className="flex gap-2">
                      <input type="hidden" name="orderId" value={o.id} />
                      <input name="note" required minLength={3} placeholder="Ghi chú + mã tham chiếu NH" className="input !min-h-9 text-xs" />
                      <button className="btn btn-ghost !min-h-9 text-xs">Xác nhận đã nhận tiền</button>
                    </form>
                  ) : <span className="text-xs text-mute">{o.note ?? ''}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
