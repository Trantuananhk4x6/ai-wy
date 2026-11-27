import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/modules/identity';
import { refundService } from '@/modules/commerce';
import { canTransition } from '@/modules/commerce/domain/refund';
import {
  approveRefundAction, markRefundedAction, rejectRefundAction, startRefundReviewAction,
} from '@/modules/backoffice/actions';
import { isDomainError } from '@/shared/lib/errors';
import { formatVnd } from '@/shared/lib/format';
import { FailedRules, REASON_LABEL, StatusBadge, VerdictBadge, fmtDate } from '../_ui/labels';
import { RevealAccount } from '../_ui/RevealAccount';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  FORBIDDEN: 'Bạn không có quyền thực hiện bước này.',
  NOTE_REQUIRED: 'Vui lòng nhập ghi chú (ít nhất 3 ký tự).',
  REFUND_AMOUNT_INVALID: 'Số tiền hoàn phải là số nguyên dương và không vượt số đã yêu cầu.',
  REFUND_RACE: 'Người khác vừa xử lý yêu cầu này. Tải lại trang để xem trạng thái mới.',
  REFUND_TXN_REF_REQUIRED: 'Vui lòng nhập mã giao dịch ngân hàng.',
  NOT_FOUND: 'Không tìm thấy yêu cầu.',
};

// Số tài khoản KHÔNG bao giờ đi qua URL – xem bằng <RevealAccount>, giữ trong bộ nhớ trang.
type Search = { ok?: string; error?: string };

