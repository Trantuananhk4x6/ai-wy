// Chấm tự động mức tối thiểu: có nộp, đúng định dạng TEXT / LINK / IMAGE (SRS mục 3.12).
// Nộp sau hạn 23:59 giờ Việt Nam → LATE. Ngày đã xin lùi được cộng thêm 1 ngày hạn.
import type { SubmissionKind, SubmissionStatus } from './types';

export const MIN_TEXT_LENGTH = 20;
export const DEFERRAL_GRACE_MS = 86_400_000; // 1 ngày
const URL_RE = /^https?:\/\/[^\s./]+\.[^\s]{2,}$/i;
const IMAGE_RE = /\.(jpe?g|png|webp|gif|heic|avif)$/i;

/** Đúng định dạng của loại bài nộp chưa */
export function isValidContent(kind: SubmissionKind, content: string): boolean {
  const v = content.trim();
  if (!v) return false;
  if (kind === 'TEXT') return v.length >= MIN_TEXT_LENGTH;
  if (!URL_RE.test(v)) return false;
  if (kind === 'IMAGE') return IMAGE_RE.test(v.split('?')[0]);
  return true;
}

export interface AutoGradeInput {
  kind: SubmissionKind;
  content: string;
  submittedAt: Date;
  /** challenge_days.due_at – 23:59 giờ Việt Nam của ngày đó */
  dueAt: Date;
  /** Ngày này đã được xin lùi → thêm 1 ngày hạn */
  deferred?: boolean;
}

export type AutoGradeResult =
  | { ok: true; status: Extract<SubmissionStatus, 'ACCEPTED' | 'LATE'>; lateByMs: number }
  | { ok: false; code: 'THIEU_NOI_DUNG' | 'SAI_DINH_DANG' };

/** Chấm tự động: không có nội dung / sai định dạng → từ chối; quá hạn → LATE; còn lại → ACCEPTED */
export function autoGrade(i: AutoGradeInput): AutoGradeResult {
  if (!i.content.trim()) return { ok: false, code: 'THIEU_NOI_DUNG' };
  if (!isValidContent(i.kind, i.content)) return { ok: false, code: 'SAI_DINH_DANG' };
  const limit = i.dueAt.getTime() + (i.deferred ? DEFERRAL_GRACE_MS : 0);
  const lateByMs = i.submittedAt.getTime() - limit;
  return lateByMs > 0 ? { ok: true, status: 'LATE', lateByMs } : { ok: true, status: 'ACCEPTED', lateByMs: 0 };
}

/** Chỉ bài ACCEPTED được tính vào điều kiện hoàn cọc (LATE là nộp sau hạn) */
export const countsAsValid = (status: SubmissionStatus): boolean => status === 'ACCEPTED';

/** Dòng đánh dấu xin lùi: đã tạo khi xin lùi nhưng chưa có nội dung thật */
export const isDeferralPlaceholder = (s: { deferred: boolean; content: string }): boolean => s.deferred && !s.content.trim();
