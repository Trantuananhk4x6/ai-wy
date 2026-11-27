import { NextResponse } from 'next/server';
import { authService, exchangeOAuthCallback, isOAuthProvider, isOAuthProviderConfigured, verifyOAuthState } from '@/modules/identity';
import { env } from '@/shared/config/env';
import { logger } from '@/shared/lib/logger';
import { localizedPath } from '@/shared/lib/seo';

export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider: providerRaw } = await params;
  const reqUrl = new URL(req.url);
  const sp = reqUrl.searchParams;
  const origin = env().NEXT_PUBLIC_SITE_URL || reqUrl.origin;

  const failRedirect = (locale: 'vi' | 'en', code: string, next = '') => {
    const u = new URL(localizedPath(locale, '/login'), origin);
    u.searchParams.set('oauth_error', code);
    if (next) u.searchParams.set('next', next);
    return NextResponse.redirect(u);
  };

  if (!isOAuthProvider(providerRaw) || !isOAuthProviderConfigured(providerRaw)) {
    return failRedirect('vi', 'OAUTH_NOT_CONFIGURED');
  }

  const stateParam = sp.get('state');
  const code = sp.get('code');
  const error = sp.get('error');
  const verified = stateParam ? await verifyOAuthState(stateParam, providerRaw) : null;
  const locale = verified?.locale ?? 'vi';
  const next = verified?.next ?? '';

  if (error || !code || !verified) {
    return failRedirect(locale, 'OAUTH_FAILED', next);
  }

  try {
    const profile = await exchangeOAuthCallback(providerRaw, { origin, code });
    await authService.oauthLogin({ email: profile.email, name: profile.name, locale });
    const destination = next || localizedPath(locale, '/account');
    return NextResponse.redirect(new URL(destination, origin));
  } catch (e) {
    logger.warn('oauth_callback_failed', { provider: providerRaw, error: e instanceof Error ? e.message : String(e) });
    return failRedirect(locale, 'OAUTH_FAILED', next);
  }
}
