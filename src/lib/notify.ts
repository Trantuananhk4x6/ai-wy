import 'server-only';
/** Gửi thông báo nội bộ qua Telegram (nếu đã cấu hình). Lỗi gửi không làm hỏng luồng chính. */
export async function notifyAdmin(text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) { console.info('[notify]', text); return; }
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(3000),
    });
  } catch (e) { console.warn('[notify] failed', e); }
}
