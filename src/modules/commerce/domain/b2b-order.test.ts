import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SEATS_PER_ORDER, normalizeInvoiceInfo, normalizeSeatCount } from './b2b-order';

test('số ghế: nhận số nguyên từ 1 tới trần, nhận cả chuỗi từ form', () => {
  assert.equal(normalizeSeatCount(1), 1);
  assert.equal(normalizeSeatCount(25), 25);
  assert.equal(normalizeSeatCount(' 30 '), 30);
  assert.equal(normalizeSeatCount(MAX_SEATS_PER_ORDER), MAX_SEATS_PER_ORDER);
});

test('số ghế không hợp lệ → null', () => {
  for (const bad of [0, -5, 1.5, MAX_SEATS_PER_ORDER + 1, 'ba muoi', '', null, undefined, NaN, {}, []]) {
    assert.equal(normalizeSeatCount(bad), null, `phải loại: ${JSON.stringify(bad)}`);
  }
});

test('hóa đơn: giữ đúng 4 trường, cắt khoảng trắng', () => {
  assert.deepEqual(
    normalizeInvoiceInfo({ companyName: '  Công ty ABC  ', taxCode: '0312345678', address: '12 Lê Lợi', email: 'ke-toan@abc.vn' }),
    { companyName: 'Công ty ABC', taxCode: '0312345678', address: '12 Lê Lợi', email: 'ke-toan@abc.vn' },
  );
});

test('hóa đơn: bỏ khóa lạ và giá trị rỗng, không trả object trống', () => {
  assert.deepEqual(normalizeInvoiceInfo({ companyName: 'ABC', role: 'ADMIN', isPaid: true }), { companyName: 'ABC' });
  assert.equal(normalizeInvoiceInfo({ companyName: '   ', taxCode: '' }), null);
  assert.equal(normalizeInvoiceInfo({}), null);
  assert.equal(normalizeInvoiceInfo(null), null);
  assert.equal(normalizeInvoiceInfo('công ty abc'), null);
  assert.equal(normalizeInvoiceInfo([{ companyName: 'ABC' }]), null);
});
