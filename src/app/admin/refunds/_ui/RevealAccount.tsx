'use client';
import { useState, useTransition } from 'react';
import { Eye } from 'lucide-react';
import { revealRefundAccountAction } from '@/modules/backoffice/actions';

const ERRORS: Record<string, string> = {
  FORBIDDEN: 'Bạn không có quyền xem số tài khoản.',
  NOT_FOUND: 'Không tìm thấy yêu cầu.',
  REFUND_ACCOUNT_CLEARED: 'Số tài khoản đã bị xóa khỏi hệ thống.',
  REFUND_CIPHER_INVALID: 'Không giải mã được số tài khoản đã lưu.',
  REFUND_ENCRYPTION_KEY_MISSING: 'Chưa cấu hình REFUND_ENCRYPTION_KEY trên máy chủ.',
};

/**
 * Số tài khoản đầy đủ chỉ nằm trong bộ nhớ trang sau khi người có quyền chủ động bấm.
 * Không qua URL (history + log máy chủ), không render sẵn trong HTML lần tải đầu.
 * Mỗi lần bấm đều được `payoutAccount` ghi vào nhật ký.
 */
export function RevealAccount({ refundId }: { refundId: string }) {
  const [shown, setShown] = useState<{ bankAccount: string; bankName: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (shown) {
    return (
      <div className="rounded-lg border border-amber/40 bg-amber/10 p-3 text-sm">
        <p className="text-amber">
          Số tài khoản nhận lại: <span className="font-mono font-semibold">{shown.bankAccount}</span>
          {shown.bankName ? ` · ${shown.bankName}` : ''}
        </p>
        <p className="mt-1 text-xs text-mute">
          Lần xem này đã được ghi vào nhật ký. Chuyển trả xong thì nhập mã giao dịch bên dưới; số tài khoản sẽ bị xóa khỏi hệ thống.
        </p>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => {
          const r = await revealRefundAccountAction(refundId);
          if (r.ok) { setShown({ bankAccount: r.bankAccount, bankName: r.bankName }); setError(null); }
          else setError(r.error);
        })}
        className="btn btn-ghost !min-h-9 gap-1.5 text-xs disabled:opacity-50"
      >
        <Eye size={14} />{pending ? 'Đang lấy…' : 'Xem số tài khoản đầy đủ'}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-danger">{ERRORS[error] ?? `Lỗi: ${error}`}</p>}
    </div>
  );
}
