import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeTeamsService } from './teams.service';
import type { StaffActor, UserActor } from './ports';
import {
  emptyStore, fakeAudit, fakeBilling, fakeMailer, fakeTokens, makeFakeProgress, makeFakeRepo,
  makeFakeUow, member, org, PLAN, type Store,
} from './fakes.test-support';
import type { B2bOrderRow, CourseLessonLite, ProgressEventLite, TeamMemberLite } from '../domain/reports';

const NOW = new Date('2026-03-01T00:00:00.000Z');
const tok = (n: number) => `tok${n}-`.padEnd(40, 'x');

const ADMIN: StaffActor = { id: 'u-admin', email: 'admin@wyskil.com', role: 'ADMIN' };
const SUPPORT: StaffActor = { id: 'u-sup', email: 'sup@wyskil.com', role: 'SUPPORT' };
const EDITOR: StaffActor = { id: 'u-ed', email: 'ed@wyskil.com', role: 'EDITOR' };

const owner: UserActor = { id: 'u-owner', email: 'owner@abc.vn', name: 'Chủ tổ chức' };
const plainMember: UserActor = { id: 'u-nv', email: 'nv@abc.vn', name: 'Nhân viên' };
const outsider: UserActor = { id: 'u-out', email: 'out@xyz.vn', name: 'Người ngoài' };

function setup(s: Store = emptyStore(), progressData: { members?: TeamMemberLite[]; events?: ProgressEventLite[]; lessons?: CourseLessonLite[] } = {}, billing: B2bOrderRow[] = []) {
  const tokens = fakeTokens();
  const progress = makeFakeProgress(progressData);
  const svc = makeTeamsService({
    repo: makeFakeRepo(s),
    progress,
    billing: fakeBilling(billing),
    audit: fakeAudit(s),
    tokens,
    mailer: fakeMailer(s),
    urls: { accept: (l, t) => `https://wyskil.com/${l}/nhom/loi-moi/${t}` },
    uow: makeFakeUow(s),
    now: () => NOW,
  });
  return { svc, s, tokens, progress };
}

/** Tổ chức ABC: 1 OWNER + 1 MEMBER đang ACTIVE, 3 ghế */
function abc(p: { seatsTotal?: number; status?: 'ACTIVE' | 'SUSPENDED' | 'CLOSED' } = {}) {
  const s = emptyStore({
    users: [
      { id: 'u-owner', email: 'owner@abc.vn', name: 'Chủ tổ chức' },
      { id: 'u-nv', email: 'nv@abc.vn', name: 'Nhân viên' },
    ],
  });
  s.orgs.push(org({ id: 'org-a', seatsTotal: p.seatsTotal ?? 3, status: p.status ?? 'ACTIVE' }));
  s.members.push(member({ id: 'm-owner', userId: 'u-owner', email: 'owner@abc.vn', role: 'OWNER', status: 'ACTIVE', acceptedAt: NOW, inviteExpiresAt: null }));
  s.members.push(member({ id: 'm-nv', userId: 'u-nv', email: 'nv@abc.vn', role: 'MEMBER', status: 'ACTIVE', acceptedAt: NOW, inviteExpiresAt: null }));
  return s;
}

// ---------- FR-B2B-01 ----------

