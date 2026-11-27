import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  b2bBillingTotals, b2bOrdersCsv, buildTeamProgress, teamProgressCsv, toCsv, withBom,
  type B2bOrderRow, type CourseLessonLite, type ProgressEventLite, type TeamMemberLite,
} from './reports';
import { inviteEmail } from './emails';

const members: TeamMemberLite[] = [
  { memberId: 'm1', userId: 'u1', name: 'Trần An', role: 'ADMIN' },
  { memberId: 'm2', userId: 'u2', name: 'Lê Bình', role: 'MEMBER' },
  { memberId: 'm3', userId: 'u3', name: 'Phạm Chi', role: 'MEMBER' },
];

const lessons: CourseLessonLite[] = [
  { lessonId: 'l1', courseId: 'c1', courseTitle: 'Vibe coding', lessonTitle: 'Bài 1', sortOrder: 1 },
  { lessonId: 'l2', courseId: 'c1', courseTitle: 'Vibe coding', lessonTitle: 'Bài 2', sortOrder: 2 },
  { lessonId: 'l3', courseId: 'c1', courseTitle: 'Vibe coding', lessonTitle: 'Bài 3', sortOrder: 3 },
  { lessonId: 'l4', courseId: 'c2', courseTitle: 'Prompt nền tảng', lessonTitle: 'Mở đầu', sortOrder: 1 },
];

const d = (s: string) => new Date(s);
const events: ProgressEventLite[] = [
  { userId: 'u1', lessonId: 'l1', courseId: 'c1', completedAt: d('2026-02-01T10:00:00Z'), updatedAt: d('2026-02-01T10:00:00Z') },
  { userId: 'u1', lessonId: 'l2', courseId: 'c1', completedAt: d('2026-02-03T10:00:00Z'), updatedAt: d('2026-02-03T10:00:00Z') },
  { userId: 'u1', lessonId: 'l4', courseId: 'c2', completedAt: null, updatedAt: d('2026-02-04T10:00:00Z') },
  { userId: 'u2', lessonId: 'l1', courseId: 'c1', completedAt: null, updatedAt: d('2026-02-02T10:00:00Z') },
];

test('FR-B2B-03: bảng tiến độ ghép đúng ai học tới đâu, xếp theo tiến độ giảm dần', () => {
  const rows = buildTeamProgress(members, events, lessons);
  assert.deepEqual(rows.map((r) => r.name), ['Trần An', 'Lê Bình', 'Phạm Chi']);

  const an = rows[0];
  assert.equal(an.coursesStarted, 2);
  assert.equal(an.completedLessons, 2);
  assert.equal(an.totalLessons, 4);
  assert.equal(an.percent, 50);
  assert.equal(an.lastActivityAt?.toISOString(), '2026-02-04T10:00:00.000Z');
  const c1 = an.courses.find((c) => c.courseId === 'c1')!;
  assert.equal(c1.completedLessons, 2);
  assert.equal(c1.totalLessons, 3);
  assert.equal(c1.percent, 67);
  assert.equal(c1.currentLessonTitle, 'Bài 3');

  const binh = rows[1];
  assert.equal(binh.completedLessons, 0);
  assert.equal(binh.courses[0].currentLessonTitle, 'Bài 1');
  assert.equal(binh.lastActivityAt?.toISOString(), '2026-02-02T10:00:00.000Z');

  const chi = rows[2];
  assert.deepEqual(chi.courses, []);
  assert.equal(chi.percent, 0);
  assert.equal(chi.lastActivityAt, null);
});

test('xong hết bài thì 100% và không còn bài đang học', () => {
  const all: ProgressEventLite[] = lessons
    .filter((l) => l.courseId === 'c2')
    .map((l) => ({ userId: 'u3', lessonId: l.lessonId, courseId: l.courseId, completedAt: d('2026-02-05T10:00:00Z'), updatedAt: d('2026-02-05T10:00:00Z') }));
  const row = buildTeamProgress([members[2]], all, lessons)[0];
  assert.equal(row.percent, 100);
  assert.equal(row.courses[0].currentLessonTitle, null);
});

test('CSV tiến độ: KHÔNG có email, một dòng cho mỗi khóa, người chưa học vẫn hiện', () => {
  const csv = teamProgressCsv(buildTeamProgress(members, events, lessons));
  const lines = csv.trimEnd().split('\r\n');
  assert.equal(lines[0], 'Thành viên,Vai trò,Khóa học,Bài đã xong,Tổng số bài,Tiến độ %,Bài đang học,Hoạt động gần nhất');
  assert.equal(lines.length, 5); // header + 2 khóa của An + 1 của Bình + 1 dòng "—" của Chi
  assert.equal(csv.includes('@'), false);
  assert.equal(/email/i.test(csv), false);
  assert.ok(lines.some((l) => l.startsWith('Phạm Chi,MEMBER,—,0,0,0,,')));
});

