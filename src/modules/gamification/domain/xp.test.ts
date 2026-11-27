import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_THRESHOLDS, XP_FOR, availableXp, levelForXp, nextLevel } from './xp';

test('mức XP theo SRS FR-GAM-02', () => {
  assert.equal(XP_FOR.LESSON_DONE, 10);
  assert.equal(XP_FOR.COURSE_DONE, 100);
  assert.equal(XP_FOR.PRACTICE_SUBMIT, 20);
});

test('cấp độ đúng tại mọi biên', () => {
  assert.equal(levelForXp(-50), 'NEWCOMER');
  assert.equal(levelForXp(0), 'NEWCOMER');
  assert.equal(levelForXp(499), 'NEWCOMER');
  assert.equal(levelForXp(500), 'PROFICIENT');
  assert.equal(levelForXp(501), 'PROFICIENT');
  assert.equal(levelForXp(2999), 'PROFICIENT');
  assert.equal(levelForXp(3000), 'EXPERT');
  assert.equal(levelForXp(1_000_000), 'EXPERT');
});

test('ngưỡng xếp giảm dần và phủ hết cấp', () => {
  assert.deepEqual(LEVEL_THRESHOLDS.map((t) => t.level), ['EXPERT', 'PROFICIENT', 'NEWCOMER']);
  assert.equal(LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1].minXp, 0);
});

test('còn bao nhiêu XP nữa thì lên cấp', () => {
  assert.deepEqual(nextLevel(0), { next: 'PROFICIENT', remaining: 500 });
  assert.deepEqual(nextLevel(499), { next: 'PROFICIENT', remaining: 1 });
  assert.deepEqual(nextLevel(500), { next: 'EXPERT', remaining: 2500 });
  assert.deepEqual(nextLevel(3000), { next: null, remaining: 0 });
});

test('XP còn dùng được không bao giờ âm', () => {
  assert.equal(availableXp({ xp: 1200, xpSpent: 1000 }), 200);
  assert.equal(availableXp({ xp: 1000, xpSpent: 1000 }), 0);
  assert.equal(availableXp({ xp: 500, xpSpent: 1000 }), 0);
});
