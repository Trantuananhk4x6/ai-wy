'use client';
import { useState } from 'react';
import { judge, type Answers } from '../domain/need-ai';
import { logToolUsageAction } from '../actions';
import { CheckCircle2, ShieldAlert, UserCheck } from 'lucide-react';

type Dict = Record<string, string>;
const REASONS: Record<string, { vi: string; en: string }> = {
  repeatable: { vi: 'Việc lặp lại nhiều và có quy tắc – AI tiết kiệm thời gian thật.', en: 'Frequent, rule-based task – AI saves real time.' },
  rare: { vi: 'Việc hiếm khi làm – công viết câu lệnh có thể lớn hơn lợi ích.', en: 'Rare task – writing the prompt may cost more than it saves.' },
  short: { vi: 'Tự làm dưới 5 phút – thường nhanh hơn soạn câu lệnh và kiểm tra kết quả.', en: 'Under 5 minutes manually – often faster than prompting and checking.' },
  noVerify: { vi: 'Bạn không tự kiểm tra được kết quả – AI có thể sai rất tự tin.', en: 'You cannot verify the output – AI can be confidently wrong.' },
  highRisk: { vi: 'Sai sẽ gây hậu quả nghiêm trọng, khó đảo ngược.', en: 'Mistakes would be serious and hard to reverse.' },
  sensitive: { vi: 'Có dữ liệu nhạy cảm – không đưa vào công cụ AI chưa được công ty duyệt.', en: 'Sensitive data – do not paste into unapproved AI tools.' },
};

export function NeedAiTool({ t, locale, suggestions }: { t: Dict; locale: string; suggestions: { title: string; url: string }[] }) {
  const [task, setTask] = useState('');
  const [a, setA] = useState<Partial<Answers>>({});
  const [result, setResult] = useState<ReturnType<typeof judge> | null>(null);
  const qs: { key: keyof Answers; label: string; opts: [string, string][] }[] = [
    { key: 'freq', label: t.q1, opts: [['often', t.o_often], ['weekly', t.o_weekly], ['rare', t.o_rare]] },
    { key: 'risk', label: t.q2, opts: [['low', t.o_low], ['mid', t.o_mid], ['high', t.o_high]] },
    { key: 'sensitive', label: t.q3, opts: [['no', t.o_no], ['some', t.o_some], ['yes', t.o_yes]] },
    { key: 'rules', label: t.q4, opts: [['yes', t.o_yes], ['some', t.o_some], ['no', t.o_no]] },
    { key: 'verify', label: t.q5, opts: [['yes', t.o_yes], ['some', t.o_some], ['no', t.o_no]] },
    { key: 'time', label: t.q6, opts: [['short', t.o_short], ['medium', t.o_medium], ['long', t.o_long]] },
  ];
  const complete = qs.every((q) => a[q.key]);
  const lang = locale === 'vi' ? 'vi' : 'en';

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete) return;
    const r = judge(a as Answers);
    setResult(r);
    logToolUsageAction('need-ai', r.verdict).catch(() => {});
  }

  const V = result && ({ use: { Icon: CheckCircle2, c: 'text-ok border-ok/40 bg-ok/5', title: t.r_use, d: t.r_use_d }, review: { Icon: UserCheck, c: 'text-amber border-amber/40 bg-amber/5', title: t.r_review, d: t.r_review_d }, no: { Icon: ShieldAlert, c: 'text-danger border-danger/40 bg-danger/5', title: t.r_no, d: t.r_no_d } } as const)[result.verdict];

  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="block">
        <span className="text-sm font-semibold">{t.task}</span>
        <input className="input mt-2" value={task} onChange={(e) => setTask(e.target.value)} placeholder={t.taskPh} />
      </label>
      {qs.map((q) => (
        <fieldset key={q.key} className="glass p-4">
          <legend className="sr-only">{q.label}</legend>
          <p className="text-sm font-semibold">{q.label}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {q.opts.map(([v, label]) => (
              <button type="button" key={v} onClick={() => setA((s) => ({ ...s, [q.key]: v }))}
                className={`rounded-full border px-4 py-2 text-sm ${a[q.key] === v ? 'border-cyan/60 bg-cyan/15 text-cyan' : 'border-white/10 text-mute hover:text-ink'}`}>{label}</button>
            ))}
          </div>
        </fieldset>
      ))}
      <button className="btn btn-primary w-full sm:w-auto" disabled={!complete}>{t.check}</button>

      {result && V && (
        <div className={`rounded-xl border p-6 ${V.c}`} aria-live="polite">
          <p className="flex items-center gap-2 text-2xl font-extrabold"><V.Icon />{V.title}</p>
          {task && <p className="mt-1 text-sm text-mute">“{task}”</p>}
          <p className="mt-3 text-ink">{V.d}</p>
          {result.reasons.length > 0 && (
            <>
              <p className="mt-4 text-sm font-semibold text-ink">{t.reasons}</p>
              <ul className="mt-1 list-disc pl-5 text-sm text-mute">{result.reasons.map((r) => <li key={r}>{REASONS[r]?.[lang]}</li>)}</ul>
            </>
          )}
          {result.verdict !== 'no' && suggestions.length > 0 && (
            <>
              <p className="mt-4 text-sm font-semibold text-ink">{t.suggested}</p>
              <div className="mt-2 flex flex-wrap gap-2">{suggestions.map((s) => <a key={s.url} href={s.url} className="glass glass-hover px-3 py-1.5 text-sm text-ink">{s.title}</a>)}</div>
            </>
          )}
        </div>
      )}
    </form>
  );
}
