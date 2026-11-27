import { NextResponse } from 'next/server';
import { createOAuthAuthorizeUrl, isOAuthProvider, isOAuthProviderConfigured } from '@/modules/identity';
import { env } from '@/shared/config/env';
import { localizedPath } from '@/shared/lib/seo';

export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const reqUrl = new URL(req.url);
  const locale = reqUrl.searchParams.get('locale') === 'en' ? 'en' : 'vi';
  const next = reqUrl.searchParams.get('next') ?? '';
  const origin = env().NEXT_PUBLIC_SITE_URL || reqUrl.origin;

  const loginUrl = new URL(localizedPath(locale, '/login'), origin);
  if (next.startsWith('/') && !next.startsWith('//')) loginUrl.searchParams.set('next', next);

  if (!isOAuthProvider(provider)) {
    loginUrl.searchParams.set('oauth_error', 'OAUTH_FAILED');
    return NextResponse.redirect(loginUrl);
  }

  if (!isOAuthProviderConfigured(provider)) {
    loginUrl.searchParams.set('oauth_error', 'OAUTH_NOT_CONFIGURED');
    loginUrl.searchParams.set('provider', provider);
    return NextResponse.redirect(loginUrl);
  }

  const target = await createOAuthAuthorizeUrl(provider, { origin, locale, next });
  return NextResponse.redirect(target);
}
