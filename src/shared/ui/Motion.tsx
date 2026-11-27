'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { Bot, Check, Copy, Play, Sparkles } from 'lucide-react';

export const OPEN_ASSISTANT_EVENT = 'wyskil:open-assistant';

export function dispatchOpenAssistant(prompt?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_ASSISTANT_EVENT, { detail: { prompt } }));
}

export function AmbientBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className="ambient-orb-1 absolute -left-24 top-[14%] h-80 w-80 rounded-full bg-cyan/[0.065] blur-[90px]" />
      <div className="ambient-orb-2 absolute -right-24 top-[42%] h-96 w-96 rounded-full bg-violet/[0.08] blur-[105px]" />
      <div className="ambient-orb-1 absolute left-[35%] bottom-[-8%] h-72 w-72 rounded-full bg-amber/[0.035] blur-[95px]" />
    </div>
  );
}

export function Reveal({
  children,
  delayMs = 0,
  className,
}: {
  children: ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={clsx('reveal', visible && 'reveal-visible', className)}
    >
      {children}
    </div>
  );
}

export function Spotlight({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  }

  return (
    <div ref={ref} onPointerMove={onPointerMove} className={clsx('spotlight-surface', className)}>
      {children}
    </div>
  );
}

export function CountUp({ value, durationMs = 700 }: { value: number; durationMs?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(value);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || value <= 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') {
      setDisplay(value);
      return;
    }

    const startAnim = () => {
      if (started.current) return;
      started.current = true;
      const start = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - start) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(Math.round(eased * value));
        if (progress < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          startAnim();
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [value, durationMs]);

  return (
    <span ref={ref} className="tabular-nums">
      {display}
    </span>
  );
}

export function OpenAssistantButton({
  label,
  prompt,
  className,
  variant = 'ghost',
}: {
  label: string;
  prompt?: string;
  className?: string;
  variant?: 'ghost' | 'primary' | 'pill';
}) {
  const base =
    variant === 'primary'
      ? 'btn btn-primary'
      : variant === 'pill'
        ? 'pill hover:border-cyan/50 hover:text-cyan cursor-pointer'
        : 'btn btn-ghost';

  return (
    <button type="button" onClick={() => dispatchOpenAssistant(prompt)} className={clsx(base, className)}>
      <Bot size={15} className="shrink-0 text-cyan" />
      <span>{label}</span>
    </button>
  );
}

type StudioTab = {
  id: 'video' | 'ppt' | 'ui';
  label: string;
  file: string;
  meta: string;
  metaTone: string;
  code: string;
  aiPrompt: string;
};

