import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visiblePrompt } from './prompt-visibility';

const body = Array.from({ length: 10 }, (_, i) => `Dòng ${i + 1} – bí mật`).join('\n');

test('có quyền → toàn bộ', () => assert.equal(visiblePrompt(body, 'PAID', true).body, body));
test('PREVIEW chưa mua → chỉ ~30% đầu', () => {
  const v = visiblePrompt(body, 'PREVIEW', false);
  assert.equal(v.mode, 'preview');
  assert.equal(v.body.split('\n').length, 3);
  assert.ok(!v.body.includes('Dòng 10'));
});
test('PAID chưa mua → chỉ một mẩu dòng đầu', () => {
  const v = visiblePrompt(body, 'PAID', false);
  assert.equal(v.mode, 'locked');
  assert.ok(!v.body.includes('Dòng 2'));
});
