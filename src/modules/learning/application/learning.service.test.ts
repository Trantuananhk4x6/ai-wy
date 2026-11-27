import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLearningService } from './learning.service';
import type { CoursePort, GamificationPort, ProgressRepository } from './ports';

/** Fake trong bộ nhớ – không cần database (xem docs/ARCHITECTURE.md mục 4). */
function fakes(opts: { total?: number; gamificationThrows?: boolean } = {}) {
  const total = opts.total ?? 3;
  const completed = new Set<string>();
  const activities: { kind: string; refId: string }[] = [];
  const logs: string[] = [];

  const progress: ProgressRepository = {
    async completedLessonIds() { return new Set(completed); },
    async markCompleted(_userId, lessonId) { completed.add(lessonId); },
    async lessonGate(lessonId) {
      return lessonId.startsWith('l') ? { courseId: 'c1', isFreePreview: true, isProLibrary: false } : null;
    },
    async courseProgressForUser() { return []; },
    async courseCompletion() { return { total, done: completed.size }; },
  };

  const gamification: GamificationPort = {
    async recordActivity(i) {
      if (opts.gamificationThrows) throw new Error('deepseek down');
      // Idempotent thật sự nằm ở module gamification; ở đây chỉ ghi lại lời gọi.
      activities.push({ kind: i.kind, refId: i.refId });
      return null;
    },
  };

  const service = makeLearningService({
    courses: {} as CoursePort,
    progress,
    access: { async canAccess() { return 'DIRECT' as const; } },
    gamification,
    log: (m) => logs.push(m),
  });

  return { service, activities, completed, logs };
}

test('học xong một bài thì cộng XP cho đúng bài đó', async () => {
  const f = fakes();
  assert.equal(await f.service.markDone('u1', 'l1'), true);
  assert.deepEqual(f.activities, [{ kind: 'LESSON_DONE', refId: 'l1' }]);
});

test('học xong bài cuối thì cộng thêm XP hoàn thành cả khóa', async () => {
  const f = fakes({ total: 3 });
  await f.service.markDone('u1', 'l1');
  await f.service.markDone('u1', 'l2');
  assert.equal(f.activities.filter((a) => a.kind === 'COURSE_DONE').length, 0, 'chưa xong khóa thì chưa cộng');

  await f.service.markDone('u1', 'l3');
  assert.deepEqual(f.activities.at(-1), { kind: 'COURSE_DONE', refId: 'c1' });
  assert.equal(f.activities.filter((a) => a.kind === 'COURSE_DONE').length, 1);
});

test('bài không tồn tại thì không cộng XP', async () => {
  const f = fakes();
  assert.equal(await f.service.markDone('u1', 'khong-co'), false);
  assert.equal(f.activities.length, 0);
});

test('trò chơi hóa lỗi thì bài vẫn được đánh dấu xong, chỉ ghi log', async () => {
  const f = fakes({ gamificationThrows: true });
  assert.equal(await f.service.markDone('u1', 'l1'), true, 'markDone không được hỏng vì việc phụ');
  assert.ok(f.completed.has('l1'));
  assert.equal(f.logs.length, 1);
});

test('không nối trò chơi hóa thì markDone vẫn chạy như trước', async () => {
  const service = makeLearningService({
    courses: {} as CoursePort,
    progress: {
      async completedLessonIds() { return new Set(); },
      async markCompleted() {},
      async lessonGate() { return { courseId: 'c1', isFreePreview: true, isProLibrary: false }; },
      async courseProgressForUser() { return []; },
      async courseCompletion() { return { total: 1, done: 1 }; },
    },
    access: { async canAccess() { return 'DIRECT' as const; } },
  });
  assert.equal(await service.markDone('u1', 'l1'), true);
});
