import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  REFERRAL_REWARD_MAX_VALUE_VND, checkReferral, checkSkillClaim, planVoid, qualifies, summarizeReferrals,
  type ReferralRewardStatus, type ReferralStatus,
} from './referral';

test('không cho tự giới thiệu chính mình', () => {
  assert.deepEqual(checkReferral({ referrerUserId: 'u1', invitedUserId: 'u1', alreadyReferred: false }), { ok: false, error: 'REFERRAL_SELF' });
});

test('mỗi bạn mới chỉ thuộc đúng một người giới thiệu', () => {
  assert.deepEqual(checkReferral({ referrerUserId: 'u1', invitedUserId: 'u2', alreadyReferred: true }), { ok: false, error: 'REFERRAL_ALREADY_RECORDED' });
  assert.deepEqual(checkReferral({ referrerUserId: 'u1', invitedUserId: 'u2', alreadyReferred: false }), { ok: true });
  assert.deepEqual(checkReferral({ referrerUserId: '', invitedUserId: 'u2', alreadyReferred: false }), { ok: false, error: 'REFERRAL_CODE_INVALID' });
});

test('chỉ đơn ĐẦU đã PAID của bạn mới mới mở thưởng, và chỉ một lần', () => {
  assert.equal(qualifies({ status: 'PENDING', orderStatus: 'PAID', isFirstPaidOrder: true }), true);
  assert.equal(qualifies({ status: 'PENDING', orderStatus: 'PENDING', isFirstPaidOrder: true }), false);
  assert.equal(qualifies({ status: 'PENDING', orderStatus: 'PAID', isFirstPaidOrder: false }), false);
  for (const s of ['QUALIFIED', 'REWARDED', 'VOID'] as ReferralStatus[]) {
    assert.equal(qualifies({ status: s, orderStatus: 'PAID', isFirstPaidOrder: true }), false, s);
  }
});

const reward = { kind: 'SKILL_CHOICE', status: 'ISSUED', maxValueVnd: REFERRAL_REWARD_MAX_VALUE_VND } as const;

test('skill thưởng phải ≤ 49.000đ', () => {
  assert.deepEqual(checkSkillClaim(reward, { priceVnd: 49_000, owned: false }), { ok: true, maxValueVnd: 49_000 });
  assert.deepEqual(checkSkillClaim(reward, { priceVnd: 0, owned: false }), { ok: true, maxValueVnd: 49_000 });
  assert.deepEqual(checkSkillClaim(reward, { priceVnd: 49_001, owned: false }), { ok: false, error: 'REWARD_SKILL_TOO_EXPENSIVE' });
  assert.deepEqual(checkSkillClaim(reward, { priceVnd: 49_000.5, owned: false }), { ok: false, error: 'REWARD_SKILL_TOO_EXPENSIVE' }); // tiền là số nguyên VND
  assert.deepEqual(checkSkillClaim({ ...reward, maxValueVnd: null }, { priceVnd: 49_000, owned: false }), { ok: true, maxValueVnd: 49_000 });
});

test('thưởng đã nhận / sai loại / đã sở hữu skill → không nhận lại được', () => {
  assert.deepEqual(checkSkillClaim({ ...reward, status: 'CLAIMED' }, { priceVnd: 10_000, owned: false }), { ok: false, error: 'REWARD_NOT_CLAIMABLE' });
  assert.deepEqual(checkSkillClaim({ ...reward, status: 'VOID' }, { priceVnd: 10_000, owned: false }), { ok: false, error: 'REWARD_NOT_CLAIMABLE' });
  assert.deepEqual(checkSkillClaim({ ...reward, kind: 'CREDIT' }, { priceVnd: 10_000, owned: false }), { ok: false, error: 'REWARD_WRONG_KIND' });
  assert.deepEqual(checkSkillClaim(reward, { priceVnd: 10_000, owned: true }), { ok: false, error: 'REWARD_SKILL_OWNED' });
});

test('hoàn tiền đơn đầu: thưởng chưa nhận thì hủy luôn, đã nhận thì giữ nguyên', () => {
  assert.deepEqual(planVoid('QUALIFIED', 'ISSUED'), { voidReferral: true, voidReward: true, reason: 'OK' });
  assert.deepEqual(planVoid('PENDING', null), { voidReferral: true, voidReward: false, reason: 'OK' });
  assert.deepEqual(planVoid('REWARDED', 'CLAIMED'), { voidReferral: false, voidReward: false, reason: 'REWARD_CLAIMED' });
  assert.deepEqual(planVoid('VOID', 'VOID'), { voidReferral: false, voidReward: false, reason: 'ALREADY_VOID' });
  for (const s of ['PENDING', 'ISSUED'] as ReferralRewardStatus[]) assert.equal(planVoid('QUALIFIED', s).voidReward, true, s);
});

test('thống kê lượt giới thiệu', () => {
  const list: { status: ReferralStatus }[] = [{ status: 'PENDING' }, { status: 'PENDING' }, { status: 'QUALIFIED' }, { status: 'REWARDED' }, { status: 'VOID' }];
  assert.deepEqual(summarizeReferrals(list), { total: 5, pending: 2, qualified: 1, rewarded: 1, voided: 1 });
  assert.deepEqual(summarizeReferrals([]), { total: 0, pending: 0, qualified: 0, rewarded: 0, voided: 0 });
});
