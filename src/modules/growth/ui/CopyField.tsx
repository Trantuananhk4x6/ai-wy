'use client';
// Ô hiển thị mã / đường dẫn mời kèm nút chép. Thuần trình bày: nhận chữ đã dịch qua prop.
import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyField({
  label,
  value,
  copyLabel,
  copiedLabel,
}: {
  label: string;
  value: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return; // Trình duyệt chặn clipboard (http, chưa cấp quyền) – người dùng vẫn bôi đen chép tay được
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wider text-mute">{label}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="input min-w-0 flex-1 break-all py-2 font-mono text-sm leading-relaxed">{value}</code>
        <button type="button" onClick={copy} className="btn btn-ghost !min-h-9 shrink-0 text-xs">
          {copied ? <Check size={14} className="text-ok" /> : <Copy size={14} />}
          {copied ? copiedLabel : copyLabel}
        </button>
      </div>
      <span aria-live="polite" className="sr-only">{copied ? copiedLabel : ''}</span>
    </div>
  );
}
