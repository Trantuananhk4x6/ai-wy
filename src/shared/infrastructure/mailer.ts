import { env } from '@/shared/config/env';
import { logger } from '@/shared/lib/logger';

export interface Mail { to: string; subject: string; html: string; text: string }
export interface Mailer { send(m: Mail): Promise<boolean> }

/**
 * Gửi email qua Resend (HTTP API). Chưa có RESEND_API_KEY → chỉ ghi log (chạy thử trên máy).
 * Đổi nhà cung cấp (Amazon SES, Postmark…) chỉ cần viết Mailer khác cùng interface.
 */
export const resendMailer: Mailer = {
  async send(m) {
    const { RESEND_API_KEY: key, MAIL_FROM: from } = env();
    if (!key) { logger.info('mail_skipped_no_key', { to: m.to.replace(/(.{2}).*@/, '$1***@'), subject: m.subject }); return false; }
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
        signal: AbortSignal.timeout(5000),
      });
      if (!r.ok) logger.warn('mail_failed', { status: r.status });
      return r.ok;
    } catch (e) {
      logger.warn('mail_failed', { error: String(e) });
      return false;
    }
  },
};