export default async function AdminRefundDetail(
  { params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> },
) {
  const actor = await requireRole('ADMIN', 'SUPPORT');
  const { id } = await params;
  const q = await searchParams;

  let r;
  try {
    r = await refundService.detail(actor, id);
  } catch (e) {
    if (isDomainError(e)) notFound();
    throw e;
  }

  const isAdmin = actor.role === 'ADMIN';
  const canReview = canTransition(r.status, 'REVIEWING');
  const canApprove = canTransition(r.status, 'APPROVED');
  const canReject = canTransition(r.status, 'REJECTED');
  const canMarkRefunded = canTransition(r.status, 'REFUNDED');

  return (
    <div className="max-w-3xl">
      <Link href="/admin/refunds" className="text-xs text-mute hover:text-ink">← Danh sách hoàn tiền</Link>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Yêu cầu hoàn tiền</h1>
        <StatusBadge status={r.status} />
        <VerdictBadge verdict={r.eligibility?.autoVerdict ?? null} />
      </div>

      {q.error && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{ERRORS[q.error] ?? `Lỗi: ${q.error}`}</p>}
      {q.ok && !q.error && <p className="mt-4 rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm text-ok">Đã cập nhật.</p>}

      <section className="glass mt-5 p-5">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div><dt className="text-xs text-mute">Đơn hàng</dt><dd className="font-mono text-sm font-semibold">{r.orderCode}</dd></div>
          <div>
            <dt className="text-xs text-mute">Số tiền</dt>
            <dd className="text-lg font-bold tabular-nums">
              {formatVnd(r.approvedVnd ?? r.requestedVnd, 'vi')}
              {r.approvedVnd !== null && r.approvedVnd !== r.requestedVnd && (
                <span className="ml-2 text-xs font-normal text-mute">đã duyệt hoàn một phần · yêu cầu {formatVnd(r.requestedVnd, 'vi')}</span>
              )}
            </dd>
          </div>
          <div><dt className="text-xs text-mute">Lý do</dt><dd className="text-sm">{REASON_LABEL[r.reason]}{r.reasonDetail ? ` — ${r.reasonDetail}` : ''}</dd></div>
          <div>
            <dt className="text-xs text-mute">Tài khoản nhận lại</dt>
            <dd className="text-sm">
              {r.hasBankAccount
                ? <>{r.bankName ? `${r.bankName} · ` : ''}<span className="font-mono">••••{r.bankAccountLast4 ?? '????'}</span></>
                : <span className="text-mute">đã xóa khỏi hệ thống</span>}
            </dd>
          </div>
          <div><dt className="text-xs text-mute">Gửi lúc</dt><dd className="text-sm">{fmtDate(r.createdAt)}</dd></div>
          <div><dt className="text-xs text-mute">Xử lý lúc</dt><dd className="text-sm">{fmtDate(r.reviewedAt)}</dd></div>
          {r.reviewNote && <div className="sm:col-span-2"><dt className="text-xs text-mute">Ghi chú xử lý</dt><dd className="text-sm">{r.reviewNote}</dd></div>}
          {r.refundTxnRef && <div className="sm:col-span-2"><dt className="text-xs text-mute">Mã giao dịch chuyển trả</dt><dd className="font-mono text-sm">{r.refundTxnRef} · {fmtDate(r.refundedAt)}</dd></div>}
        </dl>
      </section>

      <section className="glass mt-4 p-5">
        <h2 className="text-sm font-semibold">Kiểm tra điều kiện tự động</h2>
        <p className="mt-1 text-xs text-mute">Ảnh chụp lúc học viên gửi yêu cầu, không thay đổi về sau.</p>
        {r.eligibility ? (
          <>
            <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
              <li>Trong hạn 7 ngày: <b>{r.eligibility.withinWindow ? 'có' : 'không'}</b> ({r.eligibility.daysSincePaid} ngày kể từ khi thanh toán)</li>
              <li>Đã học: <b>{r.eligibility.lessonsDone}/{r.eligibility.lessonsTotal}</b> bài ({Math.round(r.eligibility.watchedRatio * 100)}%)</li>
              <li>Đã được cấp quyền tải file: <b>{r.eligibility.hasDownloaded ? 'có' : 'chưa'}</b></li>
            </ul>
            <div className="mt-3"><FailedRules rules={r.eligibility.failedRules} /></div>
          </>
        ) : <p className="mt-3 text-sm text-mute">Không có dữ liệu.</p>}
      </section>

      {(canReview || canApprove || canReject || canMarkRefunded) ? (
        <section className="glass mt-4 space-y-5 p-5">
          <h2 className="text-sm font-semibold">Bước tiếp theo</h2>

          {canReview && (
            <form action={startRefundReviewAction} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={r.id} />
              <input name="note" required minLength={3} placeholder="Ghi chú tiếp nhận (đã gọi xác nhận…)" className="input !min-h-9 min-w-56 flex-1 text-xs" />
              <button className="btn btn-primary !min-h-9 text-xs">Tiếp nhận xử lý</button>
            </form>
          )}

          {canApprove && (
            isAdmin ? (
              <form action={approveRefundAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="id" value={r.id} />
                <input name="approvedVnd" inputMode="numeric" placeholder={`Số tiền hoàn (trống = đủ ${formatVnd(r.requestedVnd, 'vi')})`} className="input !min-h-9 w-56 text-xs" />
                <input name="note" required minLength={3} placeholder="Ghi chú duyệt" className="input !min-h-9 min-w-48 flex-1 text-xs" />
                <button className="btn btn-primary !min-h-9 text-xs">Duyệt hoàn tiền</button>
              </form>
            ) : <p className="text-xs text-mute">Chỉ Admin được duyệt hoàn tiền.</p>
          )}

          {canReject && (
            <form action={rejectRefundAction} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={r.id} />
              <input name="note" required minLength={3} placeholder="Lý do từ chối (học viên sẽ đọc được)" className="input !min-h-9 min-w-56 flex-1 text-xs" />
              <button className="btn btn-ghost !min-h-9 text-xs">Từ chối</button>
            </form>
          )}

          {canMarkRefunded && isAdmin && (
            <div className="space-y-2 border-t border-white/[0.07] pt-4">
              <p className="text-xs text-mute">Kế toán chuyển trả ngoài hệ thống, sau đó nhập mã giao dịch. Bước này sẽ đưa đơn về REFUNDED, thu hồi quyền và xóa số tài khoản.</p>
              {r.hasBankAccount && <RevealAccount refundId={r.id} />}
              <form action={markRefundedAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="id" value={r.id} />
                <input name="txnRef" required placeholder="Mã giao dịch ngân hàng (vd FT260001)" className="input !min-h-9 min-w-56 flex-1 font-mono text-xs" />
                <button className="btn btn-primary !min-h-9 text-xs">Đã chuyển trả</button>
              </form>
            </div>
          )}
        </section>
      ) : (
        <p className="mt-4 text-sm text-mute">Yêu cầu đã chốt, không còn bước nào.</p>
      )}
    </div>
  );
}
