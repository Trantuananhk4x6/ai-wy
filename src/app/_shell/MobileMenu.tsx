'use client';
import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link } from '@/shared/i18n/navigation';

type Item = { href: '/skills' | '/courses' | '/resources' | '/pricing' | '/tools/need-ai'; label: string };

export function MobileMenu({ items, loginLabel }: { items: Item[]; loginLabel: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden">
      <button className="btn btn-ghost !px-3 !min-h-9" onClick={() => setOpen(true)} aria-label="Menu"><Menu size={18} /></button>
      {open && (
        <div className="fixed inset-0 z-50 bg-base/95 backdrop-blur-xl p-6" role="dialog" aria-modal>
          <div className="flex justify-end"><button className="btn btn-ghost !px-3" onClick={() => setOpen(false)} aria-label="Đóng"><X size={18} /></button></div>
          <nav className="mt-6 flex flex-col gap-2 text-lg">
            {items.map((i) => <Link key={i.href} href={i.href} onClick={() => setOpen(false)} className="glass px-4 py-4">{i.label}</Link>)}
            {loginLabel && <Link href="/login" onClick={() => setOpen(false)} className="btn btn-primary mt-4">{loginLabel}</Link>}
          </nav>
        </div>
      )}
    </div>
  );
}
