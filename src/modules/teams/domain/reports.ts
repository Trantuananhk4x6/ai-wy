/**
 * Bảng tiến độ đội + báo cáo CSV – thuần, không IO (FR-B2B-03, FR-B2B-06).
 *
 * Dữ liệu vào đã được repository gom bằng MỘT truy vấn `inArray` cho cả đội
 * (không lặp N lần tới Turso). Ở đây chỉ ghép và tính toán.
 *
 * Quyền riêng tư: bảng tiến độ CHỈ chứa tên + tiến độ. Không có email – kiểu dữ liệu
 * `TeamMemberLite` cố tình không khai báo trường email để không lọt ra ngoài.
 */
import type { OrgRole } from './org-member';

export interface TeamMemberLite {
  memberId: string;
  userId: string;
  name: string;
  role: OrgRole;
}

export interface ProgressEventLite {
  userId: string;
  lessonId: string;
  courseId: string;
  completedAt: Date | null;
  updatedAt: Date;
}

export interface CourseLessonLite {
  lessonId: string;
  courseId: string;
  courseTitle: string;
  lessonTitle: string;
  sortOrder: number;
}

export interface MemberCourseProgress {
  courseId: string;
  courseTitle: string;
  totalLessons: number;
  completedLessons: number;
  percent: number;
  currentLessonTitle: string | null;
  lastActivityAt: Date | null;
}

export interface TeamProgressRow {
  memberId: string;
  name: string;
  role: OrgRole;
  coursesStarted: number;
  completedLessons: number;
  totalLessons: number;
  percent: number;
  lastActivityAt: Date | null;
  courses: MemberCourseProgress[];
}

const percentOf = (done: number, total: number): number => (total > 0 ? Math.round((done / total) * 100) : 0);
const laterOf = (a: Date | null, b: Date | null): Date | null => (!a ? b : !b ? a : a.getTime() >= b.getTime() ? a : b);

/** Ghép thành viên ACTIVE + tiến độ bài học + danh sách bài của khóa thành bảng tiến độ đội */
export function buildTeamProgress(
  members: TeamMemberLite[],
  events: ProgressEventLite[],
  lessons: CourseLessonLite[],
): TeamProgressRow[] {
  const lessonsByCourse = new Map<string, CourseLessonLite[]>();
  for (const l of lessons) {
    const list = lessonsByCourse.get(l.courseId);
    if (list) list.push(l);
    else lessonsByCourse.set(l.courseId, [l]);
  }
  for (const list of lessonsByCourse.values()) list.sort((a, b) => a.sortOrder - b.sortOrder);

  const eventsByUser = new Map<string, ProgressEventLite[]>();
  for (const e of events) {
    const list = eventsByUser.get(e.userId);
    if (list) list.push(e);
    else eventsByUser.set(e.userId, [e]);
  }

  return members.map((m) => {
    const mine = eventsByUser.get(m.userId) ?? [];
    const touched = [...new Set(mine.map((e) => e.courseId))];
    const courses: MemberCourseProgress[] = [];

    for (const courseId of touched) {
      const courseLessons = lessonsByCourse.get(courseId) ?? [];
      const done = new Set(mine.filter((e) => e.courseId === courseId && e.completedAt).map((e) => e.lessonId));
      const lastActivityAt = mine
        .filter((e) => e.courseId === courseId)
        .reduce<Date | null>((acc, e) => laterOf(acc, e.completedAt ?? e.updatedAt), null);
      const next = courseLessons.find((l) => !done.has(l.lessonId)) ?? null;
      courses.push({
        courseId,
        courseTitle: courseLessons[0]?.courseTitle ?? courseId,
        totalLessons: courseLessons.length,
        completedLessons: done.size,
        percent: percentOf(done.size, courseLessons.length),
        currentLessonTitle: next?.lessonTitle ?? null,
        lastActivityAt,
      });
    }
    courses.sort((a, b) => b.percent - a.percent || a.courseTitle.localeCompare(b.courseTitle));

    const completedLessons = courses.reduce((n, c) => n + c.completedLessons, 0);
    const totalLessons = courses.reduce((n, c) => n + c.totalLessons, 0);
    return {
      memberId: m.memberId,
      name: m.name,
      role: m.role,
      coursesStarted: courses.length,
      completedLessons,
      totalLessons,
      percent: percentOf(completedLessons, totalLessons),
      lastActivityAt: courses.reduce<Date | null>((acc, c) => laterOf(acc, c.lastActivityAt), null),
      courses,
    };
  }).sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name));
}

