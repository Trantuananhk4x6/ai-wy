// Tham gia thử thách 21 ngày (SRS mục 3.12) – quy tắc thuần, không IO.
// Người học phải tích đồng ý quy chế TRƯỚC khi trả cọc; bản đồng ý lưu kèm phiên bản quy chế.

export interface RulesAgreement {
  agreedRules: boolean;
  /** Phiên bản quy chế người học nhìn thấy khi tích đồng ý */
  rulesVersion: string;
  /** Phiên bản quy chế đang có hiệu lực của đợt */
  cohortRulesVersion: string;
}

export type AgreementCheck =
  | { ok: true; rulesVersion: string }
  | { ok: false; code: 'CHUA_DONG_Y_QUY_CHE' | 'QUY_CHE_DA_DOI' };

/** Chưa tích đồng ý → không được tham gia (và vì vậy không được trả cọc) */
export function checkRulesAgreement(a: RulesAgreement): AgreementCheck {
  if (!a.agreedRules) return { ok: false, code: 'CHUA_DONG_Y_QUY_CHE' };
  const seen = a.rulesVersion.trim();
  if (!seen || seen !== a.cohortRulesVersion) return { ok: false, code: 'QUY_CHE_DA_DOI' };
  return { ok: true, rulesVersion: seen };
}

/** Số lần xin lùi còn lại (challenges.deferrals_allowed, mặc định 1) */
export const deferralsLeft = (e: { deferralsUsed: number }, c: { deferralsAllowed: number }): number =>
  Math.max(0, c.deferralsAllowed - e.deferralsUsed);

export const canDefer = (e: { deferralsUsed: number }, c: { deferralsAllowed: number }): boolean => deferralsLeft(e, c) > 0;

/** Lý do xin lùi bắt buộc, tối thiểu 10 ký tự có nghĩa */
export const MIN_DEFER_REASON = 10;
export const isValidDeferReason = (reason: string): boolean => reason.trim().length >= MIN_DEFER_REASON;
