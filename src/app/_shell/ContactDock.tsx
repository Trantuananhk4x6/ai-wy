'use client';
import { useState, type ReactNode } from 'react';
import { MessageCircle, Phone, X } from 'lucide-react';

/**
 * Cụm nút liên hệ nổi bên phải (Zalo / Facebook / gọi điện) – kiểu quen thuộc với
 * người dùng Việt Nam.
 *
 * Ba điều cố ý:
 * - Link lấy từ cấu hình và truyền xuống qua props; nút nào chưa cấu hình thì
 *   KHÔNG hiện, thay vì hiện ra rồi bấm vào trang trống.
 * - Nằm NGAY TRÊN nút trợ lý AI (`bottom-24`) để hai thứ không chồng nhau; trợ lý
 *   vẫn là nút chính, cụm này là đường liên hệ người thật.
 * - Hiệu ứng nhấp nháy dùng lại `ai-pulse-ring` của hệ thống, nên nó tự tắt khi
 *   người dùng bật "giảm chuyển động" trong hệ điều hành.
 */
export type ContactLinks = {
  zaloUrl: string;
  facebookUrl: string;
  phone: string;
};

export type ContactLabels = {
  open: string;
  close: string;
  zalo: string;
  facebook: string;
  call: string;
};

/** Logo chữ Zalo – không có trong bộ icon, vẽ bằng chữ cho nhẹ và rõ */
function ZaloMark() {
  return <span className="font-display text-[11px] font-extrabold leading-none tracking-tight">Zalo</span>;
}

export function ContactDock({ links, labels }: { links: ContactLinks; labels: ContactLabels }) {
  const [open, setOpen] = useState(false);

  type Item = { key: string; href: string; label: string; cls: string; icon: ReactNode };
  const items: Item[] = [];
  // Màu thương hiệu Zalo/Facebook là ngoại lệ có chủ ý so với bảng màu navy:
  // người dùng nhận ra nút theo màu, đổi màu đi là mất tác dụng.
  if (links.zaloUrl) items.push({ key: 'zalo', href: links.zaloUrl, label: labels.zalo, cls: 'bg-[#0068FF] text-white', icon: <ZaloMark /> });
  if (links.facebookUrl) items.push({ key: 'fb', href: links.facebookUrl, label: labels.facebook, cls: 'bg-[#0866FF] text-white', icon: <MessageCircle size={18} /> });
  if (links.phone) items.push({ key: 'tel', href: `tel:${links.phone.replace(/[^\d+]/g, '')}`, label: labels.call, cls: 'bg-ok/90 text-base', icon: <Phone size={17} /> });

  // Chưa cấu hình kênh nào thì không chiếm chỗ trên màn hình
  if (items.length === 0) return null;

  return (
    <div className="fixed bottom-24 right-4 z-40 flex flex-col items-end gap-2.5 sm:bottom-28 sm:right-6">
      {open && items.map((i) => (
        <a
          key={i.key}
          href={i.href}
          target={i.href.startsWith('tel:') ? undefined : '_blank'}
          rel="noopener noreferrer"
          aria-label={i.label}
          title={i.label}
          className={`grid h-12 w-12 place-items-center rounded-full ${i.cls} shadow-[0_8px_22px_-8px_rgba(0,0,0,0.55)] transition-transform duration-150 hover:scale-105`}
        >
          {i.icon}
        </a>
      ))}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? labels.close : labels.open}
        title={open ? labels.close : labels.open}
        className="group relative grid h-12 w-12 place-items-center rounded-full border border-cyan/40 bg-navy-1/90 text-ink backdrop-blur-xl transition-colors duration-150 hover:border-cyan/70 cursor-pointer"
      >
        {/* Vòng nhấp nháy chỉ khi đang đóng, để lúc mở không gây rối mắt */}
        {!open && <span className="ai-pulse-ring pointer-events-none absolute inset-0 rounded-full border border-cyan/45" aria-hidden />}
        {open ? <X size={18} /> : <Phone size={18} className="text-cyan" />}
      </button>
    </div>
  );
}
