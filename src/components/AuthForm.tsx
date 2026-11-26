'use client';
import { useActionState } from 'react';
import { loginAction, registerAction } from '@/app/actions';

type Dict = Record<string, string>;

export function AuthForm({ mode, t, next }: { mode: 'login' | 'register'; t: Dict; next?: string }) {
  const [state, action, pending] = useActionState(mode === 'login' ? loginAction : registerAction, undefined);
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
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
  );
}
