import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canDefer, checkRulesAgreement, deferralsLeft, isValidDeferReason } from './enrollment';

test('chưa tích đồng ý quy chế → không được tham gia (nên cũng không được trả cọc)', () => {
  assert.deepEqual(checkRulesAgreement({ agreedRules: false, rulesVersion: 'v1', cohortRulesVersion: 'v1' }), { ok: false, code: 'CHUA_DONG_Y_QUY_CHE' });
});

test('đồng ý đúng phiên bản quy chế của đợt → hợp lệ', () => {
  assert.deepEqual(checkRulesAgreement({ agreedRules: true, rulesVersion: 'v2', cohortRulesVersion: 'v2' }), { ok: true, rulesVersion: 'v2' });
});

test('đồng ý bản quy chế cũ hoặc để trống → phải đọc lại bản mới', () => {
  assert.deepEqual(checkRulesAgreement({ agreedRules: true, rulesVersion: 'v1', cohortRulesVersion: 'v2' }), { ok: false, code: 'QUY_CHE_DA_DOI' });
  assert.deepEqual(checkRulesAgreement({ agreedRules: true, rulesVersion: '  ', cohortRulesVersion: 'v2' }), { ok: false, code: 'QUY_CHE_DA_DOI' });
});

test('hạn mức xin lùi mặc định 1 lần', () => {
  assert.equal(deferralsLeft({ deferralsUsed: 0 }, { deferralsAllowed: 1 }), 1);
  assert.ok(canDefer({ deferralsUsed: 0 }, { deferralsAllowed: 1 }));
  assert.equal(deferralsLeft({ deferralsUsed: 1 }, { deferralsAllowed: 1 }), 0);
  assert.ok(!canDefer({ deferralsUsed: 1 }, { deferralsAllowed: 1 }));
  assert.ok(!canDefer({ deferralsUsed: 3 }, { deferralsAllowed: 1 }));
  assert.ok(canDefer({ deferralsUsed: 1 }, { deferralsAllowed: 3 }));
});

test('xin lùi bắt buộc có lý do', () => {
  assert.ok(!isValidDeferReason(''));
  assert.ok(!isValidDeferReason('bận'));
  assert.ok(isValidDeferReason('Hôm nay con mình phải đi cấp cứu nên không nộp kịp'));
});
