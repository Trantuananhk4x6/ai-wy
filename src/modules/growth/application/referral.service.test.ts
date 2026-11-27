import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDomainError } from '@/shared/lib/errors';
import { makeReferralService } from './referral.service';
import type {
  AssignedCouponRecord, GrowthRepos, OrderReader, ReferralCodeRecord, ReferralRecord, ReferralRewardRecord, SkillRewardReader,
} from './ports';
import type { ReferralRewardStatus, ReferralStatus } from '../domain/referral';

/** Bộ giả lập trong bộ nhớ – test nghiệp vụ giới thiệu không cần database */
function fakes(opts: { paidOrders?: { id: string; userId: string }[] } = {}) {
  let seq = 0;
  const nextId = (p: string) => `${p}${++seq}`;
  const codes: ReferralCodeRecord[] = [];
  const referrals: ReferralRecord[] = [];
  const rewards: ReferralRewardRecord[] = [];
  const coupons: (AssignedCouponRecord & { note: string })[] = [];
  const entitlements: { id: string; userId: string; skillId: string; note: string }[] = [];
  const paid = opts.paidOrders ?? [];
  let rollbacks = 0;

  const repos: GrowthRepos = {
    codes: {
      async findByUser(userId) { return codes.find((c) => c.userId === userId) ?? null; },
      async findByCode(code) { return codes.find((c) => c.code === code) ?? null; },
      async insert(userId, code) {
        if (codes.some((c) => c.userId === userId || c.code === code)) return null; // unique index
        const rec = { id: nextId('rc'), userId, code, createdAt: new Date() };
        codes.push(rec);
        return rec;
      },
    },
    referrals: {
      async findById(id) { return referrals.find((r) => r.id === id) ?? null; },
      async findByInvited(invitedUserId) { return referrals.find((r) => r.invitedUserId === invitedUserId) ?? null; },
      async findByFirstOrder(orderId) { return referrals.find((r) => r.firstOrderId === orderId) ?? null; },
      async listByReferrer(referrerUserId) { return referrals.filter((r) => r.referrerUserId === referrerUserId); },
      async insertPending(i) {
        if (referrals.some((r) => r.invitedUserId === i.invitedUserId)) return null; // unique invited_user_id
        const rec: ReferralRecord = {
          id: nextId('ref'), ...i, status: 'PENDING', firstOrderId: null, qualifiedAt: null,
          rewardedAt: null, voidReason: null, createdAt: new Date(),
        };
        referrals.push(rec);
        return rec;
      },
      async qualify(referralId, i) {
        const r = referrals.find((x) => x.id === referralId && x.status === 'PENDING'); // cập nhật có điều kiện
        if (!r) return null;
        Object.assign(r, { status: 'QUALIFIED' as ReferralStatus, firstOrderId: i.firstOrderId, qualifiedAt: i.at });
        return r;
      },
      async markRewarded(referralId, at) {
        const r = referrals.find((x) => x.id === referralId && x.status === 'QUALIFIED');
        if (!r) return false;
        Object.assign(r, { status: 'REWARDED' as ReferralStatus, rewardedAt: at });
        return true;
      },
      async markVoid(referralId, reason, from) {
        const r = referrals.find((x) => x.id === referralId && from.includes(x.status));
        if (!r) return false;
        Object.assign(r, { status: 'VOID' as ReferralStatus, voidReason: reason });
        return true;
      },
    },
    rewards: {
      async findById(id) { return rewards.find((r) => r.id === id) ?? null; },
      async findByReferral(referralId) { return rewards.find((r) => r.referralId === referralId) ?? null; },
      async listForUser(userId) { return rewards.filter((r) => r.userId === userId); },
      async issue(i) {
        if (rewards.some((r) => r.referralId === i.referralId)) return null; // unique referral_id
        const rec: ReferralRewardRecord = {
          id: nextId('rw'), ...i, couponId: null, skillId: null, entitlementId: null,
          creditVnd: null, claimedAt: null, createdAt: new Date(),
        };
        rewards.push(rec);
        return rec;
      },
      async claimSkill(rewardId, i, from) {
        const r = rewards.find((x) => x.id === rewardId && from.includes(x.status)); // cập nhật có điều kiện
        if (!r) return false;
        Object.assign(r, { status: 'CLAIMED' as ReferralRewardStatus, skillId: i.skillId, entitlementId: i.entitlementId, claimedAt: i.at });
        return true;
      },
      async markVoid(rewardId, from) {
        const r = rewards.find((x) => x.id === rewardId && from.includes(x.status));
        if (!r) return false;
        Object.assign(r, { status: 'VOID' as ReferralRewardStatus });
        return true;
      },
    },
    coupons: {
      async create(i) {
        if (coupons.some((c) => c.code === i.code)) return null; // unique coupons.code
        const rec = { id: nextId('cp'), code: i.code, assignedUserId: i.assignedUserId, validTo: i.validTo, note: i.note };
        coupons.push(rec);
        return rec;
      },
      async findForUser(userId, note) { return coupons.find((c) => c.assignedUserId === userId && c.note === note) ?? null; },
    },
    entitlements: {
      async hasSkill(userId, skillId) { return entitlements.some((e) => e.userId === userId && e.skillId === skillId); },
      async grantSkill(i) {
        const rec = { id: nextId('ent'), ...i };
        entitlements.push(rec);
        return rec.id;
      },
    },
  };

  const orders: OrderReader = {
    async find(orderId) { const o = paid.find((x) => x.id === orderId); return o ? { id: o.id, userId: o.userId, status: 'PAID', paidAt: new Date() } : null; },
    async firstPaidOrderId(userId) { return paid.find((o) => o.userId === userId)?.id ?? null; },
  };

  const prices = new Map<string, number>([['s-cheap', 29_000], ['s-cap', 49_000], ['s-pricey', 199_000]]);
  const skills: SkillRewardReader = {
    async priceOf(skillId) { return prices.get(skillId) ?? null; },
    async withinBudget(max) {
      return [...prices].filter(([, p]) => p <= max).map(([skillId, priceVnd]) => ({ skillId, title: skillId, slug: skillId, priceVnd }));
    },
  };

  // UoW giả: rollback = hoàn tác bằng ảnh chụp mảng khi hàm ném lỗi
  const uow = async <T>(fn: (r: GrowthRepos) => Promise<T>): Promise<T> => {
    const snap = { referrals: referrals.map((r) => ({ ...r })), rewards: rewards.map((r) => ({ ...r })), entitlements: [...entitlements], coupons: [...coupons], codes: [...codes] };
    try {
      return await fn(repos);
    } catch (e) {
      rollbacks++;
      referrals.splice(0, referrals.length, ...snap.referrals);
      rewards.splice(0, rewards.length, ...snap.rewards);
      entitlements.splice(0, entitlements.length, ...snap.entitlements);
      coupons.splice(0, coupons.length, ...snap.coupons);
      codes.splice(0, codes.length, ...snap.codes);
      throw e;
    }
  };

  let r = 0;
  const service = makeReferralService({ repos, uow, orders, skills, random: () => ((r++ * 7 + 3) % 31) / 31 });
  return { service, repos, codes, referrals, rewards, coupons, entitlements, rollbacks: () => rollbacks };
}

