'use client';
import { useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { Link } from '@/shared/i18n/navigation';

type Item = { href: '/skills' | '/courses' | '/resources' | '/blog' | '/pricing' | '/tools/need-ai'; label: string };

export function MobileMenu({ items, loginLabel }: { items: Item[]; loginLabel: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden">
      <button className="btn btn-ghost !px-3 !min-h-9" onClick={() => setOpen(true)} aria-label="Menu"><Menu size={18} /></button>
      {open && (
        <div className="fixed inset-0 z-50 bg-base/95 backdrop-blur-2xl p-6" role="dialog" aria-modal>
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-extrabold tracking-tight">wyskil</span>
            <button className="btn btn-ghost !px-3 !min-h-10" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
          </div>
          <nav className="mt-6 flex flex-col gap-2.5 text-base">
            {items.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                onClick={() => setOpen(false)}
                className="glass glass-hover flex items-center justify-between px-4 py-3.5 font-medium"
              >
                <span>{i.label}</span>
                <ArrowUpRight size={16} className="text-mute" />
              </Link>
            ))}
            {loginLabel && <Link href="/login" onClick={() => setOpen(false)} className="btn btn-primary mt-3">{loginLabel}</Link>}
          </nav>
        </div>
      )}
    </div>
  );
}
