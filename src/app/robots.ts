import type { MetadataRoute } from 'next';
import { siteUrl } from '@/shared/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/vi/tai-khoan', '/en/account', '/vi/thanh-toan', '/en/checkout', '/vi/gio-hang', '/en/cart', '/vi/hoc/', '/en/learn/'] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
