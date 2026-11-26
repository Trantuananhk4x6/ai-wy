import { requireRole } from '@/modules/identity';
import { contentAdmin } from '@/modules/backoffice';
import { createCouponAction, toggleCouponAction } from '@/modules/backoffice/actions';
import { Notice } from '../_ui/Notice';

export const dynamic = 'force-dynamic';
const fmt = (d: Date | null) => (d ? d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }) : '—');

export default async function AdminCoupons({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const actor = await requireRole('ADMIN');
  const sp = await searchParams;
  const rows = await contentAdmin.coupons(actor);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Mã giảm giá</h1>
      <Notice saved={sp.saved} error={sp.error} />
      <form action={createCouponAction} className="glass grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">Mã (IN HOA)<input name="code" required placeholder="SINHVIEN20" className="input mt-1 font-mono uppercase" /></label>
        <label className="text-sm">Kiểu giảm<select name="kind" className="input mt-1"><option value="percent">Theo %</option><option value="amount">Số tiền (VNĐ)</option></select></label>
        <label className="text-sm">Giá trị<input name="value" type="number" min={1} required placeholder="20 hoặc 50000" className="input mt-1" /></label>
        <label className="text-sm">Đơn tối thiểu (VNĐ)<input name="minSubtotalVnd" type="number" min={0} step={1000} defaultValue={0} className="input mt-1" /></label>
        <label className="text-sm">Tổng số lượt (trống = không giới hạn)<input name="maxUses" type="number" min={1} className="input mt-1" /></label>
        <label className="text-sm">Bắt đầu (giờ VN)<input name="validFrom" type="datetime-local" className="input mt-1" /></label>
        <label className="text-sm">Kết thúc (giờ VN)<input name="validTo" type="datetime-local" className="input mt-1" /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="onePerUser" defaultChecked className="h-4 w-4 accent-cyan" />Mỗi người dùng 1 lần</label>
        <label className="text-sm sm:col-span-3">Ghi chú nội bộ<input name="note" placeholder="VD: mã cho video TikTok tuần 2" className="input mt-1" /></label>
        <div className="flex items-end"><button className="btn btn-primary w-full">Tạo mã</button></div>
      </form>
      <div className="glass overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs uppercase text-mute"><tr><th className="p-3">Mã</th><th className="p-3">Giảm</th><th className="p-3">Đã dùng</th><th className="p-3">Đơn tối thiểu</th><th className="p-3">Hiệu lực</th><th className="p-3">Ghi chú</th><th className="p-3" /></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className={`border-t border-white/5 ${c.isActive ? '' : 'opacity-50'}`}>
                <td className="p-3 font-mono font-semibold">{c.code}</td>
                <td className="p-3">{c.percentOff ? `${c.percentOff}%` : `${(c.amountOff ?? 0).toLocaleString('vi-VN')}đ`}</td>
                <td className="p-3 tabular-nums">{c.used}{c.maxUses != null ? ` / ${c.maxUses}` : ''}</td>
                <td className="p-3 tabular-nums">{c.minSubtotalVnd ? c.minSubtotalVnd.toLocaleString('vi-VN') + 'đ' : '—'}</td>
                <td className="p-3 text-xs text-mute">{fmt(c.validFrom)} → {fmt(c.validTo)}</td>
                <td className="p-3 text-xs text-mute">{c.note}</td>
                <td className="p-3 text-right">
                  <form action={toggleCouponAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={c.isActive ? '0' : '1'} />
                    <button className="text-xs text-cyan hover:underline">{c.isActive ? 'Tắt' : 'Bật lại'}</button></form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
