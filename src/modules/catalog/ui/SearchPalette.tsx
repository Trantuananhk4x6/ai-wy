'use client';
import { useEffect, useRef, useState } from 'react';
import { useLocale } from 'next-intl';
import { Search } from 'lucide-react';

type Hit = { type: 'skill' | 'course'; title: string; url: string; summary: string };

/** Tìm nhanh ⌘K / Ctrl+K, có tab loại và điều hướng bằng bàn phím (FR-CAT-10) */
export function SearchPalette({ placeholder }: { placeholder: string }) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'all' | 'skill' | 'course'>('all');
  const [hits, setHits] = useState<Hit[]>([]);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 10); }, [open]);
  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?locale=${locale}&q=${encodeURIComponent(q)}`, { signal: c.signal });
        setHits(await r.json()); setActive(0);
      } catch { /* bỏ qua */ }
    }, 150);
    return () => { clearTimeout(id); c.abort(); };
  }, [q, open, locale]);

  const shown = hits.filter((h) => tab === 'all' || h.type === tab);
  const labels = locale === 'vi' ? { all: 'Tất cả', skill: 'Skill', course: 'Khóa học', none: 'Không có kết quả' } : { all: 'All', skill: 'Skills', course: 'Courses', none: 'No results' };

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn btn-ghost !min-h-9 !px-3 text-xs text-mute" aria-label={placeholder}>
        <Search size={14} /><span className="hidden md:inline">{placeholder}</span><kbd className="hidden md:inline rounded border border-white/15 px-1.5 text-[10px]">⌘K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm p-4 pt-[12vh]" onClick={() => setOpen(false)}>
          <div className="glass mx-auto max-w-xl overflow-hidden !bg-[#0b1233]/95" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal>
            <div className="flex items-center gap-2 border-b border-white/10 px-4">
              <Search size={16} className="text-mute" />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder}
                className="h-14 w-full bg-transparent outline-none"
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, shown.length - 1)); }
                  if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                  if (e.key === 'Enter' && shown[active]) window.location.href = shown[active].url;
                }} />
            </div>
            <div className="flex gap-1 px-3 pt-3 text-xs">
              {(['all', 'skill', 'course'] as const).map((k) => (
                <button key={k} onClick={() => setTab(k)} className={`rounded-full px-3 py-1 ${tab === k ? 'bg-cyan/15 text-cyan' : 'text-mute hover:text-ink'}`}>{labels[k]}</button>
              ))}
            </div>
            <ul className="max-h-[50vh] overflow-y-auto p-2">
              {shown.length === 0 && <li className="p-4 text-sm text-mute">{labels.none}</li>}
              {shown.map((h, i) => (
                <li key={h.url}>
                  <a href={h.url} onMouseEnter={() => setActive(i)} className={`block rounded-lg px-3 py-2.5 ${i === active ? 'bg-white/8' : ''}`}>
                    <span className="text-[10px] uppercase tracking-wider text-cyan">{h.type === 'skill' ? labels.skill : labels.course}</span>
                    <div className="font-medium">{h.title}</div>
                    <div className="line-clamp-1 text-xs text-mute">{h.summary}</div>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