const code = async (f: ReturnType<typeof fakes>, userId: string) => (await f.service.myCode(userId)).code;

test('mỗi người đúng một mã giới thiệu, gọi lại trả đúng mã cũ', async () => {
  const f = fakes();
  const a = await code(f, 'u1');
  assert.equal(await code(f, 'u1'), a);
  assert.equal(f.codes.filter((c) => c.userId === 'u1').length, 1);
  assert.notEqual(await code(f, 'u2'), a);
});

test('đăng ký kèm mã → referral PENDING + mã giảm 20% riêng cho bạn mới', async () => {
  const f = fakes();
  const c = await code(f, 'u1');
  const res = await f.service.recordSignup('u2', ` ${c.toLowerCase()} `);
  if (!res.recorded) throw new Error('phải ghi nhận được lượt giới thiệu');
  assert.equal(f.referrals[0].status, 'PENDING');
  assert.equal(f.referrals[0].referrerUserId, 'u1');
  assert.equal(f.coupons[0].assignedUserId, 'u2');
  assert.equal(res.couponCode, f.coupons[0].code);
  assert.equal((await f.service.invitedCoupon('u2'))!.code, f.coupons[0].code);
});

test('mã rác / mã không tồn tại → bỏ qua, đăng ký không lỗi', async () => {
  const f = fakes();
  assert.deepEqual(await f.service.recordSignup('u2', ''), { recorded: false, reason: 'NO_CODE' });
  assert.deepEqual(await f.service.recordSignup('u2', 'xx'), { recorded: false, reason: 'NO_CODE' });
  assert.deepEqual(await f.service.recordSignup('u2', 'ZZZZZZZZ'), { recorded: false, reason: 'NO_CODE' });
  assert.equal(f.referrals.length, 0);
});

