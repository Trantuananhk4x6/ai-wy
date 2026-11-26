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
