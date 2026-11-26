import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { routing } from './shared/i18n/routing';

const intl = createMiddleware(routing);
const BOT = /bot|crawler|spider|crawling|googlebot|bingbot|duckduckbot|baiduspider|yandex|facebookexternalhit|zalo/i;

// Đa ngôn ngữ: URL > cookie > Accept-Language > mặc định (vi).
// Bot tìm kiếm vào "/" luôn nhận bản x-default (/vi), không đàm phán theo Accept-Language.
export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === '/' && BOT.test(request.headers.get('user-agent') ?? '')) {
    return NextResponse.redirect(new URL('/vi', request.url), 307);
  }
  return intl(request);
}

export const config = {
  // Bỏ qua api, admin, file tĩnh để không làm chậm request
  matcher: ['/((?!api|admin|_next|_vercel|.*\\..*).*)'],
};
