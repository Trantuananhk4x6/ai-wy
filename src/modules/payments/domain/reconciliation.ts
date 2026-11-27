// Quy tắc đối soát định kỳ qua API SePay (FR-COM-14) – thuần, không IO.
// Đối soát chỉ bắt các khoản mà webhook bị lỡ: giao dịch lấy từ API được đổi về
// đúng hình dạng payload webhook rồi đi qua cùng một đường xử lý, nên không có
// logic cấp quyền thứ hai trong hệ thống.
import type { SepayPayload } from './sepay';

/** Một giao dịch lấy từ API SePay, đã chuẩn hóa (adapter lo việc gọi HTTP + đọc JSON thô) */
export interface SepayApiTransaction {
  id: string;
  transactionDate: string;
  accountNumber: string | null;
  subAccount: string | null;
  code: string | null;
  content: string;
  amountIn: number;
  amountOut: number;
  referenceCode: string | null;
  gateway: string | null;
}

/** So sánh con trỏ/id giao dịch: SePay dùng số tăng dần nhưng trả về dạng chuỗi */
export function compareTxnId(a: string, b: string): number {
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na === nb ? 0 : na < nb ? -1 : 1;
  return a === b ? 0 : a < b ? -1 : 1;
}

/** Chỉ tiền vào mới có thể thanh toán một đơn; tiền ra không lưu để không làm rác hàng đợi đối soát */
export const isIncoming = (t: SepayApiTransaction) => t.amountIn > 0;

/** Xử lý theo id tăng dần: "chuyển thiếu rồi chuyển nốt" phải vào đúng thứ tự mới ra PARTIAL → PAID */
export const sortByIdAsc = (txns: SepayApiTransaction[]) => [...txns].sort((a, b) => compareTxnId(a.id, b.id));

/** Con trỏ cho lần chạy sau = id lớn nhất đã lấy; không có giao dịch nào thì giữ con trỏ cũ */
export function nextCursor(from: string | null, txns: SepayApiTransaction[]): string | null {
  let max = from;
  for (const t of txns) if (max === null || compareTxnId(t.id, max) > 0) max = t.id;
  return max;
}

/**
 * Giao dịch API → payload giống webhook, để đối soát dùng chung một đường xử lý
 * (idempotent theo `payments.provider_txn_id` = `SEPAY:<id>`).
 * Trả null khi id không dùng được – giao dịch đó bị bỏ qua, không bao giờ đoán.
 */
export function toSepayPayload(t: SepayApiTransaction): SepayPayload | null {
  const id = Number(t.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const incoming = t.amountIn > 0;
  return {
    id,
    gateway: t.gateway ?? 'SEPAY',
    transactionDate: t.transactionDate,
    accountNumber: t.accountNumber ?? '',
    subAccount: t.subAccount ?? null,
    code: t.code && t.code.trim() ? t.code.trim() : null,
    content: t.content,
    transferType: incoming ? 'in' : 'out',
    transferAmount: incoming ? t.amountIn : t.amountOut,
    referenceCode: t.referenceCode ?? undefined,
  };
}

const str = (v: unknown): string | null => {
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
};
const money = (v: unknown): number => {
  const n = typeof v === 'string' ? Number(v.replace(/[^\d.-]/g, '')) : Number(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
};

/**
 * Đọc danh sách giao dịch từ JSON thô của `GET /userapi/transactions/list`.
 * Bỏ qua phần tử thiếu id thay vì làm hỏng cả lần đối soát.
 */
export function parseSepayApiTransactions(raw: unknown): SepayApiTransaction[] {
  const list = (raw as { transactions?: unknown } | null)?.transactions;
  if (!Array.isArray(list)) return [];
  const out: SepayApiTransaction[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = str(r.id);
    if (!id) continue;
    out.push({
      id,
      transactionDate: str(r.transaction_date) ?? '',
      accountNumber: str(r.account_number),
      subAccount: str(r.sub_account),
      code: str(r.code),
      content: str(r.transaction_content) ?? '',
      amountIn: money(r.amount_in),
      amountOut: money(r.amount_out),
      referenceCode: str(r.reference_number),
      gateway: str(r.bank_brand_name),
    });
  }
  return out;
}
