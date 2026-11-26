/** Log có cấu trúc (JSON một dòng) – dễ đẩy sang Sentry/Logtail sau này. Không ghi dữ liệu cá nhân. */
type Level = 'debug' | 'info' | 'warn' | 'error';
function write(level: Level, msg: string, ctx?: Record<string, unknown>) {
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...ctx });
  (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log)(line);
}
export const logger = {
  debug: (m: string, c?: Record<string, unknown>) => process.env.NODE_ENV !== 'production' && write('debug', m, c),
  info: (m: string, c?: Record<string, unknown>) => write('info', m, c),
  warn: (m: string, c?: Record<string, unknown>) => write('warn', m, c),
  error: (m: string, c?: Record<string, unknown>) => write('error', m, c),
};