// ---------- CSV ----------

/** Chặn "CSV injection": ô bắt đầu bằng = + - @ bị Excel/Sheets coi là công thức */
function cell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const isoDay = (d: Date | null): string => (d ? d.toISOString().slice(0, 10) : '');
const isoFull = (d: Date | null): string => (d ? d.toISOString().slice(0, 19).replace('T', ' ') : '');

export const toCsv = (header: string[], rows: (string | number | null)[][]): string =>
  [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

/** Thêm BOM để Excel mở đúng tiếng Việt (route tải file dùng hàm này) */
export const withBom = (csv: string): string => '﻿' + csv;

const PROGRESS_HEADER = ['Thành viên', 'Vai trò', 'Khóa học', 'Bài đã xong', 'Tổng số bài', 'Tiến độ %', 'Bài đang học', 'Hoạt động gần nhất'];

/** FR-B2B-03: xuất báo cáo tiến độ đội dạng CSV – chỉ tên + tiến độ, không có email */
export function teamProgressCsv(rows: TeamProgressRow[]): string {
  const out: (string | number | null)[][] = [];
  for (const r of rows) {
    if (!r.courses.length) {
      out.push([r.name, r.role, '—', 0, 0, 0, '', '']);
      continue;
    }
    for (const c of r.courses) {
      out.push([r.name, r.role, c.courseTitle, c.completedLessons, c.totalLessons, c.percent, c.currentLessonTitle ?? '', isoFull(c.lastActivityAt)]);
    }
  }
  return toCsv(PROGRESS_HEADER, out);
}

// ---------- Kế toán / hóa đơn B2B (FR-B2B-06) ----------

export interface B2bOrderRow {
  orderId: string;
  code: string;
  organizationId: string | null;
  organizationName: string | null;
  taxCode: string | null;
  invoiceEmail: string | null;
  status: string;
  totalVnd: number;
  paidVnd: number;
  createdAt: Date;
  paidAt: Date | null;
  /** `orders.invoice_info` – thông tin xuất hóa đơn điện tử do khách khai */
  invoiceInfo: Record<string, unknown> | null;
  items: string[];
}

/** Lấy một trường trong `invoice_info` dù khách khai bằng khóa nào */
const invoiceField = (info: Record<string, unknown> | null, keys: string[]): string => {
  for (const k of keys) {
    const v = info?.[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return '';
};

const BILLING_HEADER = [
  'Mã đơn', 'Tổ chức', 'Mã số thuế', 'Email hóa đơn', 'Tên đơn vị trên hóa đơn', 'Địa chỉ hóa đơn',
  'Trạng thái', 'Tổng tiền (VND)', 'Đã trả (VND)', 'Ngày tạo', 'Ngày thanh toán', 'Nội dung',
];

/** FR-B2B-06: danh sách đơn mua ghế cho kế toán xuất hóa đơn điện tử. Tiền là số nguyên VND. */
export function b2bOrdersCsv(rows: B2bOrderRow[]): string {
  return toCsv(BILLING_HEADER, rows.map((r) => [
    r.code,
    r.organizationName ?? '',
    r.taxCode ?? invoiceField(r.invoiceInfo, ['taxCode', 'tax_code', 'maSoThue']),
    r.invoiceEmail ?? invoiceField(r.invoiceInfo, ['invoiceEmail', 'email']),
    invoiceField(r.invoiceInfo, ['companyName', 'name', 'tenDonVi']) || (r.organizationName ?? ''),
    invoiceField(r.invoiceInfo, ['address', 'diaChi']),
    r.status,
    Math.trunc(r.totalVnd),
    Math.trunc(r.paidVnd),
    isoDay(r.createdAt),
    isoDay(r.paidAt),
    r.items.join(' + '),
  ]));
}

/** Tổng hợp nhanh cho trang quản trị (tiền là số nguyên VND) */
export function b2bBillingTotals(rows: B2bOrderRow[]): { orders: number; paidVnd: number; dueVnd: number } {
  let paidVnd = 0;
  let dueVnd = 0;
  for (const r of rows) {
    paidVnd += Math.trunc(r.paidVnd);
    if (r.status !== 'PAID' && r.status !== 'REFUNDED' && r.status !== 'CANCELLED') dueVnd += Math.trunc(r.totalVnd - r.paidVnd);
  }
  return { orders: rows.length, paidVnd, dueVnd };
}
