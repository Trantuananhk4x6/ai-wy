'use client';
import { useMemo, useState } from 'react';
import { Check, Copy, Download, Lock } from 'lucide-react';
import { trackCopyAction } from '../actions';

type Labels = { copy: string; copied: string; fillForm: string; locked: string; loginToCopy: string; downloadMd?: string };

function toSlug(title?: string) {
  if (!title) return 'skill';
  const s = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return s || 'skill';
}

/** Khối câu lệnh: tô màu biến {{...}}, form điền biến → câu lệnh hoàn chỉnh (FR-PLY-01), nút sao chép */
export function PromptBlock({ skillId, body, mode, canCopy, labels, loginHref, downloadTitle }: {
  skillId: string; body: string; mode: 'full' | 'preview' | 'locked'; canCopy: boolean; labels: Labels; loginHref: string; downloadTitle?: string;
}) {
  const vars = useMemo(() => [...new Set([...body.matchAll(/\{\{\s*([\w]+)\s*\}\}/g)].map((m) => m[1]))], [body]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const rendered = body.replace(/\{\{\s*([\w]+)\s*\}\}/g, (_, k) => values[k]?.trim() || `{{${k}}}`);

  async function copy() {
    await navigator.clipboard.writeText(rendered);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    trackCopyAction(skillId).catch(() => {});
  }

  function downloadMd() {
    const content = downloadTitle ? `# ${downloadTitle}\n\n${rendered}` : rendered;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${toSlug(downloadTitle)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const parts = rendered.split(/(\{\{[\w]+\}\})/g);
  return (
    <div className="glass overflow-hidden">
      {mode === 'full' && vars.length > 0 && (
        <div className="border-b border-white/10 p-4">
          <p className="mb-3 text-sm font-semibold">{labels.fillForm}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {vars.map((v) => (
              <label key={v} className="text-xs text-mute">
                <span className="font-mono">{v}</span>
                <textarea rows={2} className="input mt-1 text-sm" value={values[v] ?? ''} onChange={(e) => setValues((s) => ({ ...s, [v]: e.target.value }))} />
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="relative">
        <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap break-words p-5 font-mono text-[13px] leading-relaxed text-[#d6defc]">
          {parts.map((p, i) => /^\{\{[\w]+\}\}$/.test(p) ? <span key={i} className="rounded bg-cyan/15 px-1 text-cyan">{p}</span> : <span key={i}>{p}</span>)}
        </pre>
        {mode !== 'full' && (
          <div className="absolute inset-x-0 bottom-0 flex h-40 items-end justify-center bg-gradient-to-t from-[#0b1233] via-[#0b1233]/90 to-transparent p-5">
            <p className="inline-flex items-center gap-2 text-sm text-mute"><Lock size={14} className="text-amber" />{labels.locked}</p>
          </div>
        )}
      </div>
      {mode === 'full' && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 p-3">
          {canCopy ? (
            <>
              {labels.downloadMd && (
                <button type="button" onClick={downloadMd} className="btn btn-ghost !min-h-9 text-sm">
                  <Download size={14} />{labels.downloadMd}
                </button>
              )}
              <button type="button" onClick={copy} className="btn btn-primary !min-h-9 text-sm">
                {copied ? <><Check size={14} />{labels.copied}</> : <><Copy size={14} />{labels.copy}</>}
              </button>
            </>
          ) : (
            <a href={loginHref} className="btn btn-ghost !min-h-9 text-sm">{labels.loginToCopy}</a>
          )}
        </div>
      )}
    </div>
  );
}
