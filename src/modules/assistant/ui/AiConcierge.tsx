'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { clsx } from 'clsx';
import {
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  Loader2,
  PartyPopper,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AssistantReply,
  OrderDraftView,
  OrderPaymentView,
  PublicCatalogProduct,
} from '@/modules/assistant/domain/types';
import { formatVnd } from '@/shared/lib/format';
import { OPEN_ASSISTANT_EVENT } from '@/shared/ui/Motion';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  securityBlocked?: boolean;
  recommendations?: PublicCatalogProduct[];
  orderDraft?: OrderDraftView | null;
  payment?: OrderPaymentView | null;
  quickLinks?: { label: string; href: string }[];
  suggestions?: string[];
}

/** Safe inline markdown renderer (**bold**, *italic*, `code`) without raw HTML injection. */
function renderSafeLines(text: string): ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
    return (
      <p key={lineIdx} className={lineIdx > 0 ? 'mt-1.5' : undefined}>
        {tokens.map((tok, i) => {
          if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
            return <strong key={i} className="font-semibold text-ink">{tok.slice(2, -2)}</strong>;
          }
          if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
            return <em key={i} className="italic text-ink/90">{tok.slice(1, -1)}</em>;
          }
          if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
            return (
              <code key={i} className="rounded bg-white/10 px-1 py-0.5 font-mono text-[11px] text-cyan">
                {tok.slice(1, -1)}
              </code>
            );
          }
          return <span key={i}>{tok}</span>;
        })}
      </p>
    );
  });
}