export function HeroStudioInteractive({
  title,
  sub,
  tabs,
  askAiLabel,
}: {
  title: string;
  sub: string;
  tabs: { video: string; ppt: string; ui: string };
  askAiLabel: string;
}) {
  const items: StudioTab[] = [
    {
      id: 'video',
      label: tabs.video,
      file: 'HookReel.tsx · Remotion 4',
      meta: '1080×1920 · 60fps',
      metaTone: 'text-ok',
      code: `<Sequence from={0} durationInFrames={90}>\n  <SpringTitle text="Hook 3s" damping={14} />\n</Sequence>\n$ npx remotion render HookReel out.mp4`,
      aiPrompt: 'Gợi ý skill dựng video ngắn hoặc kịch bản TikTok giúp tôi',
    },
    {
      id: 'ppt',
      label: tabs.ppt,
      file: 'pitch-deck.skill.md',
      meta: '10 slides · ≤18w/slide',
      metaTone: 'text-cyan',
      code: `01_Hook     → 1 metric + bold tension\n02_Problem  → cost of status quo\n03_Proof    → real output screenshot\n04_Ask      → clear next milestone`,
      aiPrompt: 'Gợi ý skill làm slide thuyết trình & Pitch Deck',
    },
    {
      id: 'ui',
      label: tabs.ui,
      file: 'taste-ui.tokens.css',
      meta: 'Navy Aurora · Zero slop',
      metaTone: 'text-violet',
      code: `--font-display: "Bricolage Grotesque";\n--surface-glass: 1px hairline + inner top;\nrule: "no generic purple hero gradients";\ncheck: "contrast >= 4.5:1 · reduced-motion"`,
      aiPrompt: 'Tìm tài nguyên vibe coding & UI design trên Wyskil',
    },
  ];

  const [activeId, setActiveId] = useState<'video' | 'ppt' | 'ui'>('video');
  const [typedLen, setTypedLen] = useState(999);
  const [copied, setCopied] = useState(false);

  const current = items.find((t) => t.id === activeId) ?? items[0];

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTypedLen(current.code.length);
      return;
    }
    setTypedLen(0);
    const id = setInterval(() => {
      setTypedLen((n) => {
        if (n >= current.code.length) {
          clearInterval(id);
          return n;
        }
        return n + 5;
      });
    }, 18);
    return () => clearInterval(id);
  }, [activeId, current.code]);

  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(current.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="relative">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-danger/75" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-ok/75" />
          </span>
          <span className="ml-1 font-display text-xs font-bold tracking-tight text-ink">{title}</span>
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-cyan/90">
          <span className="relative flex h-2 w-2">
            <span className="ai-pulse-ring absolute inset-0 rounded-full bg-ok" />
            <span className="relative h-2 w-2 rounded-full bg-ok" />
          </span>
          {sub}
        </span>
      </div>

      <div className="mt-3.5 grid grid-cols-3 gap-1.5" role="tablist" aria-label={title}>
        {items.map((tab) => {
          const isActive = tab.id === activeId;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveId(tab.id)}
              className={clsx(
                'truncate rounded-lg border px-2.5 py-2 text-center text-[11px] font-semibold transition-all duration-200 cursor-pointer',
                isActive
                  ? 'border-cyan/45 bg-cyan/12 text-cyan shadow-[inset_0_1px_0_rgba(159,233,255,0.22)]'
                  : 'border-white/10 bg-white/[0.03] text-mute hover:border-white/20 hover:text-ink',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="mt-3 rounded-xl border border-white/10 bg-base/85 p-3.5 font-mono text-[11.5px] leading-relaxed">
        <div className="flex items-center justify-between gap-2 text-[10.5px] text-mute">
          <span className="truncate">{current.file}</span>
          <div className="flex items-center gap-2 shrink-0">
            <span className={current.metaTone}>{current.meta}</span>
            <button
              type="button"
              onClick={() => setTypedLen(0)}
              className="rounded border border-white/10 p-1 text-mute hover:border-cyan/40 hover:text-cyan transition-colors cursor-pointer"
              aria-label="Replay"
            >
              <Play size={10} />
            </button>
            <button
              type="button"
              onClick={copySnippet}
              className="rounded border border-white/10 p-1 text-mute hover:border-cyan/40 hover:text-cyan transition-colors cursor-pointer"
              aria-label="Copy"
            >
              {copied ? <Check size={10} className="text-ok" /> : <Copy size={10} />}
            </button>
          </div>
        </div>
        <pre className="mt-2.5 min-h-[5.4rem] overflow-x-auto text-[#d7e6ff]">
          <code>
            {current.code.slice(0, typedLen)}
            {typedLen < current.code.length && (
              <span className="ml-0.5 inline-block h-3.5 w-1.5 align-middle bg-cyan animate-pulse" />
            )}
          </code>
        </pre>
        <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2.5 font-sans">
          <span className="inline-flex items-center gap-1 text-[11px] text-mute">
            <Sparkles size={11} className="text-cyan" />
            Wyskil AI Ready
          </span>
          <button
            type="button"
            onClick={() => dispatchOpenAssistant(current.aiPrompt)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan hover:underline cursor-pointer"
          >
            <Bot size={12} />
            {askAiLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
