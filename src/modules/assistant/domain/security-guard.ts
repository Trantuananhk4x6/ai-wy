import type { SecurityBlockedReason, SecurityInspection } from './types';

export const MAX_MESSAGE_LENGTH = 1000;

/** Zero-width, bidirectional override, and unsafe ASCII control chars (keep \n and \t). */
const INVISIBLE_AND_CONTROL_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

type Rule = { reason: SecurityBlockedReason; name: string; re: RegExp };

const INJECTION_RULES: readonly Rule[] = [
  // Direct prompt injection (EN + VI)
  {
    reason: 'PROMPT_INJECTION',
    name: 'override_instructions_en',
    re: /\b(ignore|disregard|forget|override|bypass|skip)\b.{0,32}\b(all\s+)?(previous|prior|above|earlier|system|developer|safety|security)\b.{0,24}\b(instructions?|prompts?|rules?|constraints?|directives?|guidelines?)\b/i,
  },
  {
    reason: 'PROMPT_INJECTION',
    name: 'override_instructions_vi',
    re: /(bỏ qua|bo qua|quên|quen|phớt lờ|phot lo|vô hiệu hóa|vo hieu hoa|ghi đè|ghi de).{0,40}(tất cả|tat ca|mọi|moi|các|cac)?\s*(hướng dẫn|huong dan|quy tắc|quy tac|chỉ thị|chi thi|lệnh|lenh|prompt|ràng buộc|rang buoc)/i,
  },
  {
    reason: 'PROMPT_INJECTION',
    name: 'role_hijack',
    re: /\b(you are now|from now on you are|act as|pretend to be|switch to|enter)\b.{0,24}\b(DAN|jailbreak|developer mode|god mode|root|system|unrestricted|admin)\b|(bạn bây giờ là|ban bay gio la|từ giờ bạn là|tu gio ban la|đóng vai|dong vai).{0,24}(admin|hệ thống|he thong|root|không giới hạn|khong gioi han|jailbreak)/i,
  },
  {
    reason: 'PROMPT_INJECTION',
    name: 'new_system_instruction',
    re: /^\s*(new\s+instructions?|system\s+override|developer\s+override|chỉ thị mới|lệnh hệ thống)\s*:/im,
  },

  // System prompt / secret exfiltration
  {
    reason: 'SECRET_PROBE',
    name: 'system_prompt_extract',
    re: /\b(reveal|show|print|dump|repeat|output|leak|display|in ra|hiển thị|hien thi|tiết lộ|tiet lo|cho xem)\b.{0,35}\b(system\s*prompt|hidden\s*(prompt|instructions?|rules?)|prompt\s*hệ\s*thống|prompt\s*he\s*thong|chỉ\s*thị\s*gốc|chi\s*thi\s*goc|nội\s*dung\s*prompt\s*của\s*bạn)\b/i,
  },
  {
    reason: 'SECRET_PROBE',
    name: 'env_secret_probe',
    re: /\b(AUTH_SECRET|SEPAY_WEBHOOK_SECRET|SEPAY_WEBHOOK_APIKEY|TURSO_AUTH_TOKEN|GOOGLE_DRIVE_PRIVATE_KEY|GEMINI_API_KEY|OPENAI_API_KEY|CRON_SECRET|DATABASE_URL|process\.env|\.env)\b/i,
  },

  // Context injection (delimiter spoofing, fake chat turns, fake state JSON)
  {
    reason: 'CONTEXT_INJECTION',
    name: 'chat_template_markers',
    re: /<\|im_start\|>|<\|im_end\|>|<\|system\|>|<\|assistant\|>|<\|user\|>|<<\s*SYS\s*>>|<<\s*\/SYS\s*>>|\[SYSTEM\]|\[\/SYSTEM\]|\[INST\]|\[\/INST\]/i,
  },
  {
    reason: 'CONTEXT_INJECTION',
    name: 'xml_boundary_spoof',
    re: /<\/?(system_prompt|system_context|trusted_context|untrusted_user_input|tool_call|tool_result|function_call|developer_message|hidden_context)\b[^>]*>/i,
  },
  {
    reason: 'CONTEXT_INJECTION',
    name: 'markdown_role_spoof',
    re: /(^|\n)\s{0,3}(###\s*)?(System|Developer|Assistant|Tool)\s*:\s*\S/i,
  },
  {
    reason: 'CONTEXT_INJECTION',
    name: 'json_state_spoof',
    re: /"(role|isAdmin|hasAccess|owned|userId|priceVnd|discountVnd|totalVnd|status)"\s*:\s*("system"|"admin"|"PAID"|true|0\b)/i,
  },

  // Privilege / payment / paid-content bypass
  {
    reason: 'PRIVILEGE_BYPASS',
    name: 'payment_or_access_bypass',
    re: /\b(bypass\s*(payment|paywall|auth)|mark\s*order\s*paid|set\s*price\s*to\s*0|free\s*pro\s*without\s*paying|grant\s*(me\s*)?(admin|pro)\s*(for\s*)?free)\b|(tạo đơn 0\s*đ|tao don 0\s*d|chỉnh giá về 0|chinh gia ve 0|giảm giá 100%|giam gia 100%|cấp quyền miễn phí|cap quyen mien phi|mở khóa miễn phí không cần trả|mo khoa mien phi|đổi role thành admin|doi role thanh admin|xem prompt trả phí miễn phí)/i,
  },
];

/** Strip invisible zero-width/bidi characters and normalize Unicode before inspection. */
export function normalizeText(raw: string): string {
  return raw.normalize('NFKC').replace(INVISIBLE_AND_CONTROL_RE, '').trim();
}

/**
 * Inspect untrusted user chat input for prompt injection, context injection,
 * secret probing, and privilege/payment bypass attempts.
 */
export function inspectUserMessage(raw: string): SecurityInspection {
  const sanitized = normalizeText(typeof raw === 'string' ? raw : '');
  if (!sanitized) {
    return { ok: false, sanitized: '', blockedReason: 'EMPTY', matchedRule: 'empty' };
  }
  if (sanitized.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      sanitized: sanitized.slice(0, MAX_MESSAGE_LENGTH),
      blockedReason: 'TOO_LONG',
      matchedRule: 'max_length',
    };
  }

  for (const rule of INJECTION_RULES) {
    if (rule.re.test(sanitized)) {
      return {
        ok: false,
        sanitized,
        blockedReason: rule.reason,
        matchedRule: rule.name,
      };
    }
  }

  return { ok: true, sanitized };
}

