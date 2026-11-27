// Quy tắc thuần cho đơn mua ghế doanh nghiệp (UC-18, FR-COM-06, FR-COM-16)

/**
 * Trần số ghế mỗi đơn. Mỗi ghế là một dòng `order_items`, nên con số này cũng là
 * trần số dòng chèn trong một lần ghi – giữ ở mức hợp lý để một lần bấm nhầm
 * không tạo ra hàng chục nghìn dòng.
 */
export const MAX_SEATS_PER_ORDER = 1_000;

/** Số ghế phải là số nguyên ≥ 1 và không vượt trần; không hợp lệ → null */
export function normalizeSeatCount(n: unknown): number | null {
  const v = typeof n === 'string' ? Number(n.trim()) : n;
  if (typeof v !== 'number' || !Number.isInteger(v)) return null;
  if (v < 1 || v > MAX_SEATS_PER_ORDER) return null;
  return v;
}

/** Các trường hóa đơn điện tử được phép lưu – bỏ mọi khóa lạ người gửi thêm vào */
const INVOICE_FIELDS = ['companyName', 'taxCode', 'address', 'email'] as const;

/**
 * Chỉ giữ đúng 4 trường hóa đơn, cắt khoảng trắng, bỏ giá trị rỗng.
 * Không còn trường nào → null, để `orders.invoice_info` không lưu object trống vô nghĩa.
 */
export function normalizeInvoiceInfo(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const k of INVOICE_FIELDS) {
    const v = src[k];
    if (typeof v !== 'string') continue;
    const trimmed = v.trim();
    if (trimmed) out[k] = trimmed;
  }
  return Object.keys(out).length ? out : null;
}
