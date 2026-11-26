import { env } from '@/shared/config/env';
import { logger } from '@/shared/lib/logger';

export interface Notifier { notify(text: string): Promise<void> }

/** Thông báo nội bộ qua Telegram; chưa cấu hình thì chỉ ghi log. Lỗi gửi không làm hỏng luồng chính. */
export const telegramNotifier: Notifier = {
  async notify(text) {
    const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = env();
    if (!token || !chat) { logger.info('notify', { text }); return; }
    try {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(3000),
      });
    } catch (e) { logger.warn('notify_failed', { error: String(e) }); }
  },
};