test('FR-B2B-01: ADMIN Wyskil tạo tổ chức, gắn OWNER và ghi audit; EDITOR/SUPPORT bị chặn', async () => {
  const s = emptyStore();
  const { svc } = setup(s);
  await assert.rejects(svc.createOrganization(EDITOR, { name: 'ABC', ownerEmail: 'owner@abc.vn', seatsTotal: 10 }), { code: 'FORBIDDEN' });
  await assert.rejects(svc.createOrganization(SUPPORT, { name: 'ABC', ownerEmail: 'owner@abc.vn', seatsTotal: 10 }), { code: 'FORBIDDEN' });

  const id = await svc.createOrganization(ADMIN, {
    name: '  Công ty ABC  ', ownerEmail: ' Owner@ABC.vn ', seatsTotal: '25',
    taxCode: ' 0101234567 ', invoiceEmail: 'KT@abc.vn', address: 'Hà Nội', note: null,
  });
  const created = s.orgs.find((o) => o.id === id)!;
  assert.equal(created.name, 'Công ty ABC');
  assert.equal(created.seatsTotal, 25);
  assert.equal(created.taxCode, '0101234567');
  assert.equal(created.invoiceEmail, 'kt@abc.vn');
  assert.equal(created.ownerUserId, 'u-owner');

  const ownerRow = s.members.find((m) => m.organizationId === id)!;
  assert.equal(ownerRow.role, 'OWNER');
  assert.equal(ownerRow.status, 'ACTIVE');
  // OWNER không chiếm ghế: ghế chỉ đếm từ entitlements
  assert.equal(s.seats.length, 0);
  assert.deepEqual(s.audits.map((a) => a.action), ['ORG_CREATE']);
});

test('tạo tổ chức: dữ liệu sai bị từ chối trước khi ghi DB', async () => {
  const s = emptyStore();
  const { svc } = setup(s);
  const base = { name: 'Công ty ABC', ownerEmail: 'owner@abc.vn', seatsTotal: 5 };
  await assert.rejects(svc.createOrganization(ADMIN, { ...base, name: 'A' }), { code: 'ORG_NAME_REQUIRED' });
  await assert.rejects(svc.createOrganization(ADMIN, { ...base, seatsTotal: -2 }), { code: 'INVALID_SEATS' });
  await assert.rejects(svc.createOrganization(ADMIN, { ...base, seatsTotal: 'mười' }), { code: 'INVALID_SEATS' });
  await assert.rejects(svc.createOrganization(ADMIN, { ...base, ownerEmail: 'khong-phai-email' }), { code: 'INVALID_EMAIL' });
  await assert.rejects(svc.createOrganization(ADMIN, { ...base, ownerEmail: 'ai@do.vn' }), { code: 'OWNER_NOT_FOUND' });
  assert.equal(s.orgs.length, 0);

  await svc.createOrganization(ADMIN, { ...base, taxCode: '0101234567' });
  await assert.rejects(svc.createOrganization(ADMIN, { ...base, taxCode: '0101234567' }), { code: 'TAX_CODE_EXISTS' });
});

test('không hạ số ghế xuống dưới số ghế đang dùng', async () => {
  const s = abc({ seatsTotal: 5 });
  s.seats.push({ id: 'e1', organizationId: 'org-a', userId: 'u-nv', resourceId: 'p-pro', expiresAt: null, revokedAt: null, note: '' });
  s.seats.push({ id: 'e2', organizationId: 'org-a', userId: 'u-x', resourceId: 'p-pro', expiresAt: null, revokedAt: null, note: '' });
  const { svc } = setup(s);
  await assert.rejects(svc.updateOrganization(ADMIN, 'org-a', { seatsTotal: 1 }), { code: 'SEATS_BELOW_USED' });
  await svc.updateOrganization(ADMIN, 'org-a', { seatsTotal: 2 });
  assert.equal(s.orgs[0].seatsTotal, 2);
  assert.deepEqual(s.audits.map((a) => a.action), ['ORG_UPDATE']);
  await assert.rejects(svc.updateOrganization(SUPPORT, 'org-a', { seatsTotal: 9 }), { code: 'FORBIDDEN' });
  await assert.rejects(svc.updateOrganization(ADMIN, 'org-zzz', { seatsTotal: 9 }), { code: 'NOT_FOUND' });
});

// ---------- FR-B2B-02: mời ----------

