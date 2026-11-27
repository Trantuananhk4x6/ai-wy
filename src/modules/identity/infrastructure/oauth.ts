import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { env } from '@/shared/config/env';

export type OAuthProvider = 'google' | 'facebook' | 'github';

export function isOAuthProvider(v: string): v is OAuthProvider {
  return v === 'google' || v === 'facebook' || v === 'github';
}

export function isOAuthProviderConfigured(provider: OAuthProvider): boolean {
  const e = env();
  if (provider === 'google') return Boolean(e.GOOGLE_CLIENT_ID.trim() && e.GOOGLE_CLIENT_SECRET.trim());
  if (provider === 'facebook') return Boolean(e.FACEBOOK_CLIENT_ID.trim() && e.FACEBOOK_CLIENT_SECRET.trim());
  return Boolean(e.GITHUB_CLIENT_ID.trim() && e.GITHUB_CLIENT_SECRET.trim());
}

export function configuredOAuthProviders(): Record<OAuthProvider, boolean> {
  return {
    google: isOAuthProviderConfigured('google'),
    facebook: isOAuthProviderConfigured('facebook'),
    github: isOAuthProviderConfigured('github'),
  };
}

function stateSecret() {
  const s = env().AUTH_SECRET;
  return new TextEncoder().encode(s.length >= 16 ? s : 'dev-only-secret-change-me-please');
}

export interface OAuthStatePayload {
  provider: OAuthProvider;
  locale: 'vi' | 'en';
  next: string;
}

export async function signOAuthState(payload: OAuthStatePayload): Promise<string> {
  return new SignJWT({ provider: payload.provider, locale: payload.locale, next: payload.next })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(stateSecret());
}

export async function verifyOAuthState(token: string, expectedProvider: OAuthProvider): Promise<OAuthStatePayload | null> {
  try {
    const { payload } = await jwtVerify(token, stateSecret());
    if (payload.provider !== expectedProvider) return null;
    const locale = payload.locale === 'en' ? 'en' : 'vi';
    const next = typeof payload.next === 'string' && payload.next.startsWith('/') && !payload.next.startsWith('//') ? payload.next : '';
    return { provider: expectedProvider, locale, next };
  } catch {
    return null;
  }
}

function callbackUrl(origin: string, provider: OAuthProvider): string {
  return `${origin.replace(/\/$/, '')}/api/auth/oauth/${provider}/callback`;
}

export async function createOAuthAuthorizeUrl(
  provider: OAuthProvider,
  opts: { origin: string; locale: 'vi' | 'en'; next?: string },
): Promise<string> {
  const state = await signOAuthState({ provider, locale: opts.locale, next: opts.next ?? '' });
  const redirectUri = callbackUrl(opts.origin, provider);
  const e = env();

  if (provider === 'google') {
    const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    u.searchParams.set('client_id', e.GOOGLE_CLIENT_ID);
    u.searchParams.set('redirect_uri', redirectUri);
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('scope', 'openid email profile');
    u.searchParams.set('prompt', 'select_account');
    u.searchParams.set('state', state);
    return u.toString();
  }

  if (provider === 'facebook') {
    const u = new URL('https://www.facebook.com/v20.0/dialog/oauth');
    u.searchParams.set('client_id', e.FACEBOOK_CLIENT_ID);
    u.searchParams.set('redirect_uri', redirectUri);
    u.searchParams.set('scope', 'email,public_profile');
    u.searchParams.set('state', state);
    return u.toString();
  }

  const u = new URL('https://github.com/login/oauth/authorize');
  u.searchParams.set('client_id', e.GITHUB_CLIENT_ID);
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('scope', 'read:user user:email');
  u.searchParams.set('state', state);
  return u.toString();
}

const googleJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export async function exchangeOAuthCallback(
  provider: OAuthProvider,
  opts: { origin: string; code: string },
): Promise<{ email: string; name: string | null }> {
  const e = env();
  const redirectUri = callbackUrl(opts.origin, provider);

  if (provider === 'google') {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: opts.code,
        client_id: e.GOOGLE_CLIENT_ID,
        client_secret: e.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Google token exchange failed (${res.status})`);
    const tokens = (await res.json()) as { id_token?: string; access_token?: string };
    if (tokens.id_token) {
      const { payload } = await jwtVerify(tokens.id_token, googleJwks, { audience: e.GOOGLE_CLIENT_ID });
      const email = typeof payload.email === 'string' ? payload.email : '';
      if (!email || payload.email_verified === false) throw new Error('Google email not verified');
      return { email, name: typeof payload.name === 'string' ? payload.name : null };
    }
    if (!tokens.access_token) throw new Error('Missing Google token');
    const uRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!uRes.ok) throw new Error('Google userinfo failed');
    const profile = (await uRes.json()) as { email?: string; name?: string; email_verified?: boolean };
    if (!profile.email || profile.email_verified === false) throw new Error('Google email not verified');
    return { email: profile.email, name: profile.name ?? null };
  }

  if (provider === 'facebook') {
    const tokenUrl = new URL('https://graph.facebook.com/v20.0/oauth/access_token');
    tokenUrl.searchParams.set('client_id', e.FACEBOOK_CLIENT_ID);
    tokenUrl.searchParams.set('client_secret', e.FACEBOOK_CLIENT_SECRET);
    tokenUrl.searchParams.set('redirect_uri', redirectUri);
    tokenUrl.searchParams.set('code', opts.code);
    const tokenRes = await fetch(tokenUrl, { signal: AbortSignal.timeout(10_000) });
    if (!tokenRes.ok) throw new Error(`Facebook token exchange failed (${tokenRes.status})`);
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) throw new Error('Missing Facebook access_token');
    const meUrl = new URL('https://graph.facebook.com/me');
    meUrl.searchParams.set('fields', 'id,name,email');
    meUrl.searchParams.set('access_token', tokenData.access_token);
    const meRes = await fetch(meUrl, { signal: AbortSignal.timeout(10_000) });
    if (!meRes.ok) throw new Error(`Facebook profile failed (${meRes.status})`);
    const profile = (await meRes.json()) as { email?: string; name?: string };
    if (!profile.email) throw new Error('Facebook email missing');
    return { email: profile.email, name: profile.name ?? null };
  }

  // GitHub
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: e.GITHUB_CLIENT_ID,
      client_secret: e.GITHUB_CLIENT_SECRET,
      code: opts.code,
      redirect_uri: redirectUri,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!tokenRes.ok) throw new Error(`GitHub token exchange failed (${tokenRes.status})`);
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) throw new Error('Missing GitHub access_token');
  const ghHeaders = {
    Authorization: `Bearer ${tokenData.access_token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Wyskil-OAuth',
  };
  const [userRes, emailsRes] = await Promise.all([
    fetch('https://api.github.com/user', { headers: ghHeaders, signal: AbortSignal.timeout(10_000) }),
    fetch('https://api.github.com/user/emails', { headers: ghHeaders, signal: AbortSignal.timeout(10_000) }),
  ]);
  const ghUser = userRes.ok ? ((await userRes.json()) as { name?: string; login?: string; email?: string | null }) : {};
  let email = ghUser.email ?? '';
  if (emailsRes.ok) {
    const emails = (await emailsRes.json()) as { email: string; primary: boolean; verified: boolean }[];
    const best = emails.find((x) => x.primary && x.verified) ?? emails.find((x) => x.verified);
    if (best) email = best.email;
  }
  if (!email) throw new Error('GitHub verified email missing');
  return { email, name: ghUser.name?.trim() || ghUser.login || null };
}