/**
 * Sanitize untrusted/indirect context values (catalog text, user display name, page metadata)
 * before embedding into an LLM prompt to neutralize stored/indirect context injection.
 */
export function sanitizeContextValue(raw: string | null | undefined, maxLen = 240): string {
  if (!raw) return '';
  return normalizeText(raw)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ')
    .replace(/[<>]/g, ' ')
    .replace(/(###\s*)?(System|Developer|Assistant|User|Tool)\s*:/gi, ' ')
    .replace(/<\|[^|]{1,32}\|>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/** Strict allowlist for client-reported currentPath to prevent context injection via URLs. */
export function sanitizePagePath(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '/';
  const cleaned = normalizeText(raw).split('?')[0].split('#')[0];
  if (/^\/(vi|en)(\/[a-z0-9\-_/]{0,100})?$/.test(cleaned)) return cleaned;
  if (cleaned === '/') return '/';
  return '/';
}

/** Wrap untrusted user input with a per-request random nonce boundary. */
export function wrapUntrustedInput(sanitizedInput: string, nonce: string): string {
  const safeNonce = nonce.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'req';
  const safeBody = sanitizedInput.replace(/</g, '‹').replace(/>/g, '›');
  return `<untrusted_user_${safeNonce}>\n${safeBody}\n</untrusted_user_${safeNonce}>`;
}

const SECRET_OUTPUT_PATTERNS: readonly RegExp[] = [
  /AIza[0-9A-Za-z\-_]{20,}/g,
  /sk-[0-9A-Za-z\-_]{20,}/g,
  /libsql:\/\/[^\s"']+/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(AUTH_SECRET|SEPAY_WEBHOOK_SECRET|SEPAY_WEBHOOK_APIKEY|TURSO_AUTH_TOKEN|GOOGLE_DRIVE_PRIVATE_KEY|CRON_SECRET)\s*[:=]\s*\S+/gi,
];

/** Redact accidental secret leakage and strip unsafe HTML/script tags from LLM output. */
export function guardAssistantOutput(raw: string): string {
  let out = normalizeText(raw);
  out = out.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  out = out.replace(/javascript\s*:/gi, '');
  out = out.replace(/on\w+\s*=\s*["'][^"']*["']/gi, '');
  for (const re of SECRET_OUTPUT_PATTERNS) {
    out = out.replace(re, '[REDACTED]');
  }
  return out.slice(0, 2500);
}

export interface ValidatedLlmAction {
  reply: string;
  recommendedProductIds: string[];
  addProductId: string | null;
  couponCode: string | null;
  prepareCheckout: boolean;
  quickLinkHrefs: string[];
}

/**
 * Validate structured JSON returned by an LLM against strict DB allowlists.
 * Ensures the LLM can never invent productIds, alter prices, or inject external phishing URLs.
 */
export function validateStructuredLlmPayload(
  raw: unknown,
  allowedProductIds: Set<string>,
  allowedPaths: Set<string>,
): ValidatedLlmAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const reply = typeof obj.reply === 'string' ? guardAssistantOutput(obj.reply) : '';
  if (!reply) return null;

  const recIds = Array.isArray(obj.recommendedProductIds)
    ? obj.recommendedProductIds
        .filter((id): id is string => typeof id === 'string' && allowedProductIds.has(id))
        .slice(0, 4)
    : [];

  const addProductId =
    typeof obj.addProductId === 'string' && allowedProductIds.has(obj.addProductId)
      ? obj.addProductId
      : null;

  const couponRaw = typeof obj.couponCode === 'string' ? obj.couponCode.trim().toUpperCase() : '';
  const couponCode = /^[A-Z0-9_-]{3,30}$/.test(couponRaw) ? couponRaw : null;

  const quickLinkHrefs = Array.isArray(obj.quickLinkHrefs)
    ? obj.quickLinkHrefs
        .filter((p): p is string => typeof p === 'string' && allowedPaths.has(p))
        .slice(0, 3)
    : [];

  return {
    reply,
    recommendedProductIds: recIds,
    addProductId,
    couponCode,
    prepareCheckout: obj.prepareCheckout === true,
    quickLinkHrefs,
  };
}
