'use client';
import { useActionState } from 'react';
import { loginAction, registerAction } from '../actions';

type Dict = Record<string, string>;

export function AuthForm({
  mode,
  t,
  next,
  locale = 'vi',
  oauthError,
  oauthProvider,
  referralCode,
}: {
  mode: 'login' | 'register';
  t: Dict;
  next?: string;
  locale?: string;
  oauthError?: string;
  oauthProvider?: string;
  /** Mã giới thiệu đã chuẩn hóa từ link mời `?ref=MA` (FR-GRW-01) */
  referralCode?: string;
}) {
  const [state, action, pending] = useActionState(mode === 'login' ? loginAction : registerAction, undefined);
  const oauthHref = (provider: 'google' | 'facebook' | 'github') => {
    const q = new URLSearchParams({ locale });
    if (next) q.set('next', next);
    return `/api/auth/oauth/${provider}?${q.toString()}`;
  };

  const oauthErrMsg = oauthError
    ? oauthError === 'OAUTH_NOT_CONFIGURED'
      ? (t.oauthNotConfigured || 'OAuth is not configured yet.').replace('{provider}', (oauthProvider || 'OAuth').toUpperCase())
      : (t.oauthFailed || 'OAuth sign-in failed.')
    : null;

  return (
    <div className="space-y-5">
      <div className="grid gap-2.5">
        <a href={oauthHref('google')} className="btn btn-ghost w-full justify-center gap-2.5">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
            <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.05 3.02l3.31 2.57c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.41-.18-2.09H12z" />
            <path fill="#34A853" d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.31-2.57c-.92.62-2.09.99-3.46.99-2.66 0-4.91-1.8-5.71-4.22H2.87v2.65A10 10 0 0 0 12 22z" />
            <path fill="#FBBC05" d="M6.29 13.73A5.98 5.98 0 0 1 5.97 12c0-.6.11-1.18.32-1.73V7.62H2.87A10 10 0 0 0 2 12c0 1.61.39 3.13 1.07 4.38l3.22-2.65z" />
            <path fill="#4285F4" d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.76 2 12 2a10 10 0 0 0-9.13 5.62l3.42 2.65c.8-2.42 3.05-4.22 5.71-4.22z" />
          </svg>
          <span>{t.continueGoogle || 'Continue with Google'}</span>
        </a>
        <div className="grid grid-cols-2 gap-2.5">
          <a href={oauthHref('facebook')} className="btn btn-ghost justify-center gap-2">
            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden>
              <path fill="#1877F2" d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07c0 6.02 4.39 11.01 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.95.93-1.95 1.88v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.08 24 18.09 24 12.07z" />
            </svg>
            <span>{t.continueFacebook || 'Facebook'}</span>
          </a>
          <a href={oauthHref('github')} className="btn btn-ghost justify-center gap-2">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 2C6.48 2 2 6.59 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.28 2.75 1.05A9.4 9.4 0 0 1 12 7.03c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.25 10.25 0 0 0 22 12.25C22 6.59 17.52 2 12 2z" />
            </svg>
            <span>{t.continueGithub || 'GitHub'}</span>
          </a>
        </div>
      </div>

      {oauthErrMsg && (
        <p className="rounded-lg border border-amber/40 bg-amber/10 p-3 text-xs text-amber" role="alert">
          {oauthErrMsg}
        </p>
      )}

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-white/10" />
        <span className="mx-3 shrink-0 text-xs uppercase tracking-wider text-mute">{t.orEmail || 'or'}</span>
        <div className="flex-grow border-t border-white/10" />
      </div>

      <form action={action} className="space-y-4">
        {next && <input type="hidden" name="next" value={next} />}
        {mode === 'register' && referralCode && <input type="hidden" name="ref" value={referralCode} />}
        {mode === 'register' && (
          <label className="block text-sm">{t.name}<input name="name" required minLength={2} className="input mt-1" autoComplete="name" /></label>
        )}
        <label className="block text-sm">{t.email}<input name="email" type="email" required className="input mt-1" autoComplete="email" /></label>
        <label className="block text-sm">{t.password}<input name="password" type="password" required minLength={8} className="input mt-1" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        {mode === 'register' && (
          <label className="flex items-start gap-3 text-sm text-mute"><input type="checkbox" name="agree" className="mt-1 h-4 w-4 accent-cyan" />{t.agree}</label>
        )}
        {state?.error && <p className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">{t[state.error] ?? state.error}</p>}
        <button className="btn btn-primary w-full" disabled={pending}>{mode === 'login' ? t.login : t.register}</button>
      </form>
    </div>
  );
}
