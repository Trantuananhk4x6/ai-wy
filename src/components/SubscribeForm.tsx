'use client';
import { useActionState } from 'react';
import { subscribeAction } from '@/app/actions';

export function SubscribeForm({ cta, done }: { cta: string; done: string }) {
  const [state, action, pending] = useActionState(subscribeAction, undefined);
  if (state?.ok) return <p className="text-sm text-ok">{done}</p>;
  return (
    <form action={action} className="flex gap-2">
      <input name="email" type="email" required placeholder="email@…" className="input" aria-label="Email" />
      <button className="btn btn-primary shrink-0" disabled={pending}>{cta}</button>
    </form>
  );
}
