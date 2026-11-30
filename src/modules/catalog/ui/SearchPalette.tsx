'use client';
import { useEffect, useRef, useState } from 'react';
import { useLocale } from 'next-intl';
import { Search } from 'lucide-react';

type Kind = 'skill' | 'course' | 'resource' | 'bundle' | 'post';
type Hit = { type: Kind; title: string; url: string; summary: string; isFree: boolean };

/** Tìm nhanh ⌘K / Ctrl+K, có tab loại và điều hướng bằng bàn phím (FR-CAT-10) */
export function SearchPalette({ placeholder }: { placeholder: string }) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'all' | Kind>('all');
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
        const body = await r.json() as { hits?: Hit[] };
        setHits(Array.isArray(body.hits) ? body.hits : []); setActive(0);
      } catch { /* bỏ qua */ }
    }, 150);
    return () => { clearTimeout(id); c.abort(); };
  }, [q, open, locale]);

  const shown = hits.filter((h) => tab === 'all' || h.type === tab);
  const labels = locale === 'vi'
    ? { all: 'Tất cả', skill: 'Skill', course: 'Khóa học', resource: 'Tài nguyên', bundle: 'Combo', post: 'Bài viết', none: 'Không có kết quả', seeAll: 'Xem tất cả kết quả' }
    : { all: 'All', skill: 'Skills', course: 'Courses', resource: 'Resources', bundle: 'Bundles', post: 'Articles', none: 'No results', seeAll: 'See all results' };
  const searchPath = `/${locale}/${locale === 'vi' ? 'tim-kiem' : 'search'}?q=${encodeURIComponent(q)}`;

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn btn-ghost !min-h-10 !px-3 whitespace-nowrap text-xs text-mute" aria-label={placeholder}>
        <Search size={14} /><span className="hidden max-w-40 truncate md:inline">{placeholder}</span><kbd className="hidden md:inline rounded border border-white/15 px-1.5 text-[10px]">⌘K</kbd>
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
                  // Enter khi chua chon gi -> sang trang ket qua day du, khong de nguoi dung cut duong
                  if (e.key === 'Enter') window.location.href = shown[active]?.url ?? searchPath;
                }} />
            </div>
            <div className="flex gap-1 px-3 pt-3 text-xs">
              {(['all', 'skill', 'course', 'bundle', 'resource', 'post'] as const).map((k) => (
                <button key={k} onClick={() => setTab(k)} className={`rounded-full px-3 py-1 ${tab === k ? 'bg-cyan/15 text-cyan' : 'text-mute hover:text-ink'}`}>{labels[k]}</button>
              ))}
            </div>
            <ul className="max-h-[50vh] overflow-y-auto p-2">
              {shown.length === 0 && <li className="p-4 text-sm text-mute">{labels.none}</li>}
              {shown.map((h, i) => (
                <li key={h.url}>
                  <a href={h.url} onMouseEnter={() => setActive(i)} className={`block rounded-lg px-3 py-2.5 ${i === active ? 'bg-white/8' : ''}`}>
                    <span className="text-[10px] uppercase tracking-wider text-cyan">{labels[h.type]}</span>
                    <div className="font-medium">{h.title}</div>
                    <div className="line-clamp-1 text-xs text-mute">{h.summary}</div>
                  </a>
                </li>
              ))}
            </ul>
            {q.trim() && (
              <a href={searchPath} className="block border-t border-white/10 px-4 py-3 text-center text-xs text-cyan hover:bg-white/5">
                {labels.seeAll} →
              </a>
            )}
          </div>
        </div>
      )}
    </>
  );
}
