import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAtRiskOfLosingStreak, streakReminderEmail, streakReminderKey } from './streak-reminder';

const TODAY = '2026-11-27';

test('hoạt động gần nhất là hôm qua → sắp mất chuỗi, cần nhắc', () => {
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 6, lastActiveDay: '2026-11-26' }, TODAY), true);
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 1, lastActiveDay: '2026-11-26' }, TODAY), true);
});

test('đã học hôm nay → không nhắc (nhắc nữa là spam)', () => {
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 6, lastActiveDay: TODAY }, TODAY), false);
});

test('chuỗi đã mất rồi → không nhắc', () => {
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 6, lastActiveDay: '2026-11-25' }, TODAY), false);
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 9, lastActiveDay: '2026-10-01' }, TODAY), false);
});

test('chưa có chuỗi nào để mất → không nhắc', () => {
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 0, lastActiveDay: '2026-11-26' }, TODAY), false);
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 5, lastActiveDay: null }, TODAY), false);
});

test('đúng mốc qua tháng và qua năm', () => {
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 3, lastActiveDay: '2026-10-31' }, '2026-11-01'), true);
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 3, lastActiveDay: '2025-12-31' }, '2026-01-01'), true);
  // 2028 là năm nhuận: 29/02 là hôm qua của 01/03
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 3, lastActiveDay: '2028-02-29' }, '2028-03-01'), true);
  assert.equal(isAtRiskOfLosingStreak({ streakDays: 3, lastActiveDay: '2028-02-28' }, '2028-03-01'), false);
});

test('khóa chống gửi trùng: mỗi người tối đa một lời nhắc mỗi ngày', () => {
  assert.equal(streakReminderKey('u1', TODAY), 'streak-reminder:u1:2026-11-27');
  assert.notEqual(streakReminderKey('u1', TODAY), streakReminderKey('u1', '2026-11-28'));
  assert.notEqual(streakReminderKey('u1', TODAY), streakReminderKey('u2', TODAY));
});

test('email song ngữ, có số ngày chuỗi và đường dẫn học', () => {
  const vi = streakReminderEmail({ name: 'An', locale: 'vi', streakDays: 6, learnUrl: 'https://wyskil.com/vi/tai-khoan' });
  assert.ok(vi.subject.includes('6'));
  assert.ok(vi.html.includes('https://wyskil.com/vi/tai-khoan'));
  assert.ok(vi.text.includes(vi.subject));

  const en = streakReminderEmail({ name: 'An', locale: 'en', streakDays: 6, learnUrl: 'https://wyskil.com/en/account' });
  assert.ok(en.subject.includes('streak'));
  assert.notEqual(en.subject, vi.subject, 'phải khác bản tiếng Việt');
});
