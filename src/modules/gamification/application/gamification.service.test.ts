import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDomainError } from '@/shared/lib/errors';
import { emptySnapshot } from '../domain/badges';
import { makeGamificationService } from './gamification.service';
import type { CouponPlanInput, GamificationRepos, ProfileRecord, XpEventInput } from './ports';

/** Bộ giả lập trong bộ nhớ – test nghiệp vụ trò chơi hóa không cần database */
function fakes(opts: { now?: Date; names?: Record<string, string> } = {}) {
  let now = opts.now ?? new Date('2026-11-27T03:00:00Z'); // 10:00 giờ Việt Nam
  const names = opts.names ?? { u1: 'Trần Văn A', u2: 'Nguyễn Thị B' };
  const profiles = new Map<string, ProfileRecord>();
  const events: XpEventInput[] = [];
  const badges = new Map<string, Set<string>>();
  const coupons: CouponPlanInput[] = [];
  const redemptions: { userId: string; xpSpent: number; couponId: string }[] = [];

  const blank = (userId: string): ProfileRecord => ({ userId, xp: 0, xpSpent: 0, level: 'NEWCOMER', streakDays: 0, longestStreak: 0, lastActiveDay: null, publicProfile: false, publicSlug: null });
  const codes = (userId: string) => badges.get(userId) ?? new Set<string>();

  const repos: GamificationRepos = {
    profiles: {
      async find(userId) { return profiles.get(userId) ?? null; },
      async ensure(userId) {
        if (!profiles.has(userId)) profiles.set(userId, blank(userId));
        return profiles.get(userId)!;
      },
      async applyActivity(userId, p) {
        const r = profiles.get(userId) ?? blank(userId);
        r.xp += p.addXp;
        r.level = p.level;
        if (p.streak) Object.assign(r, p.streak);
        profiles.set(userId, r);
      },
      // mô phỏng UPDATE … WHERE xp - xp_spent >= amount
      async spendXp(userId, amount) {
        const r = profiles.get(userId);
        if (!r || r.xp - r.xpSpent < amount) return false;
        r.xpSpent += amount;
        return true;
      },
      async setPublicProfile(userId, v) {
        const r = profiles.get(userId) ?? blank(userId);
        r.publicProfile = v.enabled;
        r.publicSlug = v.slug;
        profiles.set(userId, r);
      },
      async findByPublicSlug(slug) {
        for (const r of profiles.values()) if (r.publicSlug === slug) return { ...r, name: names[r.userId] ?? '?' };
        return null;
      },
      async slugTakenByOther(slug, userId) {
        for (const r of profiles.values()) if (r.publicSlug === slug && r.userId !== userId) return true;
        return false;
      },
    },
    xp: {
      // mô phỏng unique index (user_id, kind, ref_id) + onConflictDoNothing
      async insertOnce(e) {
        if (events.some((x) => x.userId === e.userId && x.kind === e.kind && x.refId === e.refId)) return false;
        events.push(e);
        return true;
      },
    },
    redemptions: {
      async createCoupon(c) { coupons.push(c); return 'c' + coupons.length; },
      async recordRedemption(r) { redemptions.push(r); },
    },
  };

  const service = makeGamificationService({
    uow: (fn) => fn(repos),
    profiles: repos.profiles,
    badges: {
      async codesFor(userId) { return [...codes(userId)]; },
      async award(userId, list) {
        const set = badges.get(userId) ?? new Set<string>();
        for (const c of list) set.add(c);
        badges.set(userId, set);
      },
    },
    snapshots: {
      async snapshot(userId) {
        const mine = events.filter((e) => e.userId === userId);
        const p = profiles.get(userId);
        const count = (k: string) => mine.filter((e) => e.kind === k).length;
        return {
          ...emptySnapshot,
          xp: p?.xp ?? 0,
          streakDays: p?.streakDays ?? 0,
          longestStreak: p?.longestStreak ?? 0,
          lessonsDone: count('LESSON_DONE'),
          coursesDone: count('COURSE_DONE'),
          practiceSubmits: count('PRACTICE_SUBMIT'),
          skillsUsed: count('SKILL_USED'),
          challengeDaysDone: count('CHALLENGE_DAY'),
        };
      },
    },
    leaderboard: {
      async weekly(from, to, limit) {
        const sum = new Map<string, number>();
        for (const e of events) if (e.day >= from && e.day <= to) sum.set(e.userId, (sum.get(e.userId) ?? 0) + e.amount);
        return [...sum].map(([userId, xp]) => ({ userId, name: names[userId] ?? '?', xp })).sort((a, b) => b.xp - a.xp).slice(0, limit);
      },
    },
    courses: { async completedCourses() { return [{ title: 'Viết content bằng AI', slug: 'viet-content-bang-ai' }]; } },
    clock: { now: () => now },
    rand: () => 0.42,
  });

  return { service, profiles, events, badges, coupons, redemptions, setNow: (d: Date) => { now = d; } };
}