test('FR-B2B-02: OWNER mời được; MEMBER thì không; người ngoài tổ chức bị chặn', async () => {
  const s = abc();
  const { svc } = setup(s);
  await assert.rejects(svc.inviteMembers(plainMember, 'org-a', 'x@abc.vn'), { code: 'FORBIDDEN' });
  await assert.rejects(svc.inviteMembers(outsider, 'org-a', 'x@abc.vn'), { code: 'NOT_ORG_MEMBER' });
  const res = await svc.inviteMembers(owner, 'org-a', 'Binh@abc.vn, chi@abc.vn');
  assert.deepEqual(res.results.map((r) => r.outcome), ['CREATE', 'CREATE']);
  assert.equal(res.seatsLeft, 3);
  assert.equal(res.mailed, 2);
  assert.deepEqual(s.members.filter((m) => m.status === 'INVITED').map((m) => m.email), ['binh@abc.vn', 'chi@abc.vn']);
});

test('database CHỈ lưu băm token; link mời trong email mới chứa token gốc', async () => {
  const s = abc();
  const { svc, tokens } = setup(s);
  await svc.inviteMembers(owner, 'org-a', 'binh@abc.vn');
  const raw = tokens.issued[0];
  const row = s.members.find((m) => m.email === 'binh@abc.vn')!;
  assert.equal(row.inviteTokenHash, `h:${raw}`);
  assert.notEqual(row.inviteTokenHash, raw);
  assert.equal(s.mails.length, 1);
  assert.ok(s.mails[0].text.includes(`https://wyskil.com/vi/nhom/loi-moi/${raw}`));
  assert.equal(row.inviteExpiresAt?.toISOString(), '2026-03-15T00:00:00.000Z');
  assert.deepEqual(s.audits.map((a) => a.action), ['ORG_MEMBER_INVITE']);
});

test('mời trùng email xử lý tử tế: ACTIVE bỏ qua, INVITED gửi lại token mới, REVOKED mời lại', async () => {
  const s = abc();
  s.members.push(member({ id: 'm-invited', email: 'binh@abc.vn', status: 'INVITED', inviteTokenHash: 'h:cu' }));
  s.members.push(member({ id: 'm-revoked', email: 'chi@abc.vn', status: 'REVOKED', userId: 'u-chi', revokedAt: NOW }));
  const { svc } = setup(s);
  const res = await svc.inviteMembers(owner, 'org-a', 'nv@abc.vn, binh@abc.vn, chi@abc.vn, moi@abc.vn');
  assert.deepEqual(res.results, [
    { email: 'nv@abc.vn', outcome: 'ALREADY_MEMBER' },
    { email: 'binh@abc.vn', outcome: 'RESEND' },
    { email: 'chi@abc.vn', outcome: 'REACTIVATE' },
    { email: 'moi@abc.vn', outcome: 'CREATE' },
  ]);
  // không tạo dòng thứ hai cho cùng (tổ chức, email)
  assert.equal(s.members.filter((m) => m.email === 'binh@abc.vn').length, 1);
  assert.notEqual(s.members.find((m) => m.email === 'binh@abc.vn')!.inviteTokenHash, 'h:cu');
  const chi = s.members.find((m) => m.email === 'chi@abc.vn')!;
  assert.equal(chi.status, 'INVITED');
  assert.equal(chi.revokedAt, null);
  // chỉ 3 email được gửi (người đã là thành viên thì không)
  assert.deepEqual(s.mails.map((m) => m.to), ['binh@abc.vn', 'chi@abc.vn', 'moi@abc.vn']);
});

test('email sai định dạng được báo riêng, không làm hỏng cả lượt mời; danh sách rỗng bị từ chối', async () => {
  const s = abc();
  const { svc } = setup(s);
  const res = await svc.inviteMembers(owner, 'org-a', 'khong-phai-email, ok@abc.vn');
  assert.deepEqual(res.results, [
    { email: 'khong-phai-email', outcome: 'INVALID_EMAIL' },
    { email: 'ok@abc.vn', outcome: 'CREATE' },
  ]);
  await assert.rejects(svc.inviteMembers(owner, 'org-a', '   '), { code: 'NO_EMAILS' });
  await assert.rejects(svc.inviteMembers(owner, 'org-a', 'x@abc.vn', 'OWNER'), { code: 'INVALID_ROLE' });
  await assert.rejects(svc.inviteMembers(owner, 'org-zzz', 'x@abc.vn'), { code: 'NOT_FOUND' });
});

