'use client';
import { useEffect, useState } from 'react';
import { Check, Copy, Loader2, PartyPopper } from 'lucide-react';

type Dict = Record<string, string>;

export function QRPanel(props: { code: string; qrUrl: string; amount: string; totalVnd: number; bank: string; accountNo: string; holder: string; expiresAt: string; initialStatus: string; t: Dict; libraryHref: string; locale: string }) {
  const { t } = props;
  const [status, setStatus] = useState(props.initialStatus);
  const [paidVnd, setPaidVnd] = useState(0);
  const [left, setLeft] = useState(() => new Date(props.expiresAt).getTime() - Date.now());
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'PAID' || status === 'EXPIRED') return;
    const tick = setInterval(() => setLeft(new Date(props.expiresAt).getTime() - Date.now()), 1000);
    const poll = setInterval(async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/orders/${props.code}/status`, { cache: 'no-store' });
        if (r.ok) { const j = await r.json(); setStatus(j.status); setPaidVnd(j.paidVnd); }
      } catch { /* thử lại lần sau */ }
    }, 3000);
    return () => { clearInterval(tick); clearInterval(poll); };
  }, [status, props.code, props.expiresAt]);

  const fmt = (n: number) => new Intl.NumberFormat(props.locale === 'vi' ? 'vi-VN' : 'en-US', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n);
  async function copy(k: string, v: string) { await navigator.clipboard.writeText(v); setCopied(k); setTimeout(() => setCopied(null), 1500); }

  if (status === 'PAID') {
    return (
      <div className="glass relative overflow-hidden p-10 text-center">
        <div className="absolute inset-0 animate-pulse bg-[radial-gradient(circle_at_center,rgba(110,242,181,0.18),transparent_60%)]" aria-hidden />
        <PartyPopper className="relative mx-auto text-ok" size={40} />
        <h2 className="relative mt-4 text-2xl font-extrabold">{t.paid}</h2>
        <p className="relative mt-2 text-mute">{t.paidDesc}</p>
        <a href={props.libraryHref} className="btn btn-primary relative mt-6">{t.goLearn}</a>
      </div>
    );
  }
  if (status === 'EXPIRED' || left <= 0) {
    return <div className="glass p-8 text-center text-amber">{t.expired}</div>;
  }
  const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);
  const rows: [string, string, string][] = [[t.bank, props.bank, 'bank'], [t.account, props.accountNo, 'acc'], [t.holder, props.holder, 'holder'], [t.amount, props.amount, 'amount'], [t.content, props.code, 'code']];
  return (
    <div className="glass grid gap-6 p-6 md:grid-cols-[280px_1fr]">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={props.qrUrl} alt={`VietQR ${props.code}`} width={280} height={320} className="mx-auto rounded-xl bg-white p-2" />
        <p className="mt-3 text-sm text-mute">{t.scan}</p>
      </div>
      <div className="space-y-3">
        {status === 'PARTIAL' && <p className="rounded-lg border border-amber/40 bg-amber/10 p-3 text-sm text-amber">{t.partial.replace('{paid}', fmt(paidVnd)).replace('{left}', fmt(props.totalVnd - paidVnd))}</p>}
        {rows.map(([label, value, key]) => (
          <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 px-4 py-3">
            <div><p className="text-xs text-mute">{label}</p><p className={`font-semibold ${key === 'code' || key === 'amount' ? 'text-cyan text-lg' : ''}`}>{value}</p></div>
            {key !== 'bank' && key !== 'holder' && (
              <button onClick={() => copy(key, key === 'amount' ? String(props.totalVnd - paidVnd) : value)} className="btn btn-ghost !min-h-8 !px-2 text-xs" aria-label={t.copy}>{copied === key ? <Check size={14} /> : <Copy size={14} />}</button>
            )}
          </div>
        ))}
        <p className="text-xs text-amber">{t.keepContent}</p>
        <div className="flex items-center justify-between rounded-lg bg-white/5 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2"><Loader2 size={16} className="animate-spin text-cyan" />{t.waiting}</span>
          <span className="font-mono">{t.expiresIn} {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}</span>
        </div>
      </div>
    </div>
  );
}
