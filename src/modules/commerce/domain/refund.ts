// Quy tắc hoàn tiền thuần (FR-COM-15, UC-16) – không IO.
// Chuyển tiền trả lại do kế toán làm ngoài hệ thống; hệ thống chỉ kiểm tra điều
// kiện, duyệt, thu hồi quyền và lưu lịch sử.

export type RefundStatus = 'REQUESTED' | 'REVIEWING' | 'APPROVED' | 'REJECTED' | 'REFUNDED';
export type RefundReason = 'NOT_AS_DESCRIBED' | 'BOUGHT_BY_MISTAKE' | 'TECHNICAL_ISSUE' | 'DUPLICATE_ORDER' | 'OTHER';
export type RefundVerdict = 'ELIGIBLE' | 'NEEDS_REVIEW' | 'INELIGIBLE';
/** Mã quy tắc không đạt, lưu vào `refund_requests.eligibility.failedRules` */
export type RefundRule = 'WINDOW_EXPIRED' | 'CONTENT_CONSUMED' | 'FILE_DOWNLOADED';

export const REFUND_REASON_LIST: readonly RefundReason[] = ['NOT_AS_DESCRIBED', 'BOUGHT_BY_MISTAKE', 'TECHNICAL_ISSUE', 'DUPLICATE_ORDER', 'OTHER'];
export const isRefundReason = (v: string): v is RefundReason => (REFUND_REASON_LIST as readonly string[]).includes(v);

/** Thời hạn gửi yêu cầu: 7 ngày kể từ lúc đơn được thanh toán */
export const REFUND_WINDOW_DAYS = 7;
/** Xem quá 30% nội dung thì không còn tự động đủ điều kiện */
export const REFUND_MAX_WATCHED_RATIO = 0.3;

const DAY_MS = 86_400_000;

/** Mức tiêu thụ nội dung của đơn (đếm `lesson_progress`, `drive_grants`) */
export interface RefundContentUsage { lessonsDone: number; lessonsTotal: number; hasDownloaded: boolean }
export interface RefundUsage extends RefundContentUsage { paidAt: Date | null }

/** Ảnh chụp kết quả kiểm tra tự động – cùng hình dạng với cột json `refund_requests.eligibility` */
export interface RefundEligibility {
  withinWindow: boolean;
  daysSincePaid: number;
  lessonsDone: number;
  lessonsTotal: number;
  watchedRatio: number;
  hasDownloaded: boolean;
  autoVerdict: RefundVerdict;
  failedRules: string[];
}

/** Tỉ lệ nội dung đã xem, làm tròn 2 chữ số; đơn không có bài học → 0 */
export function watchedRatio(lessonsDone: number, lessonsTotal: number): number {
  if (lessonsTotal <= 0) return 0;
  const r = Math.max(0, Math.min(lessonsDone, lessonsTotal)) / lessonsTotal;
  return Math.round(r * 100) / 100;
}

/**
 * Kiểm tra điều kiện tự động của một yêu cầu hoàn tiền:
 * - quá 7 ngày kể từ `paid_at` → INELIGIBLE (quy tắc cứng, không hoàn);
 * - còn trong hạn nhưng đã xem quá 30% nội dung hoặc đã tải file → NEEDS_REVIEW (CSKH quyết, có thể hoàn một phần);
 * - không vướng gì → ELIGIBLE.
 */
export function evaluateRefundEligibility(u: RefundUsage, now = new Date()): RefundEligibility {
  const elapsed = u.paidAt ? now.getTime() - u.paidAt.getTime() : null;
  const withinWindow = elapsed !== null && elapsed <= REFUND_WINDOW_DAYS * DAY_MS;
  const daysSincePaid = elapsed === null ? -1 : Math.max(0, Math.floor(elapsed / DAY_MS));
  const ratio = watchedRatio(u.lessonsDone, u.lessonsTotal);

  const failedRules: RefundRule[] = [];
  if (!withinWindow) failedRules.push('WINDOW_EXPIRED');
  if (ratio > REFUND_MAX_WATCHED_RATIO) failedRules.push('CONTENT_CONSUMED');
  if (u.hasDownloaded) failedRules.push('FILE_DOWNLOADED');

  const autoVerdict: RefundVerdict = !withinWindow ? 'INELIGIBLE' : failedRules.length > 0 ? 'NEEDS_REVIEW' : 'ELIGIBLE';
  return {
    withinWindow,
    daysSincePaid,
    lessonsDone: u.lessonsDone,
    lessonsTotal: u.lessonsTotal,
    watchedRatio: ratio,
    hasDownloaded: u.hasDownloaded,
    autoVerdict,
    failedRules,
  };
}

// Luồng UC-16: học viên gửi → CSKH tiếp nhận → Admin duyệt → kế toán chuyển trả rồi nhập mã giao dịch
const FLOW: Record<RefundStatus, readonly RefundStatus[]> = {
  REQUESTED: ['REVIEWING', 'REJECTED'],
  REVIEWING: ['APPROVED', 'REJECTED'],
  APPROVED: ['REFUNDED'],
  REJECTED: [],
  REFUNDED: [],
};

export const canTransition = (from: RefundStatus, to: RefundStatus) => FLOW[from].includes(to);
/** Yêu cầu còn đang mở (chưa chốt) – mỗi đơn chỉ được có một yêu cầu đang mở */
export const isOpenRefund = (s: RefundStatus) => s !== 'REJECTED' && s !== 'REFUNDED';
/** Hết việc với số tài khoản nhận lại → phải xóa `bank_account_enc` */
export const shouldClearBankAccount = (s: RefundStatus) => s === 'REFUNDED' || s === 'REJECTED';

/**
 * Số tiền được duyệt: để trống = hoàn đủ số đã yêu cầu; hoàn một phần phải là
 * số nguyên VND dương và không vượt số đã yêu cầu.
 */
export function resolveApprovedVnd(requestedVnd: number, approvedVnd: number | null | undefined): { ok: true; amount: number } | { ok: false; error: 'REFUND_AMOUNT_INVALID' } {
  if (approvedVnd == null) return { ok: true, amount: requestedVnd };
  if (!Number.isInteger(approvedVnd) || approvedVnd <= 0 || approvedVnd > requestedVnd) return { ok: false, error: 'REFUND_AMOUNT_INVALID' };
  return { ok: true, amount: approvedVnd };
}

/** Số tài khoản nhận lại: chỉ giữ chữ số, phải dài 6–20 ký tự */
export function normalizeBankAccount(raw: string): string | null {
  const digits = (raw || '').replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 20 ? digits : null;
}

/** 4 số cuối để hiển thị (phần còn lại chỉ tồn tại ở dạng mã hóa) */
export const bankAccountLast4 = (acc: string) => acc.slice(-4);