test('tổ chức tạm ngưng thì không mời thêm', async () => {
  const s = abc({ status: 'SUSPENDED' });
  const { svc } = setup(s);
  await assert.rejects(svc.inviteMembers(owner, 'org-a', 'binh@abc.vn'), { code: 'ORG_INACTIVE' });
  assert.equal(s.mails.length, 0);
});

// ---------- FR-B2B-02: nhận lời mời ----------

test('UC-18: nhận lời mời → ACTIVE + gắn user_id + accepted_at + cấp ghế B2B của đúng tổ chức', async () => {
  const s = abc();
  s.members.push(member({ id: 'm-binh', email: 'binh@abc.vn', inviteTokenHash: `h:${tok(1)}` }));
  const { svc } = setup(s);
  const res = await svc.acceptInvite({ id: 'u-binh', email: 'binh-rieng@gmail.com' }, tok(1));
  assert.equal(res.organizationId, 'org-a');
  assert.equal(res.organizationName, 'Công ty ABC');

  const row = s.members.find((m) => m.id === 'm-binh')!;
  assert.equal(row.status, 'ACTIVE');
  assert.equal(row.userId, 'u-binh');
  assert.equal(row.acceptedAt?.toISOString(), NOW.toISOString());
  assert.equal(row.inviteTokenHash, null, 'token dùng một lần');

  assert.equal(s.seats.length, 1);
  assert.equal(s.seats[0].organizationId, 'org-a');
  assert.equal(s.seats[0].userId, 'u-binh');
  assert.equal(s.seats[0].resourceId, PLAN.resourceId);
  assert.equal(s.seats[0].expiresAt?.toISOString(), '2027-03-01T00:00:00.000Z');
  assert.deepEqual(s.audits.map((a) => a.action), ['ORG_SEAT_CLAIM']);
});

test('token không hợp lệ / hết hạn / đã dùng / bị thu hồi / tổ chức ngưng đều là DomainError', async () => {
  const s = abc();
  s.members.push(member({ id: 'm-het-han', email: 'b1@abc.vn', inviteTokenHash: `h:${tok(1)}`, inviteExpiresAt: new Date('2026-02-01T00:00:00Z') }));
  s.members.push(member({ id: 'm-da-nhan', email: 'b2@abc.vn', inviteTokenHash: `h:${tok(2)}`, status: 'ACTIVE', userId: 'u-b2' }));
  s.members.push(member({ id: 'm-thu-hoi', email: 'b3@abc.vn', inviteTokenHash: `h:${tok(3)}`, status: 'REVOKED' }));
  const { svc } = setup(s);
  const u = { id: 'u-moi', email: 'moi@gmail.com' };
  await assert.rejects(svc.acceptInvite(u, 'ngan'), { code: 'INVITE_NOT_FOUND' });
  await assert.rejects(svc.acceptInvite(u, tok(9)), { code: 'INVITE_NOT_FOUND' });
  await assert.rejects(svc.acceptInvite(u, tok(1)), { code: 'INVITE_EXPIRED' });
  await assert.rejects(svc.acceptInvite(u, tok(2)), { code: 'INVITE_ALREADY_ACCEPTED' });
  await assert.rejects(svc.acceptInvite(u, tok(3)), { code: 'INVITE_REVOKED' });
  assert.equal(s.seats.length, 0);

  s.orgs[0] = org({ ...s.orgs[0], status: 'CLOSED' });
  s.members.push(member({ id: 'm-ok', email: 'b4@abc.vn', inviteTokenHash: `h:${tok(4)}` }));
  await assert.rejects(svc.acceptInvite(u, tok(4)), { code: 'INVITE_ORG_INACTIVE' });
});

test('tổ chức chưa có đơn mua ghế đã thanh toán → NO_SEAT_PLAN, không kích hoạt thành viên', async () => {
  const s = abc();
  s.plans = {};
  s.members.push(member({ id: 'm-binh', email: 'binh@abc.vn', inviteTokenHash: `h:${tok(1)}` }));
  const { svc } = setup(s);
  await assert.rejects(svc.acceptInvite({ id: 'u-binh', email: 'b@x.vn' }, tok(1)), { code: 'NO_SEAT_PLAN' });
  assert.equal(s.members.find((m) => m.id === 'm-binh')!.status, 'INVITED');
  assert.equal(s.seats.length, 0);
});

