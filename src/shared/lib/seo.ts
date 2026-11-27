import { getPathname } from '@/shared/i18n/navigation';
import { routing, type Locale } from '@/shared/i18n/routing';

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

type Href = Parameters<typeof getPathname>[0]['href'];

/** Đường dẫn đã bản địa hóa, luôn có tiền tố ngôn ngữ */
export function localizedPath(locale: Locale, href: Href): string {
  const p = getPathname({ locale, href });
  return p.startsWith(`/${locale}`) ? p : `/${locale}${p === '/' ? '' : p}`;
}

/**
 * canonical + hreflang (vi, en, x-default → vi).
 * hrefByLocale: chỉ truyền những ngôn ngữ ĐÃ có bản dịch (FR-I18N-08).
 */
export function alternates(current: Locale, hrefByLocale: Partial<Record<Locale, Href>>) {
  const languages: Record<string, string> = {};
  for (const l of routing.locales) {
    const h = hrefByLocale[l];
    if (h) languages[l] = siteUrl() + localizedPath(l, h);
  }
  const fallback = languages[current] ?? languages.vi;
  if (languages.vi) languages['x-default'] = languages.vi;
  return { canonical: fallback, languages };
}

export function jsonLd(data: Record<string, unknown>) {
  return { __html: JSON.stringify(data).replace(/</g, '\\u003c') };
}

/**
 * FAQPage JSON-LD cho AEO (Answer Engine Optimization – để ChatGPT, Perplexity,
 * Google AI Overviews trích dẫn được).
 *
 * Máy trả lời cần cặp hỏi–đáp rõ ràng, không phải một khối văn xuôi. Hàm này nhận
 * các cặp có thật trên trang; cặp thiếu nội dung bị bỏ hẳn thay vì sinh câu trả lời
 * rỗng – schema rỗng làm mất uy tín trang chứ không giúp gì.
 *
 * Trả về `null` khi không có cặp nào hợp lệ, để trang không chèn thẻ script vô nghĩa.
 */
export function faqJsonLd(pairs: { q: string; a: string | null | undefined }[]): Record<string, unknown> | null {
  const items = pairs
    .map(({ q, a }) => ({ q: q.trim(), a: (a ?? '').trim() }))
    // Câu trả lời quá ngắn thì không đáng gọi là câu trả lời
    .filter((p) => p.q.length > 0 && p.a.length >= 20)
    .map((p) => ({
      '@type': 'Question',
      name: p.q,
      acceptedAnswer: { '@type': 'Answer', text: p.a.slice(0, 1200) },
    }));
  if (items.length === 0) return null;
  return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items };
}