test('hoàn thành một bài 2 lần chỉ cộng XP 1 lần (học lại không cộng thêm)', async () => {
  const f = fakes();
  const first = await f.service.recordActivity({ userId: 'u1', kind: 'LESSON_DONE', refId: 'l1' });
  assert.equal(first.awardedXp, 10);
  assert.equal(first.duplicate, false);
  assert.equal(first.xp, 10);

  const again = await f.service.recordActivity({ userId: 'u1', kind: 'LESSON_DONE', refId: 'l1' });
  assert.equal(again.awardedXp, 0);
  assert.equal(again.duplicate, true);
  assert.equal(again.xp, 10);

  assert.equal(f.events.length, 1);
  assert.equal(f.profiles.get('u1')!.xp, 10);
});

test('bài khác thì vẫn cộng; hoàn thành khóa +100, nộp bài thực hành +20', async () => {
  const f = fakes();
  await f.service.recordActivity({ userId: 'u1', kind: 'LESSON_DONE', refId: 'l1' });
  await f.service.recordActivity({ userId: 'u1', kind: 'LESSON_DONE', refId: 'l2' });
  await f.service.recordActivity({ userId: 'u1', kind: 'PRACTICE_SUBMIT', refId: 's1' });
  const r = await f.service.recordActivity({ userId: 'u1', kind: 'COURSE_DONE', refId: 'c1' });
  assert.equal(r.xp, 10 + 10 + 20 + 100);
});

test('chuỗi ngày: cùng ngày không đổi, ngày kế tiếp +1, cách ngày về 1', async () => {
  const f = fakes();
  await f.service.recordActivity({ userId: 'u1', kind: 'LESSON_DONE', refId: 'l1' });
  assert.equal(f.profiles.get('u1')!.streakDays, 1);

  await f.service.recordActivity({ userId: 'u1', kind: 'LESSON_DONE', refId: 'l2' }); // cùng ngày
  assert.equal(f.profiles.get('u1')!.streakDays, 1);

  f.setNow(new Date('2026-11-28T03:00:00Z'));
  await f.service.recordActivity({ userId: 'u1', kind: 'LESSON_DONE', refId: 'l3' });
  assert.equal(f.profiles.get('u1')!.streakDays, 2);

  f.setNow(new Date('2026-11-30T03:00:00Z')); // bỏ 1 ngày
  await f.service.recordActivity({ userId: 'u1', kind: 'LESSON_DONE', refId: 'l4' });
  assert.equal(f.profiles.get('u1')!.streakDays, 1);
  assert.equal(f.profiles.get('u1')!.longestStreak, 2);
  assert.equal(f.profiles.get('u1')!.lastActiveDay, '2026-11-30');
});

test('đủ XP thì lên cấp', async () => {
  const f = fakes();
  for (let i = 1; i <= 4; i++) await f.service.recordActivity({ userId: 'u1', kind: 'COURSE_DONE', refId: 'c' + i });
  assert.equal(f.profiles.get('u1')!.level, 'NEWCOMER'); // 400
  await f.service.recordActivity({ userId: 'u1', kind: 'COURSE_DONE', refId: 'c5' });
  assert.equal(f.profiles.get('u1')!.xp, 500);
  assert.equal(f.profiles.get('u1')!.level, 'PROFICIENT');
});

test('huy hiệu "Prompt đầu tiên" trao đúng một lần', async () => {
  const f = fakes();
  const r1 = await f.service.recordActivity({ userId: 'u1', kind: 'SKILL_USED', refId: 'sk1' });
  assert.deepEqual(r1.newBadges, ['FIRST_PROMPT']);
  const r2 = await f.service.recordActivity({ userId: 'u1', kind: 'SKILL_USED', refId: 'sk2' });
  assert.deepEqual(r2.newBadges, []);
  assert.deepEqual([...f.badges.get('u1')!], ['FIRST_PROMPT']);
});

test('hồ sơ công khai: tắt → không trả dữ liệu; bật → có dữ liệu và không có email', async () => {
  const f = fakes();
  await f.service.recordActivity({ userId: 'u1', kind: 'LESSON_DONE', refId: 'l1' });
  await f.service.setPublicProfile('u1', { enabled: false, slug: 'Trần Văn A' });
  assert.equal(await f.service.publicProfile('tran-van-a', 'vi'), null);

  await f.service.setPublicProfile('u1', { enabled: true });
  const v = (await f.service.publicProfile('tran-van-a', 'vi'))!;
  assert.equal(v.slug, 'tran-van-a');
  assert.equal(v.name, 'Trần Văn A');
  assert.equal(v.xp, 10);
  assert.ok(!JSON.stringify(v).includes('@'));

  await f.service.setPublicProfile('u1', { enabled: false });
  assert.equal(await f.service.publicProfile('tran-van-a', 'vi'), null);
});

