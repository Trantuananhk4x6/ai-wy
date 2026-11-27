import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BADGES, BADGE_CODES, earnedBadgeCodes, emptySnapshot, findBadge, newlyEarnedBadges } from './badges';

test('ba huy hiệu bắt buộc của SRS FR-GAM-03 đều có', () => {
  for (const code of ['FIRST_PROMPT', 'STREAK_7', 'AI_AWARE']) assert.ok(findBadge(code), code);
});

test('mã huy hiệu không trùng và đều có khóa i18n', () => {
  assert.equal(new Set(BADGE_CODES).size, BADGES.length);
  for (const b of BADGES) {
    assert.equal(b.titleKey, `gamification.badge_${b.code}`);
    assert.equal(b.descKey, `gamification.badgeDesc_${b.code}`);
  }
});

test('người mới chưa có huy hiệu nào', () => {
  assert.deepEqual(earnedBadgeCodes(emptySnapshot), []);
});

test('"Prompt đầu tiên" đạt ngay khi dùng 1 skill', () => {
  assert.deepEqual(earnedBadgeCodes({ ...emptySnapshot, skillsUsed: 1 }), ['FIRST_PROMPT']);
});

test('"7 ngày liên tục" tính theo chuỗi dài nhất, đúng tại biên', () => {
  assert.ok(!findBadge('STREAK_7')!.earned({ ...emptySnapshot, longestStreak: 6 }));
  assert.ok(findBadge('STREAK_7')!.earned({ ...emptySnapshot, longestStreak: 7 }));
  assert.ok(findBadge('STREAK_7')!.earned({ ...emptySnapshot, longestStreak: 30 }));
});

test('"Biết khi nào không dùng AI" cần đủ 10 phần cảnh báo', () => {
  const b = findBadge('AI_AWARE')!;
  assert.ok(!b.earned({ ...emptySnapshot, warningSectionsDone: 9 }));
  assert.ok(b.earned({ ...emptySnapshot, warningSectionsDone: 10 }));
});

test('chỉ trả huy hiệu mới, không trao lại cái đã có', () => {
  const snap = { ...emptySnapshot, skillsUsed: 3, longestStreak: 8, xp: 1200 };
  assert.deepEqual(earnedBadgeCodes(snap).sort(), ['FIRST_PROMPT', 'STREAK_7', 'XP_1000']);
  assert.deepEqual(newlyEarnedBadges(snap, ['FIRST_PROMPT', 'XP_1000']), ['STREAK_7']);
  assert.deepEqual(newlyEarnedBadges(snap, ['FIRST_PROMPT', 'STREAK_7', 'XP_1000']), []);
});