test('CSV: bọc dấu phẩy/ngoặc kép và chặn công thức Excel', () => {
  const csv = toCsv(['a', 'b'], [['Công ty "A", Hà Nội', '=SUM(A1:A2)'], ['x\ny', '-5']]);
  assert.ok(csv.includes('"Công ty ""A"", Hà Nội"'));
  assert.ok(csv.includes(`'=SUM(A1:A2)`));
  assert.ok(csv.includes(`'-5`));
  assert.ok(csv.includes('"x\ny"'));
  assert.ok(withBom(csv).startsWith('﻿'));
});

const order = (p: Partial<B2bOrderRow> = {}): B2bOrderRow => ({
  orderId: 'o1', code: 'WYS12345678', organizationId: 'org-a', organizationName: 'Công ty ABC', taxCode: '0101234567',
  invoiceEmail: 'kt@abc.vn', status: 'PAID', totalVnd: 24_000_000, paidVnd: 24_000_000,
  createdAt: d('2026-02-01T08:00:00Z'), paidAt: d('2026-02-01T09:00:00Z'),
  invoiceInfo: { companyName: 'CÔNG TY TNHH ABC', address: '1 Trần Phú, Hà Nội' }, items: ['Wyskil Pro 12 tháng'], ...p,
});

test('FR-B2B-06: CSV kế toán lấy thông tin hóa đơn từ orders.invoice_info, tiền là số nguyên VND', () => {
  const csv = b2bOrdersCsv([order(), order({ code: 'WYS99999999', status: 'PENDING', paidVnd: 0, paidAt: null, invoiceInfo: null, taxCode: null, invoiceEmail: null })]);
  const lines = csv.trimEnd().split('\r\n');
  assert.equal(lines[0].startsWith('Mã đơn,Tổ chức,Mã số thuế,Email hóa đơn'), true);
  assert.ok(lines[1].includes('CÔNG TY TNHH ABC'));
  assert.ok(lines[1].includes('24000000'));
  assert.ok(lines[1].includes('2026-02-01'));
  assert.ok(lines[2].includes('WYS99999999'));
  assert.ok(lines[2].includes('PENDING'));
});

test('invoice_info khai bằng khóa tiếng Việt / snake_case vẫn lấy được', () => {
  const csv = b2bOrdersCsv([order({ taxCode: null, invoiceEmail: null, invoiceInfo: { tax_code: '0300123456', diaChi: '5 Lê Lợi', email: 'ketoan@abc.vn' } })]);
  assert.ok(csv.includes('0300123456'));
  assert.ok(csv.includes('5 Lê Lợi'));
  assert.ok(csv.includes('ketoan@abc.vn'));
});

test('tổng hợp doanh thu B2B: đã trả và còn phải thu', () => {
  const t = b2bBillingTotals([
    order(),
    order({ status: 'PARTIAL', totalVnd: 10_000_000, paidVnd: 4_000_000 }),
    order({ status: 'CANCELLED', totalVnd: 5_000_000, paidVnd: 0 }),
  ]);
  assert.deepEqual(t, { orders: 3, paidVnd: 28_000_000, dueVnd: 6_000_000 });
});

test('email mời chứa link token và hạn dùng, có cả bản vi/en, chống chèn HTML', () => {
  const vi = inviteEmail({ organizationName: 'Công ty <ABC>', inviterName: 'Trần An', inviteUrl: 'https://wyskil.com/vi/nhom/loi-moi/abc123', expiresAt: d('2026-03-15T00:00:00Z'), locale: 'vi' });
  assert.ok(vi.subject.includes('Công ty <ABC>'));
  assert.ok(vi.html.includes('Công ty &lt;ABC&gt;'));
  assert.equal(vi.html.includes('<ABC>'), false);
  assert.ok(vi.html.includes('https://wyskil.com/vi/nhom/loi-moi/abc123'));
  assert.ok(vi.text.includes('abc123'));
  assert.ok(vi.html.includes('15/03/2026'));

  const en = inviteEmail({ organizationName: 'ABC Co', inviterName: 'An', inviteUrl: 'https://wyskil.com/en/teams/invite/x', expiresAt: d('2026-03-15T00:00:00Z'), locale: 'en' });
  assert.ok(en.subject.includes('invited you'));
  assert.ok(en.html.includes('Accept your seat'));
});
