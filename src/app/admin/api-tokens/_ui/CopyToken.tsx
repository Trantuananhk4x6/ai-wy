'use client';
import { useState } from 'react';
import { Check, Copy, TriangleAlert } from 'lucide-react';

/**
 * Hiện token thô đúng MỘT LẦN, ngay sau khi tạo.
 * Tải lại trang là mất — và đó là chủ ý: không có đường nào đọc lại token.
 */
export function CopyToken({ token, name }: { token: string; name: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="mt-4 rounded-lg border border-amber/45 bg-amber/10 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber">
        <TriangleAlert size={16} />Token của “{name}” — chỉ hiện lần này
      </p>
      <p className="mt-1 text-xs text-mute">
        Chép ngay và cất vào biến môi trường. Tải lại trang là không xem lại được nữa.
        Đừng dán token này vào khung chat hay commit lên git.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 overflow-x-auto rounded bg-black/30 px-3 py-2 font-mono text-xs break-all">{token}</code>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(token).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }).catch(() => {});
          }}
          className="btn btn-primary !min-h-10 gap-1.5 text-xs"
        >
          {copied ? <><Check size={14} />Đã chép</> : <><Copy size={14} />Chép</>}
        </button>
      </div>

      <p className="mt-3 text-xs text-mute">
        Dùng bằng cách gửi kèm header: <code className="font-mono">Authorization: Bearer &lt;token&gt;</code>
      </p>
    </div>
  );
}