test('tự giới thiệu chính mình → DomainError', async () => {
  const f = fakes();
  const c = await code(f, 'u1');
  await assert.rejects(() => f.service.recordSignup('u1', c), (e) => isDomainError(e, 'REFERRAL_SELF'));
  assert.equal(f.referrals.length, 0);
});

test('ghi nhận trùng người giới thiệu → trả ALREADY_RECORDED, không lỗi 500', async () => {
  const f = fakes();
  const c1 = await code(f, 'u1');
  const c2 = await code(f, 'u9');
  assert.equal((await f.service.recordSignup('u2', c1)).recorded, true);
  assert.deepEqual(await f.service.recordSignup('u2', c1), { recorded: false, reason: 'ALREADY_RECORDED' });
  assert.deepEqual(await f.service.recordSignup('u2', c2), { recorded: false, reason: 'ALREADY_RECORDED' });
  assert.equal(f.referrals.length, 1);
  assert.equal(f.coupons.length, 1);
});

test('đơn đầu của bạn mới PAID → QUALIFIED + mở thưởng 49.000đ, chạy lại không thưởng thêm', async () => {
  const f = fakes({ paidOrders: [{ id: 'o1', userId: 'u2' }] });
  await f.service.recordSignup('u2', await code(f, 'u1'));
  const out = await f.service.onOrderPaid('o1');
  assert.ok(out);
  assert.equal(f.referrals[0].status, 'QUALIFIED');
  assert.equal(f.referrals[0].firstOrderId, 'o1');
  assert.ok(f.referrals[0].qualifiedAt instanceof Date);
  assert.equal(f.rewards.length, 1);
  assert.equal(f.rewards[0].userId, 'u1');
  assert.deepEqual([f.rewards[0].kind, f.rewards[0].status, f.rewards[0].maxValueVnd], ['SKILL_CHOICE', 'ISSUED', 49_000]);
  assert.equal(await f.service.onOrderPaid('o1'), null); // webhook gửi lại
  assert.equal(f.rewards.length, 1);
});

test('đơn thứ hai không mở thưởng thêm; người không được giới thiệu thì bỏ qua', async () => {
  const f = fakes({ paidOrders: [{ id: 'o1', userId: 'u2' }, { id: 'o2', userId: 'u2' }, { id: 'o3', userId: 'u7' }] });
  await f.service.recordSignup('u2', await code(f, 'u1'));
  assert.ok(await f.service.onOrderPaid('o1'));
  assert.equal(await f.service.onOrderPaid('o2'), null);
  assert.equal(await f.service.onOrderPaid('o3'), null);
  assert.equal(await f.service.onOrderPaid('khong-co'), null);
  assert.equal(f.rewards.length, 1);
});

async function qualified() {
  const f = fakes({ paidOrders: [{ id: 'o1', userId: 'u2' }] });
  await f.service.recordSignup('u2', await code(f, 'u1'));
  const out = (await f.service.onOrderPaid('o1'))!;
  return { f, rewardId: out.rewardId };
}

test('nhận thưởng: skill ≤ 49.000đ → cấp quyền, CLAIMED, referral REWARDED', async () => {
  const { f, rewardId } = await qualified();
  const list = await f.service.rewardableSkills(rewardId, 'u1', 'vi');
  assert.deepEqual(list.map((s) => s.skillId).sort(), ['s-cap', 's-cheap']);
  const res = await f.service.claimSkillReward('u1', rewardId, 's-cap');
  assert.equal(res.skillId, 's-cap');
  assert.equal(f.entitlements.length, 1);
  assert.equal(f.entitlements[0].userId, 'u1');
  assert.equal(f.rewards[0].status, 'CLAIMED');
  assert.equal(f.rewards[0].entitlementId, res.entitlementId);
  assert.ok(f.rewards[0].claimedAt instanceof Date);
  assert.equal(f.referrals[0].status, 'REWARDED');
});

