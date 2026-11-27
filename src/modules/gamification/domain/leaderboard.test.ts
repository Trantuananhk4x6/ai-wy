import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankLeaderboard } from './leaderboard';

test('xếp theo XP giảm dần, bằng điểm thì cùng hạng', () => {
  const r = rankLeaderboard([
    { name: 'An', xp: 120, isYou: false },
    { name: 'Bình', xp: 300, isYou: true },
    { name: 'Cường', xp: 120, isYou: false },
    { name: 'Dung', xp: 10, isYou: false },
  ]);
  assert.deepEqual(r.map((x) => [x.rank, x.name, x.xp]), [
    [1, 'Bình', 300],
    [2, 'An', 120],
    [2, 'Cường', 120],
    [4, 'Dung', 10],
  ]);
  assert.deepEqual(r.filter((x) => x.isYou).map((x) => x.name), ['Bình']);
});

test('không có ai học trong tuần → bảng rỗng', () => {
  assert.deepEqual(rankLeaderboard([]), []);
});

test('chỉ có tên hiển thị và XP, không có email hay id', () => {
  const r = rankLeaderboard([{ name: 'An', xp: 1, isYou: false }]);
  assert.deepEqual(Object.keys(r[0]).sort(), ['isYou', 'name', 'rank', 'xp']);
});
