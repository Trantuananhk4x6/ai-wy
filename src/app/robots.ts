import type { MetadataRoute } from 'next';
import { siteUrl } from '@/shared/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin', '/api/', '/api/v1/',
        '/vi/tai-khoan', '/en/account',
        '/vi/thanh-toan', '/en/checkout',
        '/vi/gio-hang', '/en/cart',
        '/vi/hoc/', '/en/learn/',
        // Giai đoạn 3: trang riêng tư, không index
        '/vi/moi-ban', '/en/referrals',
        '/vi/thanh-tich', '/en/achievements',
        '/vi/nhom/', '/en/teams/',
        '/u/',
      ],
    }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
