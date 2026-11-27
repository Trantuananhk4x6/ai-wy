import Link from 'next/link';
import { requireRole } from '@/modules/identity';
import { refundService } from '@/modules/commerce';
import type { RefundStatus } from '@/modules/commerce/domain/refund';
import { formatVnd } from '@/shared/lib/format';
import { FailedRules, REASON_LABEL, STATUS_FILTERS, STATUS_LABEL, StatusBadge, VerdictBadge, fmtDate } from './_ui/labels';

export const dynamic = 'force-dynamic';

const isStatus = (s: string): s is RefundStatus => (STATUS_FILTERS as string[]).includes(s);

export default async function AdminRefunds({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const { status: raw } = await searchParams;
  const status = raw && isStatus(raw) ? raw : undefined;
  const rows = await refundService.queue(actor, status);

  return (
    <div>
      <h1 className="text-2xl font-bold">Hoàn tiền</h1>
      <p className="mt-1 text-sm text-mute">
        Hệ thống chỉ ghi nhận và duyệt. Việc chuyển tiền trả lại do kế toán làm ngoài hệ thống, rồi nhập mã giao dịch vào đơn.
      </p>

      <nav className="mt-5 flex flex-wrap gap-2">
        <Link href="/admin/refunds" className={`btn !min-h-9 text-xs ${status ? 'btn-ghost' : 'btn-primary'}`}>Tất cả</Link>
        {STATUS_FILTERS.map((s) => (
          <Link key={s} href={`/admin/refunds?status=${s}`} className={`btn !min-h-9 text-xs ${status === s ? 'btn-primary' : 'btn-ghost'}`}>
            {STATUS_LABEL[s]}
          </Link>
        ))}
      </nav>

      <div className="mt-6 space-y-3">
        {rows.length === 0 && (
          <div className="glass p-6 text-sm text-mute">
            {status ? `Không có yêu cầu nào ở trạng thái “${STATUS_LABEL[status]}”.` : 'Chưa có yêu cầu hoàn tiền nào.'}
          </div>
        )}

        {rows.map((r) => (
          <div key={r.id} className="glass flex flex-wrap items-start gap-4 p-4">
            <div className="min-w-56 flex-1">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-semibold">{r.orderCode}</span>
                <StatusBadge status={r.status} />
                {/* Kết luận tự động là thứ giúp CSKH xử lý nhanh nên để cạnh trạng thái */}
                <VerdictBadge verdict={r.eligibility?.autoVerdict ?? null} />
              </p>
              <p className="mt-1.5 text-lg font-bold tabular-nums">
                {formatVnd(r.approvedVnd ?? r.requestedVnd, 'vi')}
                {r.approvedVnd !== null && r.approvedVnd !== r.requestedVnd && (
                  <span className="ml-2 text-xs font-normal text-mute">hoàn một phần · yêu cầu {formatVnd(r.requestedVnd, 'vi')}</span>
                )}
              </p>
              <p className="mt-1 text-xs text-mute">
                {REASON_LABEL[r.reason]}
                {r.reasonDetail ? ` · ${r.reasonDetail}` : ''}
                {' · gửi lúc '}{fmtDate(r.createdAt)}
              </p>
              <div className="mt-2"><FailedRules rules={r.eligibility?.failedRules ?? []} /></div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-2">
              <p className="text-xs text-mute">
                Nhận lại: {r.bankName ? `${r.bankName} · ` : ''}
                <span className="font-mono">••••{r.bankAccountLast4 ?? '????'}</span>
              </p>
              <Link href={`/admin/refunds/${r.id}`} className="btn btn-primary !min-h-9 text-xs">Xử lý</Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