test('skill vượt 49.000đ → DomainError, không cấp quyền', async () => {
  const { f, rewardId } = await qualified();
  await assert.rejects(() => f.service.claimSkillReward('u1', rewardId, 's-pricey'), (e) => isDomainError(e, 'REWARD_SKILL_TOO_EXPENSIVE'));
  assert.equal(f.entitlements.length, 0);
  assert.equal(f.rewards[0].status, 'ISSUED');
});

test('nhận thưởng 2 lần / thưởng của người khác / skill không bán → chặn', async () => {
  const { f, rewardId } = await qualified();
  await f.service.claimSkillReward('u1', rewardId, 's-cheap');
  await assert.rejects(() => f.service.claimSkillReward('u1', rewardId, 's-cap'), (e) => isDomainError(e, 'REWARD_NOT_CLAIMABLE'));
  await assert.rejects(() => f.service.claimSkillReward('u5', rewardId, 's-cap'), (e) => isDomainError(e, 'REWARD_NOT_FOUND'));
  await assert.rejects(() => f.service.claimSkillReward('u1', rewardId, 'khong-co'), (e) => isDomainError(e, 'REWARD_SKILL_NOT_FOUND'));
  assert.equal(f.entitlements.length, 1); // chỉ cấp đúng một lần
});

test('chạy đua nhận thưởng: transaction rollback nên không cấp quyền thừa', async () => {
  const { f, rewardId } = await qualified();
  // giả lập tab khác nhận xong ngay trước khi transaction này ghi CLAIMED
  const original = f.repos.rewards.claimSkill;
  f.repos.rewards.claimSkill = async () => false;
  await assert.rejects(() => f.service.claimSkillReward('u1', rewardId, 's-cheap'), (e) => isDomainError(e, 'REWARD_NOT_CLAIMABLE'));
  assert.equal(f.entitlements.length, 0);
  assert.equal(f.rollbacks(), 1);
  f.repos.rewards.claimSkill = original;
});

test('hoàn tiền đơn đầu: chưa nhận thưởng → VOID cả lượt và thưởng', async () => {
  const { f } = await qualified();
  assert.deepEqual(await f.service.voidForOrder('o1', 'REFUND:rf1'), { voided: true, reason: 'OK' });
  assert.equal(f.referrals[0].status, 'VOID');
  assert.equal(f.referrals[0].voidReason, 'REFUND:rf1');
  assert.equal(f.rewards[0].status, 'VOID');
  assert.deepEqual(await f.service.voidForOrder('o1', 'lan-hai'), { voided: false, reason: 'ALREADY_VOID' });
});

test('hoàn tiền sau khi thưởng đã nhận → giữ nguyên, không thu lại quyền', async () => {
  const { f, rewardId } = await qualified();
  await f.service.claimSkillReward('u1', rewardId, 's-cheap');
  assert.deepEqual(await f.service.voidForOrder('o1', 'REFUND:rf2'), { voided: false, reason: 'REWARD_CLAIMED' });
  assert.equal(f.referrals[0].status, 'REWARDED');
  assert.equal(f.entitlements.length, 1);
  assert.deepEqual(await f.service.voidForOrder('khong-co', 'x'), { voided: false, reason: 'NO_REFERRAL' });
});

test('trang "Mời bạn": mã, đường dẫn, thống kê, danh sách', async () => {
  const f = fakes({ paidOrders: [{ id: 'o1', userId: 'u2' }] });
  const c = await code(f, 'u1');
  await f.service.recordSignup('u2', c);
  await f.service.recordSignup('u3', c);
  await f.service.onOrderPaid('o1');
  const o = await f.service.overview('u1');
  assert.equal(o.code, c);
  assert.equal(o.invitePath, `/register?ref=${c}`);
  assert.equal(o.maxRewardVnd, 49_000);
  assert.deepEqual(o.counts, { total: 2, pending: 1, qualified: 1, rewarded: 0, voided: 0 });
  assert.equal(o.rewards.length, 1);
});
