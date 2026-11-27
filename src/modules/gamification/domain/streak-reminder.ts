// FR-GAM-01 phần nhắc nhẹ: "nhắc lúc 20:00 nếu sắp mất chuỗi"
import { addDays, type DayString } from './day';

export interface StreakRisk {
  streakDays: number;
  lastActiveDay: DayString | null;
}

/**
 * Sắp mất chuỗi = đang có chuỗi, hoạt động gần nhất là HÔM QUA, và hôm nay chưa học gì.
 *
 * Ba trường hợp cố ý KHÔNG nhắc:
 * - `lastActiveDay` là hôm nay: đã học rồi, nhắc nữa là spam.
 * - `lastActiveDay` cũ hơn hôm qua: chuỗi đã mất, không còn gì để cứu nên đừng
 *   gợi lại chuyện buồn; người dùng bắt chuỗi mới từ lần học tới.
 * - `streakDays = 0` hoặc chưa học bao giờ: chưa có chuỗi nào để mất.
 */
export function isAtRiskOfLosingStreak(s: StreakRisk, today: DayString): boolean {
  if (s.streakDays < 1 || !s.lastActiveDay) return false;
  return s.lastActiveDay === addDays(today, -1);
}

/** Khóa chống gửi trùng: mỗi người tối đa một lời nhắc mỗi ngày */
export const streakReminderKey = (userId: string, today: DayString): string =>
  `streak-reminder:${userId}:${today}`;

export interface StreakReminderMail {
  name: string;
  locale: string;
  streakDays: number;
  learnUrl: string;
}

export function streakReminderEmail(d: StreakReminderMail) {
  const vi = d.locale !== 'en';
  const subject = vi
    ? `Chuỗi ${d.streakDays} ngày của bạn sắp mất`
    : `Your ${d.streakDays}-day streak is about to break`;
  const body = vi
    ? `Hôm nay bạn chưa học bài nào. Học một bài ngắn trước nửa đêm là chuỗi <b>${d.streakDays} ngày</b> vẫn còn nguyên.`
    : `You haven't studied today. Finish one short lesson before midnight and your <b>${d.streakDays}-day streak</b> stays alive.`;
  const cta = vi ? 'Học một bài ngắn' : 'Study one lesson';
  const html = `<!doctype html><html><body style="margin:0;background:#070b1f;font-family:Arial,sans-serif;color:#e8ecff">`
    + `<div style="max-width:560px;margin:0 auto;padding:28px 22px">`
    + `<h1 style="margin:0 0 14px;font-size:19px;color:#e8ecff">${subject}</h1>`
    + `<p style="font-size:14px;line-height:1.6;color:#cfd6f6">${body}</p>`
    + `<p style="margin:22px 0"><a href="${d.learnUrl}" style="display:inline-block;padding:11px 18px;border-radius:9px;background:#3d6bff;color:#fff;text-decoration:none;font-size:14px">${cta}</a></p>`
    + `<p style="margin-top:20px;font-size:12px;color:#9aa6d1">Wyskil · Use AI wisely</p>`
    + `</div></body></html>`;
  return { subject, html, text: `${subject}\n${d.learnUrl}` };
}