test('một người không chiếm hai ghế của cùng tổ chức', async () => {
  const s = abc();
  s.members.push(member({ id: 'm-them', email: 'nv2@abc.vn', inviteTokenHash: `h:${tok(1)}` }));
  const { svc } = setup(s);
  await assert.rejects(svc.acceptInvite({ id: 'u-nv', email: 'nv@abc.vn' }, tok(1)), { code: 'ALREADY_IN_ORG' });
  assert.equal(s.seats.length, 0);
});

test('hết ghế → NO_SEATS_AVAILABLE và transaction rollback (thành viên vẫn INVITED)', async () => {
  const s = abc({ seatsTotal: 1 });
  s.seats.push({ id: 'e1', organizationId: 'org-a', userId: 'u-nv', resourceId: 'p-pro', expiresAt: null, revokedAt: null, note: '' });
  s.members.push(member({ id: 'm-binh', email: 'binh@abc.vn', inviteTokenHash: `h:${tok(1)}` }));
  const { svc } = setup(s);
  await assert.rejects(svc.acceptInvite({ id: 'u-binh', email: 'b@x.vn' }, tok(1)), { code: 'NO_SEATS_AVAILABLE' });
  const row = s.members.find((m) => m.id === 'm-binh')!;
  assert.equal(row.status, 'INVITED');
  assert.equal(row.userId, null);
  assert.equal(row.inviteTokenHash, `h:${tok(1)}`, 'token còn dùng được khi tổ chức mua thêm ghế');
  assert.equal(s.seats.length, 1);
  assert.deepEqual(s.audits, []);
});

// ---------- FR-B2B-02: thu hồi ghế ----------

test('thu hồi ghế: MEMBER không được, OWNER không bị thu hồi, ghế trống cấp lại cho người khác', async () => {
  const s = abc({ seatsTotal: 1 });
  s.seats.push({ id: 'e1', organizationId: 'org-a', userId: 'u-nv', resourceId: 'p-pro', expiresAt: null, revokedAt: null, note: '' });
  s.members.push(member({ id: 'm-binh', email: 'binh@abc.vn', inviteTokenHash: `h:${tok(1)}` }));
  const { svc } = setup(s);

  await assert.rejects(svc.revokeSeat(plainMember, 'org-a', 'm-nv'), { code: 'FORBIDDEN' });
  await assert.rejects(svc.revokeSeat(owner, 'org-a', 'm-owner'), { code: 'CANNOT_REVOKE_OWNER' });
  await assert.rejects(svc.revokeSeat(owner, 'org-a', 'm-khong-co'), { code: 'NOT_FOUND' });

  const res = await svc.revokeSeat(owner, 'org-a', 'm-nv', '  nghỉ việc  ');
  assert.deepEqual(res, { revoked: true, seatsUsed: 0 });
  assert.equal(s.members.find((m) => m.id === 'm-nv')!.status, 'REVOKED');
  assert.equal(s.seats[0].revokedAt?.toISOString(), NOW.toISOString());
  assert.equal(s.seats[0].note, 'nghỉ việc');
  assert.deepEqual(s.audits.map((a) => a.action), ['ORG_SEAT_REVOKE']);

  // ghế trống → người khác nhận được
  await svc.acceptInvite({ id: 'u-binh', email: 'b@x.vn' }, tok(1));
  assert.equal(s.seats.filter((e) => !e.revokedAt).length, 1);

  // thu hồi lần hai không gây lỗi
  const again = await svc.revokeSeat(owner, 'org-a', 'm-nv');
  assert.equal(again.revoked, false);
});

