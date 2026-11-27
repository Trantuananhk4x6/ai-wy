import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGamificationService } from './gamification.service';
import type {
  BadgeRepository, CompletedCourseReader, GamificationRepos, GamificationUow,
  LeaderboardReader, ProfileRepository, SnapshotReader,
} from './ports';

const NOW = new Date('2026-11-27T13:00:00Z'); // 20:00 giờ Việt Nam
const TODAY = '2026-11-27';
const YESTERDAY = '2026-11-26';

type AtRisk = { userId: string; email: string; name: string; locale: string; streakDays: number };

/** Chỉ dựng những phụ thuộc tác vụ nhắc dùng tới; phần còn lại là stub rỗng. */
function fakes(rows: AtRisk[], opts: { alreadySent?: string[]; mailFails?: boolean } = {}) {
  const sentTo: string[] = [];
  const marked = new Set(opts.alreadySent ?? []);
  const askedFor: string[] = [];

  const service = makeGamificationService({
    uow: ((fn: (r: GamificationRepos) => unknown) => fn({} as GamificationRepos)) as GamificationUow,
    profiles: {} as ProfileRepository,
    badges: {} as BadgeRepository,
    snapshots: {} as SnapshotReader,
    leaderboard: {} as LeaderboardReader,
    courses: {} as CompletedCourseReader,
    clock: { now: () => NOW },
    streaks: {
      async atRisk(lastActiveDay) { askedFor.push(lastActiveDay); return rows; },
    },
    mailer: {
      async send(m) {
        if (opts.mailFails) throw new Error('resend down');
        sentTo.push(m.to);
        return true;
      },
    },
    log: {
      async tryMark(key) { return marked.has(key) ? false : (marked.add(key), true); },
    },
    urls: { learn: (locale) => `/${locale}/thanh-tich` },
  });

  return { service, sentTo, marked, askedFor };
}

const at = (over: Partial<AtRisk> & { userId: string }): AtRisk => ({
  email: `${over.userId}@wyskil.com`, name: 'An', locale: 'vi', streakDays: 6, ...over,
});

test('chỉ hỏi người có hoạt động gần nhất là HÔM QUA', async () => {
  const f = fakes([]);
  await f.service.remindStreaks();
  assert.deepEqual(f.askedFor, [YESTERDAY], 'hỏi đúng mốc hôm qua theo giờ Việt Nam');
});

test('gửi nhắc cho người đang có chuỗi mà hôm nay chưa học', async () => {
  const f = fakes([at({ userId: 'u1' }), at({ userId: 'u2', streakDays: 20 })]);
  const r = await f.service.remindStreaks();
  assert.equal(r.candidates, 2);
  assert.equal(r.sent, 2);
  assert.deepEqual(f.sentTo.sort(), ['u1@wyskil.com', 'u2@wyskil.com']);
});

// Cron chạy hai lần (thử lại, deploy lại) không được nhắc trùng
test('mỗi người tối đa một lời nhắc mỗi ngày', async () => {
  const f = fakes([at({ userId: 'u1' })]);
  assert.equal((await f.service.remindStreaks()).sent, 1);

  const again = await f.service.remindStreaks();
  assert.equal(again.sent, 0);
  assert.equal(again.skipped, 1);
  assert.equal(f.sentTo.length, 1, 'không gửi lần hai');
});

test('đã nhắc hôm nay rồi thì bỏ qua', async () => {
  const f = fakes([at({ userId: 'u1' })], { alreadySent: [`streak-reminder:u1:${TODAY}`] });
  const r = await f.service.remindStreaks();
  assert.equal(r.sent, 0);
  assert.equal(r.skipped, 1);
});

test('chuỗi đã mất rồi thì không nhắc, dù reader có trả về', async () => {
  // streakDays = 0: quy tắc thuần loại ra, reader lỗi vẫn an toàn
  const f = fakes([at({ userId: 'u1', streakDays: 0 })]);
  const r = await f.service.remindStreaks();
  assert.equal(r.sent, 0);
  assert.equal(r.skipped, 1);
  assert.equal(f.sentTo.length, 0);
});

test('gửi mail lỗi chỉ bỏ qua người đó, không chặn người còn lại', async () => {
  const f = fakes([at({ userId: 'u1' }), at({ userId: 'u2' })], { mailFails: true });
  const r = await f.service.remindStreaks();
  assert.equal(r.sent, 0);
  assert.equal(r.skipped, 2, 'cả hai được thử, không văng lỗi ra ngoài tác vụ');
});

test('chưa nối mailer / reader thì tác vụ báo 0 chứ không vỡ', async () => {
  const service = makeGamificationService({
    uow: ((fn: (r: GamificationRepos) => unknown) => fn({} as GamificationRepos)) as GamificationUow,
    profiles: {} as ProfileRepository,
    badges: {} as BadgeRepository,
    snapshots: {} as SnapshotReader,
    leaderboard: {} as LeaderboardReader,
    courses: {} as CompletedCourseReader,
    clock: { now: () => NOW },
  });
  assert.deepEqual(await service.remindStreaks(), { candidates: 0, sent: 0, skipped: 0 });
});
