export type AccessMode = 'FREE' | 'PREVIEW' | 'PAID';
export type PromptMode = 'full' | 'preview' | 'locked';

/**
 * Quyết định phần câu lệnh được phép gửi xuống trình duyệt (NFR-07).
 * Nội dung bị khóa KHÔNG bao giờ rời máy chủ.
 */
export function visiblePrompt(body: string, accessMode: AccessMode, hasAccess: boolean): { body: string; mode: PromptMode } {
  if (hasAccess || accessMode === 'FREE') return { body, mode: 'full' };
  const lines = body.split('\n');
  if (accessMode === 'PREVIEW') return { body: lines.slice(0, Math.max(2, Math.ceil(lines.length * 0.3))).join('\n'), mode: 'preview' };
  return { body: lines[0].slice(0, 80) + '…', mode: 'locked' };
}
