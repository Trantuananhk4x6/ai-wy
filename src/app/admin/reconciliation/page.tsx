import { requireRole } from '@/modules/identity';
import { can } from '@/modules/backoffice/domain/permissions';
import { reconciliationRuns, type ReconciliationRunRow } from '@/modules/payments';
import { runSepayReconciliationAction, sepayApiConfigured } from '@/modules/payments/actions';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export const dynamic = 'force-dynamic';

const STATUS_LABEL: Record<ReconciliationRunRow['status'], string> = { RUNNING: 'Đang chạy', OK: 'Xong', FAILED: 'Lỗi' };
const STATUS_TONE: Record<ReconciliationRunRow['status'], string> = { RUNNING: 'text-amber', OK: 'text-ok', FAILED: 'text-danger' };

const fmt = (d: Date | null) => (d ? d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—');
/** Thời lượng một lần chạy; chưa xong thì để trống */
const duration = (r: ReconciliationRunRow) => {
  if (!r.finishedAt) return '—';
  const s = Math.max(0, Math.round((r.finishedAt.getTime() - r.startedAt.getTime()) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};

const MESSAGES: Record<string, string> = {
  FORBIDDEN: 'Bạn không có quyền chạy đối soát.',
  SEPAY_API_TOKEN_MISSING: 'Chưa cấu hình SEPAY_API_TOKEN nên không gọi được API SePay.',
};

export default async function AdminReconciliation({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; run?: string; fetched?: string; matched?: string; unmatched?: string }>;
}) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const sp = await searchParams;
  const [runs, configured] = await Promise.all([reconciliationRuns.recent(50), sepayApiConfigured()]);
  const canRun = can(actor.role, 'payments.assign');
  const last = runs[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Đối soát SePay</h1>
          <p className="mt-1 max-w-3xl text-sm text-mute">
            Mục đích duy nhất: bắt khoản tiền mà webhook SePay bị lỡ. Mỗi lần chạy đọc giao dịch mới kể từ con trỏ của lần
            trước rồi cho đi qua đúng đường webhook đang dùng, nên chạy lại không nhân đôi và không cấp quyền hai lần.
          </p>
          <p className="mt-2 text-sm text-mute">
            Cron tự chạy <span className="font-semibold text-ink">mỗi 20 phút</span> (<code className="font-mono text-xs text-cyan">*/20 * * * *</code> →{' '}
            <code className="font-mono text-xs text-cyan">/api/cron/reconcile-sepay</code>). Nút bên cạnh chỉ để chạy ngay khi cần, không thay cron.
          </p>
        </div>
        {canRun && (
          <form action={runSepayReconciliationAction}>
            <button className="btn btn-primary shrink-0 text-sm" disabled={!configured}>
              <RefreshCw size={15} />
              Chạy đối soát ngay
            </button>
          </form>
        )}
      </div>

      {sp.error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {MESSAGES[sp.error] ?? `Lỗi: ${sp.error}`}
        </p>
      )}

      {sp.run && !sp.error && (
        <p className={`rounded-lg border p-3 text-sm ${sp.run === 'FAILED' ? 'border-danger/40 bg-danger/10 text-danger' : 'border-ok/30 bg-ok/10 text-ok'}`}>
          {sp.run === 'FAILED'
            ? 'Lần đối soát vừa chạy bị lỗi – xem cột “Lỗi” ở dòng đầu bảng. Con trỏ không tiến quá khoản chưa xử lý nên lần sau làm lại được.'
            : `Đã đối soát: xem ${sp.fetched ?? 0} giao dịch, ${sp.matched ?? 0} khớp đơn, ${sp.unmatched ?? 0} chưa khớp.`}
        </p>
      )}

      {!configured && (
        <div role="alert" className="glass border-amber/35 bg-amber/5 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber">
            <AlertTriangle size={16} />
            Chưa cấu hình <code className="font-mono">SEPAY_API_TOKEN</code> – đối soát không chạy được
          </p>
          <p className="mt-2 text-sm text-mute">
            Lấy API token trong SePay (My SePay → API), đặt vào biến môi trường <code className="font-mono text-xs">SEPAY_API_TOKEN</code> (kèm{' '}
            <code className="font-mono text-xs">SEPAY_API_BASE</code> nếu khác <code className="font-mono text-xs">https://my.sepay.vn</code>) rồi deploy lại.
            Trong lúc chưa có token, tiền về vẫn được ghi nhận qua webhook; chỉ phần “bắt khoản bị lỡ” là chưa hoạt động, hãy
            theo dõi thủ công ở trang Giao dịch chưa khớp.
          </p>
        </div>
      )}

      {last && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Lần chạy gần nhất', value: fmt(last.startedAt), tone: 'text-ink' },
            { label: 'Kết quả', value: STATUS_LABEL[last.status], tone: STATUS_TONE[last.status] },
            { label: 'Khớp đơn', value: String(last.matched), tone: last.matched > 0 ? 'text-ok' : 'text-mute' },
            { label: 'Chưa khớp', value: String(last.unmatched), tone: last.unmatched > 0 ? 'text-amber' : 'text-mute' },
          ].map((c) => (
            <div key={c.label} className="glass p-4">
              <p className="text-xs uppercase tracking-wider text-mute">{c.label}</p>
              <p className={`mt-1 break-words text-base font-semibold tabular-nums ${c.tone}`}>{c.value}</p>
            </div>
          ))}
        </div>
      )}

      <div>
        <h2 className="mb-3 text-lg font-bold">Lịch sử đối soát ({runs.length})</h2>
        {runs.length === 0 ? (
          <div className="glass p-6 text-sm text-mute">Chưa có lần đối soát nào. Cron sẽ tự chạy trong vòng 20 phút, hoặc bấm “Chạy đối soát ngay”.</div>
        ) : (
          <div className="glass overflow-x-auto">
            <table className="w-full min-w-[920px] text-sm">
              <thead className="text-left text-xs uppercase text-mute">
                <tr>
                  <th className="p-3">Bắt đầu</th>
                  <th className="p-3">Thời lượng</th>
                  <th className="p-3">Trạng thái</th>
                  <th className="p-3">Lấy về</th>
                  <th className="p-3">Ghi mới</th>
                  <th className="p-3">Khớp</th>
                  <th className="p-3">Không khớp</th>
                  <th className="p-3">Con trỏ giao dịch</th>
                  <th className="p-3">Lỗi</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="border-t border-white/5 align-top">
                    <td className="p-3 whitespace-nowrap text-mute">{fmt(r.startedAt)}</td>
                    <td className="p-3 whitespace-nowrap tabular-nums text-mute">{duration(r)}</td>
                    <td className={`p-3 font-semibold ${STATUS_TONE[r.status]}`}>{STATUS_LABEL[r.status]}</td>
                    <td className="p-3 tabular-nums">{r.fetched}</td>
                    <td className="p-3 tabular-nums">{r.inserted}</td>
                    <td className={`p-3 tabular-nums ${r.matched > 0 ? 'font-semibold text-ok' : 'text-mute'}`}>{r.matched}</td>
                    <td className={`p-3 tabular-nums ${r.unmatched > 0 ? 'font-semibold text-amber' : 'text-mute'}`}>{r.unmatched}</td>
                    <td className="p-3 font-mono text-xs text-mute">{r.fromCursor ?? '—'} → {r.toCursor ?? '—'}</td>
                    {/* Thông điệp lỗi do API/mạng trả về: React tự escape khi hiển thị */}
                    <td className="max-w-80 p-3 text-xs text-danger">{r.error ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-mute">
          “Ghi mới” là số dòng <span className="font-mono">payments</span> lần chạy này thực sự ghi được; giao dịch webhook đã xử lý
          trước đó không được tính lại. Giao dịch không khớp đơn nằm ở trang Giao dịch chưa khớp để xử lý tay.
        </p>
      </div>
    </div>
  );
}
