// Luật chấm “Việc này có cần AI không?” – chạy bằng luật, không tốn tiền gọi AI (FR-TOOL-01)
export type Answers = { freq: 'often' | 'weekly' | 'rare'; risk: 'low' | 'mid' | 'high'; sensitive: 'yes' | 'some' | 'no'; rules: 'yes' | 'some' | 'no'; verify: 'yes' | 'some' | 'no'; time: 'short' | 'medium' | 'long' };
export type Verdict = 'use' | 'review' | 'no';

export function judge(a: Answers): { verdict: Verdict; score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  score += { often: 3, weekly: 2, rare: -1 }[a.freq];
  if (a.freq === 'rare') reasons.push('rare');
  score += { short: -2, medium: 1, long: 2 }[a.time];
  if (a.time === 'short') reasons.push('short');
  score += { yes: 2, some: 1, no: -1 }[a.rules];
  score += { yes: 2, some: 0, no: -3 }[a.verify];
  if (a.verify === 'no') reasons.push('noVerify');
  score += { low: 1, mid: -1, high: -4 }[a.risk];
  if (a.risk === 'high') reasons.push('highRisk');
  score += { yes: -4, some: -2, no: 0 }[a.sensitive];
  if (a.sensitive !== 'no') reasons.push('sensitive');
  if (a.risk === 'high' && a.verify === 'no') return { verdict: 'no', score, reasons };
  if (a.sensitive === 'yes' && a.risk !== 'low') return { verdict: 'no', score, reasons };
  const verdict: Verdict = score >= 5 ? 'use' : score >= 0 ? 'review' : 'no';
  if (verdict === 'use') reasons.unshift('repeatable');
  return { verdict, score, reasons };
}
