import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judge } from './need-ai';

test('việc lặp lại, rủi ro thấp, kiểm tra được → nên dùng', () => {
  assert.equal(judge({ freq: 'often', risk: 'low', sensitive: 'no', rules: 'yes', verify: 'yes', time: 'medium' }).verdict, 'use');
});
test('rủi ro cao và không kiểm tra được → không nên', () => {
  assert.equal(judge({ freq: 'often', risk: 'high', sensitive: 'no', rules: 'yes', verify: 'no', time: 'long' }).verdict, 'no');
});
test('dữ liệu nhạy cảm + rủi ro vừa → không nên', () => {
  assert.equal(judge({ freq: 'weekly', risk: 'mid', sensitive: 'yes', rules: 'yes', verify: 'yes', time: 'long' }).verdict, 'no');
});
test('việc hiếm, làm nhanh → không đáng', () => {
  assert.notEqual(judge({ freq: 'rare', risk: 'low', sensitive: 'no', rules: 'no', verify: 'some', time: 'short' }).verdict, 'use');
});
