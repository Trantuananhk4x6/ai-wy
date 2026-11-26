import { requireRole } from '@/modules/identity';
import { backofficeService } from '@/modules/backoffice';
import { assignPaymentAction, dismissPaymentAction } from '@/modules/backoffice/actions';
import { formatVnd } from '@/shared/lib/format';

export const dynamic = 'force-dynamic';

export default async function AdminPayments() {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const rows = await backofficeService.unmatchedPayments(actor);
  return (
    <div>
      <h1 className="text-2xl font-bold">Giao dịch chưa khớp</h1>
      <p className="mt-1 text-sm text-mute">Tiền về nhưng không tự gán được đơn: thiếu mã, sai số tiền, đơn đã hết hạn. Không bao giờ tự cấp quyền theo “số tiền + thời gian”.</p>
      <div className="mt-6 space-y-3">
        {rows.length === 0 && <div className="glass p-6 text-sm text-mute">Không có giao dịch cần xử lý.</div>}
        {rows.map((p) => (
          <div key={p.id} className="glass flex flex-wrap items-center gap-4 p-4">
            <div className="min-w-48 flex-1">
              <p className="text-lg font-bold tabular-nums">{formatVnd(p.amountVnd, 'vi')}</p>
              <p className="text-xs text-mute">Mã nhận diện: <span className="font-mono">{p.code ?? '—'}</span> · Lý do: {p.matchNote} · {p.transactionDate}</p>
              {/* Nội dung chuyển khoản do người gửi tự gõ: React tự escape khi hiển thị */}
              <p className="mt-1 line-clamp-2 text-xs text-mute">Nội dung: {p.content}</p>
            </div>
            <form action={assignPaymentAction} className="flex gap-2">
              <input type="hidden" name="paymentId" value={p.id} />
              <input name="code" required placeholder="Mã đơn (WYS…)" className="input !min-h-9 w-40 font-mono text-xs" />
              <button className="btn btn-primary !min-h-9 text-xs">Gán vào đơn</button>
            </form>
            <form action={dismissPaymentAction}><input type="hidden" name="paymentId" value={p.id} /><button className="btn btn-ghost !min-h-9 text-xs">Đã xử lý</button></form>
          </div>
        ))}
      </div>
    </div>
  );
}
