import type { RefundReason, RefundStatus, RefundVerdict } from '@/modules/commerce/domain/refund';

// Nhãn tiếng Việt cho trang quản trị (trang /admin/** không dùng i18n).

export const STATUS_LABEL: Record<RefundStatus, string> = {
  REQUESTED: 'Chờ tiếp nhận',
  REVIEWING: 'Đang xem xét',
  APPROVED: 'Đã duyệt, chờ chuyển trả',
  REJECTED: 'Đã từ chối',
  REFUNDED: 'Đã hoàn tiền',
};

/** Thứ tự tab lọc = thứ tự các bước xử lý của UC-16 */
export const STATUS_FILTERS: RefundStatus[] = ['REQUESTED', 'REVIEWING', 'APPROVED', 'REJECTED', 'REFUNDED'];

const STATUS_CLASS: Record<RefundStatus, string> = {
  REQUESTED: 'text-amber border-amber/35 bg-amber/10',
  REVIEWING: 'text-cyan border-cyan/35 bg-cyan/10',
  APPROVED: 'text-violet border-violet/35 bg-violet/10',
  REJECTED: 'text-mute border-white/15 bg-white/[0.04]',
  REFUNDED: 'text-ok border-ok/35 bg-ok/10',
};

export const REASON_LABEL: Record<RefundReason, string> = {
  NOT_AS_DESCRIBED: 'Nội dung không như mô tả',
  BOUGHT_BY_MISTAKE: 'Mua nhầm',
  TECHNICAL_ISSUE: 'Lỗi kỹ thuật không dùng được',
  DUPLICATE_ORDER: 'Đặt trùng đơn',
  OTHER: 'Khác',
};

export const VERDICT_LABEL: Record<RefundVerdict, string> = {
  ELIGIBLE: 'Đủ điều kiện',
  NEEDS_REVIEW: 'Cần xem xét',
  INELIGIBLE: 'Không đủ điều kiện',
};

const VERDICT_CLASS: Record<RefundVerdict, string> = {
  ELIGIBLE: 'text-ok border-ok/40 bg-ok/10',
  NEEDS_REVIEW: 'text-amber border-amber/45 bg-amber/10',
  INELIGIBLE: 'text-danger border-danger/45 bg-danger/10',
};

/** Mã quy tắc không đạt, lưu trong `eligibility.failedRules` */
export const RULE_LABEL: Record<string, string> = {
  WINDOW_EXPIRED: 'Quá 7 ngày kể từ ngày thanh toán',
  CONTENT_CONSUMED: 'Đã xem quá 30% nội dung',
  FILE_DOWNLOADED: 'Đã được cấp quyền tải file',
};

export const fmtDate = (d: Date | null) => (d ? d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—');

export function StatusBadge({ status }: { status: RefundStatus }) {
  return <span className={`badge whitespace-nowrap ${STATUS_CLASS[status]}`}>{STATUS_LABEL[status]}</span>;
}

/** Kết luận tự động của hệ thống – thứ giúp CSKH xử lý nhanh, nên để nổi bật */
export function VerdictBadge({ verdict }: { verdict: RefundVerdict | null }) {
  if (!verdict) return <span className="badge border-white/15 bg-white/[0.04] text-mute">Chưa chấm</span>;
  return <span className={`badge whitespace-nowrap ${VERDICT_CLASS[verdict]}`}>{VERDICT_LABEL[verdict]}</span>;
}

/** Các quy tắc không đạt, hiện thành chip để đọc nhanh */
export function FailedRules({ rules }: { rules: string[] }) {
  if (rules.length === 0) return <span className="text-xs text-mute">Không vướng quy tắc nào</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {rules.map((r) => (
        <span key={r} className="rounded bg-danger/15 px-1.5 py-0.5 text-xs text-danger">{RULE_LABEL[r] ?? r}</span>
      ))}
    </div>
  );
}