test('cách ly tổ chức: quản trị tổ chức A không chạm được dữ liệu tổ chức B', async () => {
  const s = abc();
  s.orgs.push(org({ id: 'org-b', name: 'Công ty XYZ', ownerUserId: 'u-b-owner' }));
  s.members.push(member({ id: 'm-b-owner', organizationId: 'org-b', userId: 'u-b-owner', email: 'o@xyz.vn', role: 'OWNER', status: 'ACTIVE' }));
  s.members.push(member({ id: 'm-b-nv', organizationId: 'org-b', userId: 'u-b-nv', email: 'nv@xyz.vn', role: 'MEMBER', status: 'ACTIVE' }));
  const { svc } = setup(s);

  await assert.rejects(svc.inviteMembers(owner, 'org-b', 'x@xyz.vn'), { code: 'NOT_ORG_MEMBER' });
  await assert.rejects(svc.revokeSeat(owner, 'org-b', 'm-b-nv'), { code: 'NOT_ORG_MEMBER' });
  await assert.rejects(svc.teamProgress(owner, 'org-b'), { code: 'NOT_ORG_MEMBER' });
  await assert.rejects(svc.overview(owner, 'org-b'), { code: 'NOT_ORG_MEMBER' });
  await assert.rejects(svc.myOrgOrders(owner, 'org-b'), { code: 'NOT_ORG_MEMBER' });
  await assert.rejects(svc.seatUsage(owner, 'org-b'), { code: 'NOT_ORG_MEMBER' });

  // thành viên tổ chức B gửi memberId của tổ chức A cũng không được
  const bOwner: UserActor = { id: 'u-b-owner', email: 'o@xyz.vn', name: 'XYZ' };
  await assert.rejects(svc.revokeSeat(bOwner, 'org-b', 'm-nv'), { code: 'NOT_FOUND' });
  assert.equal(s.members.find((m) => m.id === 'm-nv')!.status, 'ACTIVE');
});

// ---------- FR-B2B-03 ----------

const PROGRESS = {
  members: [
    { memberId: 'm-owner', userId: 'u-owner', name: 'Chủ tổ chức', role: 'OWNER' as const },
    { memberId: 'm-nv', userId: 'u-nv', name: 'Nhân viên', role: 'MEMBER' as const },
  ],
  events: [
    { userId: 'u-nv', lessonId: 'l1', courseId: 'c1', completedAt: new Date('2026-02-10T00:00:00Z'), updatedAt: new Date('2026-02-10T00:00:00Z') },
  ],
  lessons: [
    { lessonId: 'l1', courseId: 'c1', courseTitle: 'Vibe coding', lessonTitle: 'Bài 1', sortOrder: 1 },
    { lessonId: 'l2', courseId: 'c1', courseTitle: 'Vibe coding', lessonTitle: 'Bài 2', sortOrder: 2 },
  ],
};

test('FR-B2B-03: bảng tiến độ chỉ cho quản trị tổ chức, gom 3 truy vấn cố định, không có email', async () => {
  const s = abc();
  const { svc, progress } = setup(s, PROGRESS);
  await assert.rejects(svc.teamProgress(plainMember, 'org-a'), { code: 'FORBIDDEN' });

  const rows = await svc.teamProgress(owner, 'org-a');
  assert.deepEqual(progress.calls, ['activeMembers', 'progressForUsers:2', 'lessonsOfCourses:1']);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'Nhân viên');
  assert.equal(rows[0].completedLessons, 1);
  assert.equal(rows[0].totalLessons, 2);
  assert.equal(rows[0].percent, 50);
  assert.equal(JSON.stringify(rows).includes('@'), false);
});

test('xuất CSV tiến độ: có ghi audit, không chứa email', async () => {
  const s = abc();
  const { svc } = setup(s, PROGRESS);
  const csv = await svc.teamProgressCsv(owner, 'org-a');
  assert.ok(csv.startsWith('Thành viên,Vai trò,Khóa học'));
  assert.ok(csv.includes('Nhân viên,MEMBER,Vibe coding,1,2,50,Bài 2'));
  assert.equal(csv.includes('@'), false);
  assert.deepEqual(s.audits.map((a) => a.action), ['ORG_PROGRESS_EXPORT']);
});

