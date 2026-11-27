/**
 * Chứng minh KHÔNG BAO GIỜ cấp quá `seats_total` khi nhiều nhân viên nhận lời mời cùng lúc.
 *
 * `makeFakeUow` cho các transaction đan xen tự do (mỗi `await` là một điểm nhường lượt),
 * còn `claimSeat` mô phỏng CHÈN CÓ ĐIỀU KIỆN của SQLite: đếm ghế và chèn dòng xảy ra
 * liền nhau. Nếu service đọc số ghế rồi mới ghi (kiểu "đọc – ghi" hai bước) thì các test
 * dưới đây sẽ cấp vượt ghế và thất bại.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDomainError } from '@/shared/lib/errors';
import { makeTeamsService } from './teams.service';
import type { UserActor } from './ports';
import {
  emptyStore, fakeAudit, fakeBilling, fakeMailer, fakeTokens, makeFakeProgress, makeFakeRepo,
  makeFakeUow, member, org, type Store,
} from './fakes.test-support';

const NOW = new Date('2026-03-01T00:00:00.000Z');
const tok = (n: number) => `tok${n}-`.padEnd(40, 'x');
const owner: UserActor = { id: 'u-owner', email: 'owner@abc.vn', name: 'Chủ tổ chức' };

/** Tổ chức có `seatsTotal` ghế và `invited` lời mời đang chờ */
function scenario(seatsTotal: number, invited: number) {
  const s: Store = emptyStore();
  s.orgs.push(org({ id: 'org-a', seatsTotal }));
  s.members.push(member({ id: 'm-owner', userId: 'u-owner', email: 'owner@abc.vn', role: 'OWNER', status: 'ACTIVE', inviteTokenHash: null }));
  for (let i = 1; i <= invited; i++) {
    s.members.push(member({ id: `m-${i}`, email: `nv${i}@abc.vn`, inviteTokenHash: `h:${tok(i)}` }));
  }
  const svc = makeTeamsService({
    repo: makeFakeRepo(s),
    progress: makeFakeProgress(),
    billing: fakeBilling(),
    audit: fakeAudit(s),
    tokens: fakeTokens(),
    mailer: fakeMailer(s),
    urls: { accept: (l, t) => `https://wyskil.com/${l}/nhom/loi-moi/${t}` },
    uow: makeFakeUow(s),
    now: () => NOW,
  });
  return { s, svc };
}

const activeSeats = (s: Store) => s.seats.filter((e) => !e.revokedAt);
const codes = (rs: PromiseSettledResult<unknown>[]) =>
  rs.filter((r) => r.status === 'rejected').map((r) => (isDomainError(r.reason) ? r.reason.code : String(r.reason)));

test('10 người nhận lời mời cùng lúc, tổ chức chỉ có 3 ghế → đúng 3 người được cấp', async () => {
  const { s, svc } = scenario(3, 10);
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, (_, i) => svc.acceptInvite({ id: `u-${i + 1}`, email: `nv${i + 1}@abc.vn` }, tok(i + 1))),
  );

  const ok = results.filter((r) => r.status === 'fulfilled');
  assert.equal(ok.length, 3, 'không bao giờ cấp quá seats_total');
  assert.equal(activeSeats(s).length, 3);
  assert.deepEqual([...new Set(codes(results))], ['NO_SEATS_AVAILABLE']);

  // mỗi ghế thuộc một người khác nhau, đúng tổ chức
  assert.equal(new Set(activeSeats(s).map((e) => e.userId)).size, 3);
  assert.ok(activeSeats(s).every((e) => e.organizationId === 'org-a'));

  // người không nhận được ghế thì transaction rollback: vẫn INVITED, token còn dùng lại được
  const activeMembers = s.members.filter((m) => m.status === 'ACTIVE' && m.role !== 'OWNER');
  assert.equal(activeMembers.length, 3);
  const stillInvited = s.members.filter((m) => m.status === 'INVITED');
  assert.equal(stillInvited.length, 7);
  assert.ok(stillInvited.every((m) => !!m.inviteTokenHash));
  assert.equal(s.audits.length, 3);
});

test('0 ghế → không ai nhận được, không có entitlement nào', async () => {
  const { s, svc } = scenario(0, 4);
  const results = await Promise.allSettled(
    Array.from({ length: 4 }, (_, i) => svc.acceptInvite({ id: `u-${i + 1}`, email: `nv${i + 1}@abc.vn` }, tok(i + 1))),
  );
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 0);
  assert.equal(s.seats.length, 0);
  assert.deepEqual([...new Set(codes(results))], ['NO_SEATS_AVAILABLE']);
});

test('số ghế bằng số người mời → tất cả nhận được, không thiếu không thừa', async () => {
  const { s, svc } = scenario(5, 5);
  const results = await Promise.allSettled(
    Array.from({ length: 5 }, (_, i) => svc.acceptInvite({ id: `u-${i + 1}`, email: `nv${i + 1}@abc.vn` }, tok(i + 1))),
  );
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 5);
  assert.equal(activeSeats(s).length, 5);
});

test('thu hồi ghế rồi mời lại: ghế trống dùng được, tổng vẫn không vượt seats_total', async () => {
  const { s, svc } = scenario(2, 6);
  const first = await Promise.allSettled(
    [1, 2, 3].map((i) => svc.acceptInvite({ id: `u-${i}`, email: `nv${i}@abc.vn` }, tok(i))),
  );
  assert.equal(first.filter((r) => r.status === 'fulfilled').length, 2);

  // thu hồi tất cả ghế đang dùng
  for (const m of s.members.filter((x) => x.status === 'ACTIVE' && x.role !== 'OWNER')) {
    await svc.revokeSeat(owner, 'org-a', m.id);
  }
  assert.equal(activeSeats(s).length, 0);

  const second = await Promise.allSettled(
    [4, 5, 6].map((i) => svc.acceptInvite({ id: `u-${i}`, email: `nv${i}@abc.vn` }, tok(i))),
  );
  assert.equal(second.filter((r) => r.status === 'fulfilled').length, 2);
  assert.equal(activeSeats(s).length, 2, 'ghế đã thu hồi không tính vào số ghế đã dùng');
  assert.equal(s.seats.length, 4, 'entitlement cũ vẫn lưu lại kèm revoked_at');
});

test('cùng một token bị bấm hai lần song song chỉ cấp một ghế', async () => {
  const { s, svc } = scenario(5, 1);
  const results = await Promise.allSettled([
    svc.acceptInvite({ id: 'u-1', email: 'nv1@abc.vn' }, tok(1)),
    svc.acceptInvite({ id: 'u-2', email: 'nv2@abc.vn' }, tok(1)),
  ]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(activeSeats(s).length, 1);
  assert.deepEqual([...new Set(codes(results))], ['INVITE_ALREADY_ACCEPTED']);
});
