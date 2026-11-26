import { clsx } from 'clsx';
import type { ReactNode } from 'react';

export function Badge({ tone = 'cyan', children }: { tone?: 'cyan' | 'violet' | 'amber' | 'ok' | 'mute'; children: ReactNode }) {
  const map = {
    cyan: 'text-cyan border-cyan/40 bg-cyan/10',
    violet: 'text-violet border-violet/40 bg-violet/10',
    amber: 'text-amber border-amber/40 bg-amber/10',
    ok: 'text-ok border-ok/40 bg-ok/10',
    mute: 'text-mute border-mute/30 bg-white/5',
  } as const;
  return <span className={clsx('badge', map[tone])}>{children}</span>;
}

export function Section({ title, desc, action, children, className }: { title?: ReactNode; desc?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('mx-auto w-full max-w-6xl px-4 sm:px-6 py-10 sm:py-14', className)}>
      {(title || action) && (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            {title && <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">{title}</h2>}
            {desc && <p className="mt-2 max-w-2xl text-mute">{desc}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Price({ value, list, label }: { value: string; list?: string | null; label?: string }) {
  return (
    <span className="inline-flex items-baseline gap-2">
      {label && <span className="text-xs text-mute">{label}</span>}
      <span className="font-bold text-ink">{value}</span>
      {list && <span className="text-xs text-mute line-through">{list}</span>}
    </span>
  );
}