test('đội chưa có ai ACTIVE thì không gọi tới bảng tiến độ', async () => {
  const s = abc();
  const { svc, progress } = setup(s, { members: [] });
  assert.deepEqual(await svc.teamProgress(owner, 'org-a'), []);
  assert.deepEqual(progress.calls, ['activeMembers']);
});

test('trang quản trị tổ chức: ghế còn lại + danh sách thành viên (email chỉ trong phạm vi này)', async () => {
  const s = abc({ seatsTotal: 2 });
  s.seats.push({ id: 'e1', organizationId: 'org-a', userId: 'u-nv', resourceId: 'p-pro', expiresAt: null, revokedAt: null, note: '' });
  const { svc } = setup(s);
  const o = await svc.overview(owner, 'org-a');
  assert.equal(o.seatsTotal, 2);
  assert.equal(o.seatsUsed, 1);
  assert.equal(o.seatsLeft, 1);
  assert.equal(o.canInvite, true);
  assert.equal(o.myRole, 'OWNER');
  assert.deepEqual(o.members.map((m) => m.email).sort(), ['nv@abc.vn', 'owner@abc.vn']);
  assert.equal(o.members.find((m) => m.id === 'm-nv')!.hasSeat, true);
  assert.equal(o.members.find((m) => m.id === 'm-owner')!.hasSeat, false);

  assert.deepEqual(await svc.myTeams('u-nv'), [{ organization: s.orgs[0], role: 'MEMBER', seatsUsed: 1 }]);
  assert.deepEqual(await svc.myTeams('u-out'), []);
});

// ---------- FR-B2B-06 ----------

const B2B_ORDER: B2bOrderRow = {
  orderId: 'o1', code: 'WYS12345678', organizationId: 'org-a', organizationName: 'Công ty ABC',
  taxCode: '0101234567', invoiceEmail: 'kt@abc.vn', status: 'PAID', totalVnd: 24_000_000, paidVnd: 24_000_000,
  createdAt: new Date('2026-02-01T00:00:00Z'), paidAt: new Date('2026-02-01T01:00:00Z'),
  invoiceInfo: { companyName: 'CÔNG TY TNHH ABC' }, items: ['Wyskil Pro 12 tháng x 25 ghế'],
};

test('FR-B2B-06: chỉ người có quyền doanh thu xem/xuất danh sách đơn B2B, có ghi audit', async () => {
  const s = abc();
  const { svc } = setup(s, {}, [B2B_ORDER]);
  await assert.rejects(svc.b2bOrders(SUPPORT), { code: 'FORBIDDEN' });
  await assert.rejects(svc.b2bOrdersCsv(EDITOR), { code: 'FORBIDDEN' });

  assert.equal((await svc.b2bOrders(ADMIN)).length, 1);
  const csv = await svc.b2bOrdersCsv(ADMIN, 'org-a');
  assert.ok(csv.includes('WYS12345678'));
  assert.ok(csv.includes('24000000'));
  assert.deepEqual(s.audits.map((a) => a.action), ['B2B_BILLING_EXPORT']);
  assert.equal(s.audits[0].entityId, 'org-a');
});

test('quản trị tổ chức xem được đơn mua ghế của chính tổ chức mình', async () => {
  const s = abc();
  const { svc } = setup(s, {}, [B2B_ORDER]);
  assert.equal((await svc.myOrgOrders(owner, 'org-a')).length, 1);
  await assert.rejects(svc.myOrgOrders(plainMember, 'org-a'), { code: 'FORBIDDEN' });
});

test('danh sách tổ chức cho nhân sự Wyskil cần quyền orders.view', async () => {
  const s = abc();
  const { svc } = setup(s);
  await assert.rejects(svc.organizations(EDITOR), { code: 'FORBIDDEN' });
  const list = await svc.organizations(SUPPORT);
  assert.equal(list.length, 1);
  assert.equal(list[0].memberCount, 2);
  assert.equal(list[0].seatsUsed, 0);
});
