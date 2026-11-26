'use client';
import { useLocale } from 'next-intl';
import { useParams } from 'next/navigation';
import { usePathname, useRouter } from '@/shared/i18n/navigation';
import { useTransition } from 'react';
import { useAlternates } from './Alternates';
import { Languages } from 'lucide-react';

export function LocaleSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const alt = useAlternates();
  const [pending, start] = useTransition();
  const next = locale === 'vi' ? 'en' : 'vi';

  function go() {
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; samesite=lax`;
    if (alt) {
      // Trang chi tiết: đi tới slug tương ứng; chưa có bản dịch thì về trang danh sách
      window.location.href = alt[next] ?? `/${next}`;
      return;
    }
    start(() => {
      // @ts-expect-error -- params động khớp với pathname hiện tại
      router.replace({ pathname, params }, { locale: next });
    });
  }

  return (
    <button onClick={go} disabled={pending} className="btn btn-ghost !px-3 !min-h-9 text-xs" aria-label={next === 'en' ? 'Switch to English' : 'Chuyển sang tiếng Việt'}>
      <Languages size={14} /> {next.toUpperCase()}
    </button>
  );
}