function LiveQrCard({
  payment,
  locale,
  t,
}: {
  payment: OrderPaymentView;
  locale: string;
  t: ReturnType<typeof useTranslations<'assistant'>>;
}) {
  const [status, setStatus] = useState(payment.status);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'PAID' || status === 'EXPIRED' || payment.free) return;
    const id = setInterval(async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(payment.code)}/status`, { cache: 'no-store' });
        if (res.ok) {
          const j = (await res.json()) as { status: string };
          if (j.status) setStatus(j.status);
        }
      } catch {
        /* ignore transient errors */
      }
    }, 4000);
    return () => clearInterval(id);
  }, [payment.code, payment.free, status]);

  async function copy(key: string, val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(key);
      setTimeout(() => setCopied(null), 1400);
    } catch {
      /* ignore */
    }
  }

  if (status === 'PAID' || payment.free) {
    return (
      <div className="mt-3 rounded-xl border border-ok/40 bg-ok/10 p-3.5 text-xs">
        <div className="flex items-center gap-2 font-bold text-ok">
          <PartyPopper size={16} />
          <span>{payment.free ? t('freeOrderDone') : t('paidDone')}</span>
        </div>
        <p className="mt-1 text-mute">
          {payment.code} · {formatVnd(payment.totalVnd, locale)}
        </p>
        <a href={payment.libraryHref} className="btn btn-primary mt-3 !min-h-8 w-full text-xs">
          {t('openLibrary')} <ArrowUpRight size={13} />
        </a>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-xl border border-cyan/30 bg-base/80 p-3.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display font-bold text-cyan">{t('qrTitle', { code: payment.code })}</span>
        <span className="font-bold text-ink">{formatVnd(payment.totalVnd, locale)}</span>
      </div>

      {payment.qrUrl && (
        <div className="mt-2.5 flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={payment.qrUrl}
            alt={`VietQR ${payment.code}`}
            width={168}
            height={168}
            className="rounded-lg bg-white p-1.5"
          />
        </div>
      )}

      <p className="mt-2 text-center text-[11px] text-mute">{t('scanQr')}</p>

      <div className="mt-2.5 space-y-1.5 rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-mute">{payment.bank}</span>
          <span className="font-mono text-ink">{payment.accountNo}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-mute">ND CK:</span>
          <button
            type="button"
            onClick={() => copy('code', payment.code)}
            className="inline-flex items-center gap-1 font-mono font-bold text-cyan hover:underline cursor-pointer"
          >
            {payment.code}
            {copied === 'code' ? <Check size={11} className="text-ok" /> : <Copy size={11} />}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-mute">VND:</span>
          <button
            type="button"
            onClick={() => copy('amt', String(payment.totalVnd))}
            className="inline-flex items-center gap-1 font-mono font-bold text-ink hover:text-cyan cursor-pointer"
          >
            {formatVnd(payment.totalVnd, locale)}
            {copied === 'amt' ? <Check size={11} className="text-ok" /> : <Copy size={11} />}
          </button>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-mute">
        <span className="inline-flex items-center gap-1.5">
          <Loader2 size={12} className="animate-spin text-cyan" />
          {t('waitingPay')}
        </span>
        <a href={payment.checkoutHref} className="font-semibold text-cyan hover:underline inline-flex items-center gap-0.5">
          {t('openCheckout')} <ArrowUpRight size={11} />
        </a>
      </div>
    </div>
  );
}

export function AiConcierge() {
  const locale = useLocale() === 'en' ? 'en' : 'vi';
  const pathname = usePathname() || '/';
  const t = useTranslations('assistant');

  const initialSuggestions =
    locale === 'en'
      ? [
          'How do I use AI skills & pay?',
          'Recommend a skill for slides/video',
          'Checkout Pro 1 year plan',
          'Do I need AI for my work?',
        ]
      : [
          'Hướng dẫn dùng skill & thanh toán QR',
          'Gợi ý skill làm slide hoặc video TikTok',
          'Chốt đơn gói Pro 1 năm',
          'Khi nào KHÔNG nên dùng AI?',
        ];

  const welcomeMsg = (): ChatMessage => ({
    id: 'welcome',
    role: 'assistant',
    text: t('welcome'),
    suggestions: initialSuggestions,
  });

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [welcomeMsg()]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [activeDraft, setActiveDraft] = useState<OrderDraftView | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    const onOpenEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ prompt?: string }>).detail;
      setOpen(true);
      if (detail?.prompt) {
        void sendMessage(detail.prompt);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_ASSISTANT_EVENT, onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_ASSISTANT_EVENT, onOpenEvent);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, pathname]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 60);
  }, [open]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, activeDraft]);

  async function sendMessage(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || sending) return;
    if (!rawText) setInput('');
    setOrderError(null);

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const history = messages
        .filter((m) => m.id !== 'welcome' && !m.securityBlocked)
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.text.slice(0, 500) }));

      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          locale,
          currentPath: pathname,
          history,
        }),
      });

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, role: 'assistant', text: t('errGeneric') },
        ]);
        return;
      }

      const data = (await res.json()) as AssistantReply;
      if (data.orderDraft) setActiveDraft(data.orderDraft);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          securityBlocked: data.securityBlocked,
          recommendations: data.recommendations,
          orderDraft: data.orderDraft ?? null,
          payment: data.payment ?? null,
          quickLinks: data.quickLinks,
          suggestions: data.suggestions,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: t('errGeneric') },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function mutateOrderCart(payload: {
    action: 'add' | 'remove' | 'apply_coupon' | 'remove_coupon';
    productId?: string;
    couponCode?: string;
  }) {
    setOrderBusy(true);
    setOrderError(null);
    try {
      const res = await fetch('/api/assistant/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, locale }),
      });
      const json = (await res.json()) as { draft?: OrderDraftView; error?: string };
      if (json.draft) setActiveDraft(json.draft);
      if (json.error) setOrderError(json.error);
    } catch {
      setOrderError(t('errGeneric'));
    } finally {
      setOrderBusy(false);
    }
  }

  async function quickOrderProduct(product: PublicCatalogProduct) {
    await mutateOrderCart({ action: 'add', productId: product.productId });
    setMessages((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}`,
        role: 'assistant',
        text:
          locale === 'en'
            ? `Added **${product.title}** (${formatVnd(product.priceVnd, locale)}) to your order draft below.`
            : `Đã thêm **${product.title}** (${formatVnd(product.priceVnd, locale)}) vào đơn nháp bên dưới.`,
      },
    ]);
  }

  async function confirmOrder() {
    if (!agreedTerms) {
      setOrderError(t('errTerms'));
      return;
    }
    setOrderBusy(true);
    setOrderError(null);
    try {
      const res = await fetch('/api/assistant/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm_order',
          locale,
          agreedToTerms: agreedTerms,
          couponCode: couponInput.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { payment?: OrderPaymentView; error?: string };
      if (!res.ok || !json.payment) {
        setOrderError(
          json.error === 'UNAUTHORIZED'
            ? t('errUnauthorized')
            : json.error === 'TERMS_REQUIRED'
              ? t('errTerms')
              : json.error || t('errGeneric'),
        );
        return;
      }
      setActiveDraft(null);
      setAgreedTerms(false);
      setCouponInput('');
      setMessages((prev) => [
        ...prev,
        {
          id: `pay-${Date.now()}`,
          role: 'assistant',
          text:
            locale === 'en'
              ? `Order **${json.payment!.code}** has been created! Scan the VietQR below to unlock automatically:`
              : `Đã chốt đơn **${json.payment!.code}** thành công! Quét mã VietQR bên dưới để hệ thống tự mở quyền sau ~30 giây:`,
          payment: json.payment,
        },
      ]);
    } catch {
      setOrderError(t('errGeneric'));
    } finally {
      setOrderBusy(false);
    }
  }

  const loginHref = `/${locale}/${locale === 'vi' ? 'dang-nhap' : 'login'}?next=${encodeURIComponent(pathname)}`;

  return (
    <div className="fixed bottom-4 right-4 z-40 sm:bottom-6 sm:right-6">
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('fabLabel')}
          className="group relative flex items-center gap-2.5 rounded-full border border-cyan/40 bg-navy-1/90 px-4 py-3 text-sm font-semibold text-ink shadow-[0_12px_34px_-8px_rgba(94,231,255,0.32)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan/70 hover:shadow-[0_14px_38px_-6px_rgba(94,231,255,0.45)] cursor-pointer"
        >
          <span className="ai-pulse-ring pointer-events-none absolute inset-0 rounded-full border border-cyan/45" aria-hidden />
          <span className="grid h-7 w-7 place-items-center rounded-full bg-cyan/15 text-cyan">
            <Bot size={16} />
          </span>
          <span>{t('fabLabel')}</span>
          <kbd className="hidden sm:inline rounded border border-white/15 px-1.5 py-0.5 font-mono text-[10px] text-mute">
            ⌘J
          </kbd>
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label={t('title')}
          className="glass-accent flex h-[min(640px,calc(100dvh-2rem))] w-[min(430px,calc(100vw-2rem))] flex-col overflow-hidden !bg-[#080f2a]/95 shadow-[0_24px_64px_-18px_rgba(4,8,24,0.8)]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-cyan/35 bg-cyan/12 text-cyan">
                <Bot size={18} />
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#080f2a] bg-ok" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate font-display text-sm font-bold text-ink">{t('title')}</h2>
                  <span
                    title={t('shieldLabel')}
                    className="inline-flex items-center gap-1 rounded-full border border-ok/35 bg-ok/10 px-1.5 py-0.5 text-[10px] font-semibold text-ok"
                  >
                    <ShieldCheck size={10} />
                    Guard
                  </span>
                </div>
                <p className="truncate text-[11px] text-mute">{t('subtitle')}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setMessages([welcomeMsg()]);
                  setActiveDraft(null);
                  setOrderError(null);
                }}
                className="rounded-lg p-1.5 text-mute hover:bg-white/5 hover:text-ink transition-colors cursor-pointer"
                title={t('reset')}
                aria-label={t('reset')}
              >
                <RotateCcw size={14} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-mute hover:bg-white/5 hover:text-ink transition-colors cursor-pointer"
                aria-label={t('close')}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3.5 text-[13px] leading-relaxed">
            {messages.map((m) => (
              <div key={m.id} className={clsx('flex flex-col', m.role === 'user' ? 'items-end' : 'items-start')}>
                <div
                  className={clsx(
                    'max-w-[92%] rounded-2xl px-3.5 py-2.5',
                    m.role === 'user'
                      ? 'bg-cyan/18 border border-cyan/35 text-ink'
                      : m.securityBlocked
                        ? 'border border-amber/45 bg-amber/10 text-ink'
                        : 'border border-white/10 bg-white/[0.04] text-[#dce3ff]',
                  )}
                >
                  {m.securityBlocked && (
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-amber">
                      <ShieldAlert size={14} />
                      <span>{t('shieldLabel')}</span>
                    </div>
                  )}
                  <div>{renderSafeLines(m.text)}</div>

                  {/* Product Recommendations */}
                  {m.recommendations && m.recommendations.length > 0 && (
                    <div className="mt-2.5 space-y-2">
                      {m.recommendations.map((rec) => (
                        <div
                          key={rec.productId}
                          className="rounded-xl border border-white/12 bg-base/70 p-2.5 transition-colors hover:border-cyan/35"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono text-[10px] uppercase tracking-wider text-cyan">
                                {rec.kind}
                              </span>
                              <p className="truncate font-semibold text-ink">{rec.title}</p>
                            </div>
                            <span className="shrink-0 font-bold text-xs text-ink tabular-nums">
                              {rec.isFree ? (
                                <span className="text-ok">Free</span>
                              ) : (
                                formatVnd(rec.priceVnd, locale)
                              )}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11.5px] text-mute">{rec.subtitle}</p>
                          <div className="mt-2 flex items-center gap-1.5">
                            <a
                              href={rec.href}
                              className="btn btn-ghost !min-h-7 !px-2.5 text-[11px]"
                            >
                              {t('viewDetail')} <ArrowUpRight size={11} />
                            </a>
                            {!rec.isFree && (
                              <button
                                type="button"
                                disabled={orderBusy}
                                onClick={() => void quickOrderProduct(rec)}
                                className="btn btn-primary !min-h-7 !px-2.5 text-[11px] cursor-pointer"
                              >
                                <ShoppingBag size={11} />
                                {t('quickOrder')}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Links */}
                  {m.quickLinks && m.quickLinks.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {m.quickLinks.map((lnk) => (
                        <a
                          key={lnk.href}
                          href={lnk.href}
                          className="inline-flex items-center gap-1 rounded-full border border-cyan/30 bg-cyan/10 px-2.5 py-1 text-[11px] font-medium text-cyan hover:bg-cyan/18"
                        >
                          {lnk.label} <ArrowUpRight size={11} />
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Live Payment QR Card */}
                  {m.payment && <LiveQrCard payment={m.payment} locale={locale} t={t} />}
                </div>

                {/* Suggestion chips */}
                {m.role === 'assistant' && m.suggestions && m.suggestions.length > 0 && m.id === messages[messages.length - 1]?.id && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void sendMessage(s)}
                        className="rounded-full border border-white/12 bg-white/[0.03] px-2.5 py-1 text-[11px] text-mute transition-colors hover:border-cyan/45 hover:text-cyan cursor-pointer"
                      >
                        <Sparkles size={10} className="mr-1 inline text-cyan" />
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Active Express Order Draft Card */}
            {activeDraft && activeDraft.items.length > 0 && (
              <div className="rounded-xl border border-cyan/35 bg-base/85 p-3 text-xs">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="inline-flex items-center gap-1.5 font-display font-bold text-cyan">
                    <ShoppingBag size={14} />
                    {t('draftTitle')}
                  </span>
                  <span className="font-bold text-ink tabular-nums">{formatVnd(activeDraft.totalVnd, locale)}</span>
                </div>

                <ul className="mt-2 space-y-1.5">
                  {activeDraft.items.map((item) => (
                    <li key={item.productId} className="flex items-center justify-between gap-2">
                      <span className="truncate text-ink/90">{item.name}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={clsx('tabular-nums', item.owned ? 'line-through text-mute' : 'font-semibold')}>
                          {formatVnd(item.priceVnd, locale)}
                        </span>
                        <button
                          type="button"
                          disabled={orderBusy}
                          onClick={() => void mutateOrderCart({ action: 'remove', productId: item.productId })}
                          className="text-mute hover:text-danger cursor-pointer"
                          aria-label="Remove"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Coupon */}
                <div className="mt-2.5 border-t border-white/10 pt-2">
                  {activeDraft.couponCode ? (
                    <div className="flex items-center justify-between text-ok">
                      <span className="inline-flex items-center gap-1">
                        <Tag size={12} /> {activeDraft.couponCode} (−{formatVnd(activeDraft.discountVnd, locale)})
                      </span>
                      <button
                        type="button"
                        disabled={orderBusy}
                        onClick={() => void mutateOrderCart({ action: 'remove_coupon' })}
                        className="text-mute underline hover:text-ink cursor-pointer"
                      >
                        {t('removeCoupon')}
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder={t('couponPh')}
                        maxLength={30}
                        className="input !min-h-8 !py-1 font-mono text-[11px] uppercase"
                      />
                      <button
                        type="button"
                        disabled={orderBusy || !couponInput.trim()}
                        onClick={() => void mutateOrderCart({ action: 'apply_coupon', couponCode: couponInput.trim() })}
                        className="btn btn-ghost !min-h-8 !px-2.5 text-[11px] shrink-0 cursor-pointer"
                      >
                        {t('apply')}
                      </button>
                    </div>
                  )}
                  {activeDraft.couponError && <p className="mt-1 text-[11px] text-danger">{activeDraft.couponError}</p>}
                </div>

                {orderError && <p className="mt-2 text-[11px] text-danger">{orderError}</p>}

                {activeDraft.requiresLogin ? (
                  <a href={loginHref} className="btn btn-primary mt-3 !min-h-9 w-full text-xs">
                    {t('loginToOrder')} <ArrowUpRight size={13} />
                  </a>
                ) : (
                  <div className="mt-3 space-y-2">
                    <label className="flex items-start gap-2 text-[11px] text-mute cursor-pointer">
                      <input
                        type="checkbox"
                        checked={agreedTerms}
                        onChange={(e) => setAgreedTerms(e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 accent-cyan"
                      />
                      <span>{t('agreeTerms')}</span>
                    </label>
                    <button
                      type="button"
                      disabled={orderBusy || !activeDraft.canCheckout}
                      onClick={() => void confirmOrder()}
                      className="btn btn-primary !min-h-9 w-full text-xs cursor-pointer"
                    >
                      {orderBusy ? t('confirming') : t('confirmOrder')}
                    </button>
                  </div>
                )}
              </div>
            )}

            {sending && (
              <div className="flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 w-fit">
                <span className="typing-dot-1 h-1.5 w-1.5 rounded-full bg-cyan" />
                <span className="typing-dot-2 h-1.5 w-1.5 rounded-full bg-cyan" />
                <span className="typing-dot-3 h-1.5 w-1.5 rounded-full bg-cyan" />
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-white/10 bg-base/60 p-3"
          >
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={1000}
                placeholder={t('placeholder')}
                className="input !min-h-10 text-xs"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label={t('send')}
                className="btn btn-primary !min-h-10 !px-3.5 shrink-0 cursor-pointer"
              >
                <Send size={15} />
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
