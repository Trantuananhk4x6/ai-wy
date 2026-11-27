import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFERRAL_GRACE_MS, autoGrade, countsAsValid, isDeferralPlaceholder, isValidContent } from './submission';

// Hạn ngày 2026-11-27 là 23:59:59.999 giờ Việt Nam = 16:59:59.999Z
const dueAt = new Date('2026-11-27T16:59:59.999Z');
const text = 'Mình đã dùng skill này để viết mô tả sản phẩm, kết quả như sau.';

test('đúng định dạng TEXT: phải có nội dung đủ dài', () => {
  assert.ok(isValidContent('TEXT', text));
  assert.ok(!isValidContent('TEXT', 'xong'));
  assert.ok(!isValidContent('TEXT', '   '));
});

test('đúng định dạng LINK: phải là http(s) URL', () => {
  assert.ok(isValidContent('LINK', 'https://docs.google.com/document/d/abc'));
  assert.ok(isValidContent('LINK', 'http://wyskil.com/a'));
  assert.ok(!isValidContent('LINK', 'wyskil.com/a'));
  assert.ok(!isValidContent('LINK', 'ftp://wyskil.com/a'));
  assert.ok(!isValidContent('LINK', 'chỉ là chữ thôi không phải link'));
});

test('đúng định dạng IMAGE: URL ảnh', () => {
  assert.ok(isValidContent('IMAGE', 'https://cdn.wyskil.com/a/b.png'));
  assert.ok(isValidContent('IMAGE', 'https://cdn.wyskil.com/a/b.JPG?v=2'));
  assert.ok(!isValidContent('IMAGE', 'https://cdn.wyskil.com/a/b.pdf'));
  assert.ok(!isValidContent('IMAGE', 'https://cdn.wyskil.com/a/b'));
});

test('nộp trước hạn → ACCEPTED', () => {
  const r = autoGrade({ kind: 'TEXT', content: text, submittedAt: new Date('2026-11-27T10:00:00Z'), dueAt });
  assert.deepEqual(r, { ok: true, status: 'ACCEPTED', lateByMs: 0 });
});

test('nộp đúng mốc 23:59:59.999 vẫn ACCEPTED', () => {
  const r = autoGrade({ kind: 'TEXT', content: text, submittedAt: dueAt, dueAt });
  assert.deepEqual(r, { ok: true, status: 'ACCEPTED', lateByMs: 0 });
});

test('nộp sau hạn 1 milli giây → LATE', () => {
  const r = autoGrade({ kind: 'TEXT', content: text, submittedAt: new Date(dueAt.getTime() + 1), dueAt });
  assert.equal(r.ok && r.status, 'LATE');
  assert.equal(r.ok && r.lateByMs, 1);
});

test('ngày đã xin lùi được thêm 1 ngày hạn', () => {
  const at = new Date(dueAt.getTime() + 3_600_000); // 1 giờ sau hạn
  const noDefer = autoGrade({ kind: 'TEXT', content: text, submittedAt: at, dueAt });
  assert.equal(noDefer.ok && noDefer.status, 'LATE');
  const r = autoGrade({ kind: 'TEXT', content: text, submittedAt: at, dueAt, deferred: true });
  assert.equal(r.ok && r.status, 'ACCEPTED');
  const tooLate = autoGrade({ kind: 'TEXT', content: text, submittedAt: new Date(dueAt.getTime() + DEFERRAL_GRACE_MS + 1), dueAt, deferred: true });
  assert.equal(tooLate.ok && tooLate.status, 'LATE');
});

test('không nộp gì hoặc sai định dạng → từ chối, không có trạng thái', () => {
  assert.deepEqual(autoGrade({ kind: 'TEXT', content: '  ', submittedAt: dueAt, dueAt }), { ok: false, code: 'THIEU_NOI_DUNG' });
  assert.deepEqual(autoGrade({ kind: 'LINK', content: 'không phải link', submittedAt: dueAt, dueAt }), { ok: false, code: 'SAI_DINH_DANG' });
  assert.deepEqual(autoGrade({ kind: 'TEXT', content: 'ngắn', submittedAt: dueAt, dueAt }), { ok: false, code: 'SAI_DINH_DANG' });
});

test('chỉ ACCEPTED tính vào điều kiện hoàn cọc', () => {
  assert.ok(countsAsValid('ACCEPTED'));
  assert.ok(!countsAsValid('LATE'));
  assert.ok(!countsAsValid('PENDING'));
  assert.ok(!countsAsValid('REJECTED'));
});

test('nhận ra dòng đánh dấu xin lùi (chưa có nội dung thật)', () => {
  assert.ok(isDeferralPlaceholder({ deferred: true, content: '' }));
  assert.ok(!isDeferralPlaceholder({ deferred: true, content: text }));
  assert.ok(!isDeferralPlaceholder({ deferred: false, content: '' }));
});
