import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canChangeMemberRole, canManageMembers, canRevokeMember, canViewTeamBoard, isInvitableRole,
  isOrgOperational, isPlausibleEmail, isScopedTo, normalizeOrgEmail, parseEmailList, type MembershipLite,
} from './org-member';

const m = (p: Partial<MembershipLite> = {}): MembershipLite => ({ organizationId: 'org-a', role: 'MEMBER', status: 'ACTIVE', ...p });

test('FR-B2B-02: chỉ OWNER/ADMIN đang hoạt động được mời và thu hồi ghế', () => {
  assert.equal(canManageMembers(m({ role: 'OWNER' })), true);
  assert.equal(canManageMembers(m({ role: 'ADMIN' })), true);
  assert.equal(canManageMembers(m({ role: 'MEMBER' })), false);
  assert.equal(canManageMembers(null), false);
  assert.equal(canManageMembers(undefined), false);
});

test('thành viên chưa nhận lời mời hoặc đã bị thu hồi thì không có quyền quản trị', () => {
  assert.equal(canManageMembers(m({ role: 'ADMIN', status: 'INVITED' })), false);
  assert.equal(canManageMembers(m({ role: 'OWNER', status: 'REVOKED' })), false);
});

test('bảng tiến độ đội chỉ dành cho người quản trị tổ chức', () => {
  assert.equal(canViewTeamBoard(m({ role: 'ADMIN' })), true);
  assert.equal(canViewTeamBoard(m({ role: 'MEMBER' })), false);
});

test('không thu hồi ghế hay hạ cấp OWNER; chỉ OWNER đổi được vai trò của ADMIN', () => {
  assert.equal(canRevokeMember(m({ role: 'ADMIN' }), { role: 'MEMBER' }), true);
  assert.equal(canRevokeMember(m({ role: 'ADMIN' }), { role: 'OWNER' }), false);
  assert.equal(canRevokeMember(m({ role: 'MEMBER' }), { role: 'MEMBER' }), false);
  assert.equal(canChangeMemberRole(m({ role: 'ADMIN' }), { role: 'ADMIN' }), false);
  assert.equal(canChangeMemberRole(m({ role: 'OWNER' }), { role: 'ADMIN' }), true);
  assert.equal(canChangeMemberRole(m({ role: 'OWNER' }), { role: 'OWNER' }), false);
});

test('cách ly tổ chức: quyền của tổ chức A không dùng được cho tổ chức B', () => {
  const actor = m({ organizationId: 'org-a', role: 'OWNER' });
  assert.equal(isScopedTo(actor, 'org-a'), true);
  assert.equal(isScopedTo(actor, 'org-b'), false);
  assert.equal(isScopedTo(null, 'org-a'), false);
});

test('tổ chức tạm ngưng/đóng thì không còn hoạt động', () => {
  assert.equal(isOrgOperational('ACTIVE'), true);
  assert.equal(isOrgOperational('SUSPENDED'), false);
  assert.equal(isOrgOperational('CLOSED'), false);
});

test('OWNER không nằm trong vai trò được mời qua email', () => {
  assert.equal(isInvitableRole('ADMIN'), true);
  assert.equal(isInvitableRole('MEMBER'), true);
  assert.equal(isInvitableRole('OWNER'), false);
  assert.equal(isInvitableRole('ADMINISTRATOR'), false);
});

test('chuẩn hóa và kiểm email', () => {
  assert.equal(normalizeOrgEmail('  An@Cong-Ty.VN '), 'an@cong-ty.vn');
  assert.equal(isPlausibleEmail('an@congty.vn'), true);
  assert.equal(isPlausibleEmail('an@congty'), false);
  assert.equal(isPlausibleEmail('an cong ty@x.vn'), false);
  assert.equal(isPlausibleEmail('a@b.c'), true);
  assert.equal(isPlausibleEmail(''), false);
});

test('dán danh sách email từ Excel: tách nhiều dấu phân cách, bỏ trùng, giữ thứ tự', () => {
  const list = parseEmailList('An@x.vn, binh@x.vn;  chi@x.vn\nAN@X.VN\n\n');
  assert.deepEqual(list, ['an@x.vn', 'binh@x.vn', 'chi@x.vn']);
  assert.deepEqual(parseEmailList('   '), []);
  assert.equal(parseEmailList(Array.from({ length: 50 }, (_, i) => `u${i}@x.vn`).join(','), 10).length, 10);
});
