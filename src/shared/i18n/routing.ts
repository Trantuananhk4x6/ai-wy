import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['vi', 'en'],
  defaultLocale: 'vi',
  localePrefix: 'always',
  localeCookie: { name: 'NEXT_LOCALE', maxAge: 60 * 60 * 24 * 365 },
  pathnames: {
    '/': '/',
    '/skills': { vi: '/ky-nang', en: '/skills' },
    '/skills/[slug]': { vi: '/ky-nang/[slug]', en: '/skills/[slug]' },
    '/courses': { vi: '/khoa-hoc', en: '/courses' },
    '/courses/[slug]': { vi: '/khoa-hoc/[slug]', en: '/courses/[slug]' },
    '/learn/[course]/[lesson]': { vi: '/hoc/[course]/[lesson]', en: '/learn/[course]/[lesson]' },
    '/pricing': { vi: '/bang-gia', en: '/pricing' },
    '/bundles/[slug]': { vi: '/combo/[slug]', en: '/bundles/[slug]' },
    '/resources': { vi: '/tai-nguyen', en: '/resources' },
    '/blog': { vi: '/bai-viet', en: '/blog' },
    '/blog/[slug]': { vi: '/bai-viet/[slug]', en: '/blog/[slug]' },
    '/tools/need-ai': { vi: '/cong-cu/co-can-ai-khong', en: '/tools/do-i-need-ai' },
    '/cart': { vi: '/gio-hang', en: '/cart' },
    '/checkout/[code]': { vi: '/thanh-toan/[code]', en: '/checkout/[code]' },
    '/account': { vi: '/tai-khoan', en: '/account' },
    '/login': { vi: '/dang-nhap', en: '/login' },
    '/register': { vi: '/dang-ky', en: '/register' },
    '/terms': { vi: '/dieu-khoan', en: '/terms' },
    '/privacy': { vi: '/bao-mat', en: '/privacy' },
    '/refund': { vi: '/hoan-tien', en: '/refund' },

    '/search': { vi: '/tim-kiem', en: '/search' },

    // Giai đoạn 3
    '/referrals': { vi: '/moi-ban', en: '/referrals' },
    '/achievements': { vi: '/thanh-tich', en: '/achievements' },
    '/leaderboard': { vi: '/bang-xep-hang', en: '/leaderboard' },
    '/u/[slug]': { vi: '/u/[slug]', en: '/u/[slug]' },
    '/business': { vi: '/doanh-nghiep', en: '/business' },
    '/teams/[orgId]': { vi: '/nhom/[orgId]', en: '/teams/[orgId]' },
    '/teams/invite/[token]': { vi: '/nhom/loi-moi/[token]', en: '/teams/invite/[token]' },
  },
});

export type Locale = (typeof routing.locales)[number];
export type AppPathname = keyof typeof routing.pathnames;
