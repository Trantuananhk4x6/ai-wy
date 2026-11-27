import { test } from 'node:test';
import assert from 'node:assert/strict';
import { can } from './permissions';

test('ma trận phân quyền đúng SRS 8.4', () => {
  assert.equal(can('EDITOR', 'content.edit'), true);
  assert.equal(can('EDITOR', 'content.publish'), false);
  assert.equal(can('EDITOR', 'pricing.edit'), false);
  assert.equal(can('SUPPORT', 'orders.confirm'), true);
  assert.equal(can('SUPPORT', 'orders.refund'), false);
  assert.equal(can('SUPPORT', 'revenue.view'), false);
  assert.equal(can('SUPPORT', 'audit.view'), false);
  assert.equal(can('ADMIN', 'orders.refund'), true);
  assert.equal(can('ADMIN', 'audit.view'), true);
  assert.equal(can('MEMBER', 'orders.view'), false);
});
