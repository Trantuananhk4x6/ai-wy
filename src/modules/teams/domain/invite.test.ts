import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkInvite, INVITE_TTL_DAYS, inviteExpiry, inviteOutcome, isInviteExpired,
  isTokenHashShape, isTokenShape, outcomeWritesToken, type InviteRecordLite,
} from './invite';

const now = new Date('2026-03-01T00:00:00.000Z');
const invite = (p: Partial<InviteRecordLite> = {}): InviteRecordLite => ({
  organizationId: 'org-a', email: 'an@x.vn', role: 'MEMBER', status: 'INVITED',
  inviteExpiresAt: inviteExpiry(now), ...p,
});

test('hạn lời mời 14 ngày tính từ lúc mời', () => {
  assert.equal(INVITE_TTL_DAYS, 14);
  assert.equal(inviteExpiry(now).toISOString(), '2026-03-15T00:00:00.000Z');
  assert.equal(inviteExpiry(now, 3).toISOString(), '2026-03-04T00:00:00.000Z');
});

test('token hết hạn tính theo mốc <=, không có hạn thì không hết hạn', () => {
  assert.equal(isInviteExpired(new Date('2026-02-28T23:59:59.000Z'), now), true);
  assert.equal(isInviteExpired(now, now), true);
  assert.equal(isInviteExpired(new Date('2026-03-01T00:00:01.000Z'), now), false);
  assert.equal(isInviteExpired(null, now), false);
});

test('nhận lời mời: hợp lệ, hết hạn, đã nhận, bị thu hồi, không tồn tại, tổ chức ngưng', () => {
  assert.equal(checkInvite(invite(), 'ACTIVE', now), 'OK');
  assert.equal(checkInvite(null, 'ACTIVE', now), 'NOT_FOUND');
  assert.equal(checkInvite(invite({ inviteExpiresAt: new Date('2026-02-01T00:00:00.000Z') }), 'ACTIVE', now), 'EXPIRED');
  assert.equal(checkInvite(invite({ status: 'ACTIVE' }), 'ACTIVE', now), 'ALREADY_ACCEPTED');
  assert.equal(checkInvite(invite({ status: 'REVOKED' }), 'ACTIVE', now), 'REVOKED');
  assert.equal(checkInvite(invite(), 'SUSPENDED', now), 'ORG_INACTIVE');
  assert.equal(checkInvite(invite(), null, now), 'ORG_INACTIVE');
});

test('mời trùng email xử lý tử tế, không phải lỗi', () => {
  assert.equal(inviteOutcome(null), 'CREATE');
  assert.equal(inviteOutcome({ status: 'INVITED' }), 'RESEND');
  assert.equal(inviteOutcome({ status: 'ACTIVE' }), 'ALREADY_MEMBER');
  assert.equal(inviteOutcome({ status: 'REVOKED' }), 'REACTIVATE');
  assert.equal(outcomeWritesToken('ALREADY_MEMBER'), false);
  assert.equal(outcomeWritesToken('RESEND'), true);
  assert.equal(outcomeWritesToken('REACTIVATE'), true);
});

test('hình dạng token gốc (base64url) và băm SHA-256 hex', () => {
  assert.equal(isTokenShape('a'.repeat(43)), true);
  assert.equal(isTokenShape('abc'), false);
  assert.equal(isTokenShape('a'.repeat(40) + '=='), false);
  assert.equal(isTokenHashShape('f'.repeat(64)), true);
  assert.equal(isTokenHashShape('F'.repeat(64)), false);
  assert.equal(isTokenHashShape('f'.repeat(63)), false);
});