test('slug trùng người khác và slug sai định dạng đều bị chặn', async () => {
  const f = fakes();
  await f.service.setPublicProfile('u1', { enabled: true, slug: 'cho-nay-cua-toi' });
  await assert.rejects(() => f.service.setPublicProfile('u2', { enabled: true, slug: 'cho-nay-cua-toi' }), (e) => isDomainError(e, 'SLUG_DA_DUOC_DUNG'));
  await assert.rejects(() => f.service.setPublicProfile('u2', { enabled: true, slug: '!!' }), (e) => isDomainError(e, 'SLUG_KHONG_HOP_LE'));
  await assert.rejects(() => f.service.setPublicProfile('u2', { enabled: true }), (e) => isDomainError(e, 'THIEU_SLUG'));
});

test('bảng xếp hạng tuần: chỉ tuần hiện tại, chỉ tên hiển thị', async () => {
  const f = fakes();
  await f.service.recordActivity({ userId: 'u1', kind: 'COURSE_DONE', refId: 'c1' }); // 2026-11-27 (tuần 23–29/11)
  await f.service.recordActivity({ userId: 'u2', kind: 'LESSON_DONE', refId: 'l1' });
  f.setNow(new Date('2026-12-02T03:00:00Z')); // tuần sau
  await f.service.recordActivity({ userId: 'u2', kind: 'COURSE_DONE', refId: 'c9' });

  const thisWeek = await f.service.weeklyLeaderboard({ viewerId: 'u2' });
  assert.deepEqual(thisWeek, { from: '2026-11-30', to: '2026-12-06', rows: [{ rank: 1, name: 'Nguyễn Thị B', xp: 100, isYou: true }] });

  const prevWeek = await f.service.weeklyLeaderboard({ at: new Date('2026-11-27T03:00:00Z'), viewerId: 'u1' });
  assert.deepEqual(prevWeek.rows.map((r) => [r.rank, r.name, r.xp, r.isYou]), [[1, 'Trần Văn A', 100, true], [2, 'Nguyễn Thị B', 10, false]]);
});

test('đổi XP: bấm 2 lần chỉ ra 1 mã, lần sau báo không đủ XP', async () => {
  const f = fakes();
  for (let i = 1; i <= 10; i++) await f.service.recordActivity({ userId: 'u1', kind: 'COURSE_DONE', refId: 'c' + i });
  assert.equal(f.profiles.get('u1')!.xp, 1000);

  const r = await f.service.redeemXpForCoupon('u1');
  assert.equal(r.percentOff, 20);
  assert.equal(r.xpSpent, 1000);
  assert.match(r.code, /^XP[2-9A-HJ-NP-Z]{10}$/);

  await assert.rejects(() => f.service.redeemXpForCoupon('u1'), (e) => isDomainError(e, 'XP_KHONG_DU'));
  assert.equal(f.coupons.length, 1);
  assert.equal(f.redemptions.length, 1);
  assert.equal(f.coupons[0].assignedUserId, 'u1');
  assert.equal(f.coupons[0].maxUses, 1);
  assert.equal(f.profiles.get('u1')!.xpSpent, 1000);
});

test('chưa đủ XP thì không tạo mã nào', async () => {
  const f = fakes();
  await f.service.recordActivity({ userId: 'u1', kind: 'LESSON_DONE', refId: 'l1' });
  await assert.rejects(() => f.service.redeemXpForCoupon('u1'), (e) => isDomainError(e, 'XP_KHONG_DU'));
  assert.equal(f.coupons.length, 0);
});

test('hồ sơ của tôi hiển thị XP còn dùng được và cấp kế tiếp', async () => {
  const f = fakes();
  await f.service.recordActivity({ userId: 'u1', kind: 'COURSE_DONE', refId: 'c1' });
  const p = await f.service.myProfile('u1');
  assert.equal(p.xp, 100);
  assert.equal(p.availableXp, 100);
  assert.equal(p.level, 'NEWCOMER');
  assert.equal(p.next, 'PROFICIENT');
  assert.equal(p.remaining, 400);
  assert.equal(p.canRedeem, false);
  assert.equal(p.streakDays, 1);
});

test('người chưa có hồ sơ: đọc không tạo dòng mới', async () => {
  const f = fakes();
  const p = await f.service.myProfile('u9');
  assert.equal(p.xp, 0);
  assert.equal(p.level, 'NEWCOMER');
  assert.equal(f.profiles.size, 0);
});
