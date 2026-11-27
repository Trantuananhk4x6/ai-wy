const MESSAGES: Record<string, string> = {
  VI_TITLE_REQUIRED: 'Cần nhập tên tiếng Việt.', INVALID_PRICE: 'Giá không hợp lệ (giá khuyến mãi phải thấp hơn giá gốc).',
  COMBO_NEEDS_2_ITEMS: 'Combo cần ít nhất 2 thành phần.', INVALID_DURATION: 'Thời hạn gói không hợp lệ.', INVALID_VIDEO_ID: 'YouTube ID không hợp lệ (chỉ phần ID, không dán cả link).',
  COUPON_EXISTS: 'Mã này đã tồn tại.', INVALID_COUPON: 'Dữ liệu mã giảm giá không hợp lệ: mã 3–30 ký tự IN HOA/số, chọn đúng một kiểu giảm, % từ 1–100, tiền ≥ 1.000đ.',
  INVALID_DRIVE_LINK: 'Link hoặc File ID Google Drive không hợp lệ.',
  CANNOT_DEMOTE_SELF: 'Không thể tự hạ quyền quản trị của chính mình.',
  NOTE_REQUIRED: 'Vui lòng nhập ghi chú hợp lệ.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
};

/** Thông báo kết quả lưu/lỗi trên trang quản trị (đọc từ ?saved=1 / ?error=MÃ) */
export function Notice({ saved, error }: { saved?: string; error?: string }) {
  if (error) return <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{MESSAGES[error] ?? `Lỗi: ${error}`}</p>;
  if (saved) return <p className="rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm text-ok">Đã lưu.</p>;
  return null;
}
