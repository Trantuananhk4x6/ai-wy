import { requireRole } from '@/modules/identity';
import { backofficeService } from '@/modules/backoffice';
import { confirmOrderAction, refundOrderAction, retryOrderDriveAction } from '@/modules/backoffice/actions';
import type { OrderStatus } from '@/modules/commerce/domain/order';
import { formatVnd } from '@/shared/lib/format';
import { Notice } from '../_ui/Notice';

export const dynamic = 'force-dynamic';
const tone: Record<string, string> = { PAID: 'text-ok', PENDING: 'text-amber', PARTIAL: 'text-amber', EXPIRED: 'text-mute', CANCELLED: 'text-mute', REFUNDED: 'text-violet' };

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ status?: string; saved?: string; error?: string }> }) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const { status, saved, error } = await searchParams;
  const valid: OrderStatus[] = ['PENDING', 'PARTIAL', 'PAID', 'EXPIRED', 'CANCELLED', 'REFUNDED'];
  const rows = await backofficeService.orders(actor, valid.includes(status as OrderStatus) ? (status as OrderStatus) : undefined);
  const canRefund = backofficeService.can(actor.role, 'orders.refund');
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Đơn hàng</h1>
      <Notice saved={saved} error={error} />
      <div className="flex flex-wrap gap-2 text-sm">
        {['', 'PENDING', 'PARTIAL', 'PAID', 'REFUNDED', 'EXPIRED'].map((s) => <a key={s} href={s ? `?status=${s}` : '?'} className={`rounded-full border px-3 py-1 ${status === s || (!status && !s) ? 'border-cyan/50 text-cyan' : 'border-white/10 text-mute'}`}>{s || 'Tất cả'}</a>)}
      </div>
      <div className="glass overflow-x-auto">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="text-left text-xs uppercase text-mute">
            <tr>
              <th className="p-3">Mã</th>
              <th className="p-3">Khách</th>
              <th className="p-3">Tổng</th>
              <th className="p-3">Đã trả</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3">Tạo lúc</th>
              <th className="p-3">Google Drive</th>
              <th className="p-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => {
              const ds = o.driveSummary;
              return (
                <tr key={o.id} className="border-t border-white/5 align-top">
                  <td className="p-3 font-mono">{o.code}</td>
                  <td className="p-3">{o.email}</td>
                  <td className="p-3 tabular-nums">{formatVnd(o.totalVnd, 'vi')}</td>
                  <td className="p-3 tabular-nums">{formatVnd(o.paidVnd, 'vi')}</td>
                  <td className={`p-3 font-semibold ${tone[o.status]}`}>{o.status}</td>
                  <td className="p-3 text-mute">{o.createdAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</td>
                  <td className="p-3">
                    {o.status === 'PAID' ? (
                      <div className="space-y-1.5">
                        {ds && ds.total > 0 ? (
                          <div className="flex flex-wrap gap-1.5 text-xs">
                            {ds.granted > 0 && <span className="rounded bg-ok/15 px-1.5 py-0.5 text-ok">{ds.granted}/{ds.total} đã cấp ✓</span>}
                            {ds.failed > 0 && <span className="rounded bg-danger/15 px-1.5 py-0.5 text-danger">{ds.failed} lỗi</span>}
                            {ds.skipped > 0 && <span className="rounded bg-amber/15 px-1.5 py-0.5 text-amber">Chưa cấu hình ({ds.skipped})</span>}
                          </div>
                        ) : (
                          <span className="block text-xs text-mute">Chưa có grant</span>
                        )}
                        <form action={retryOrderDriveAction}>
                          <input type="hidden" name="orderId" value={o.id} />
                          <button className="btn btn-ghost !min-h-8 !px-2.5 text-xs">
                            {ds && (ds.failed > 0 || ds.skipped > 0) ? 'Thử lại Drive' : 'Cấp quyền Drive'}
                          </button>
                        </form>
                      </div>
                    ) : (
                      <span className="text-xs text-mute">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    {o.status !== 'PAID' && o.status !== 'REFUNDED' ? (
                      <form action={confirmOrderAction} className="flex gap-2">
                        <input type="hidden" name="orderId" value={o.id} />
                        <input name="note" required minLength={3} placeholder="Ghi chú + mã tham chiếu NH" className="input !min-h-9 text-xs" />
                        <button className="btn btn-ghost !min-h-9 text-xs">Xác nhận đã nhận tiền</button>
                      </form>
                    ) : o.status === 'PAID' ? (
                      <div className="space-y-2">
                        {o.note && <p className="text-xs text-mute">{o.note}</p>}
                        {canRefund && (
                          <form action={refundOrderAction} className="flex gap-2">
                            <input type="hidden" name="orderId" value={o.id} />
                            <input name="note" required minLength={3} placeholder="Lý do hoàn tiền..." className="input !min-h-8 text-xs" />
                            <button className="btn btn-ghost !min-h-8 shrink-0 border-danger/40 text-xs text-danger hover:bg-danger/10">Hoàn tiền</button>
                          </form>
                        )}
                      </div>
                    ) : <span className="text-xs text-mute">{o.note ?? ''}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
