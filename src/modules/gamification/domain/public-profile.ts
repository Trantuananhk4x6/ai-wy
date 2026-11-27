// Hồ sơ công khai /u/<slug> (FR-GAM-04) – người dùng tự bật/tắt.
// Dữ liệu công khai KHÔNG BAO GIỜ chứa email: các kiểu dưới đây không có trường email.
import type { GamLevel } from './xp';

export interface PublicCourse { title: string; slug: string }

/** Dữ liệu thô đọc từ cơ sở dữ liệu (đã bỏ email ở tầng repository) */
export interface PublicProfileSource {
  name: string;
  publicProfile: boolean;
  publicSlug: string | null;
  level: GamLevel;
  xp: number;
  streakDays: number;
  longestStreak: number;
  badges: string[];
  courses: PublicCourse[];
}

export interface PublicProfileView {
  slug: string;
  name: string;
  level: GamLevel;
  xp: number;
  streakDays: number;
  longestStreak: number;
  badges: string[];
  courses: PublicCourse[];
}

/** Tắt hồ sơ công khai (hoặc chưa có slug) → không trả về gì cả */
export function publicProfileView(p: PublicProfileSource | null): PublicProfileView | null {
  if (!p || !p.publicProfile || !p.publicSlug) return null;
  return {
    slug: p.publicSlug,
    name: p.name,
    level: p.level,
    xp: p.xp,
    streakDays: p.streakDays,
    longestStreak: p.longestStreak,
    badges: [...p.badges],
    courses: p.courses.map((c) => ({ title: c.title, slug: c.slug })),
  };
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/;

/** Chuẩn hóa slug người dùng nhập: chữ thường, bỏ dấu, chỉ còn a-z0-9 và gạch nối */
export function normalizePublicSlug(raw: string): string {
  return raw
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/g, '');
}

/** 3–32 ký tự, chữ thường/số/gạch nối, không bắt đầu hay kết thúc bằng gạch nối */
export const isValidPublicSlug = (s: string): boolean => SLUG_RE.test(s);
