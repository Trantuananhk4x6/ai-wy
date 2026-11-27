import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareTxnId, isIncoming, nextCursor, parseSepayApiTransactions, sortByIdAsc, toSepayPayload, type SepayApiTransaction } from './reconciliation';

const txn = (over: Partial<SepayApiTransaction> = {}): SepayApiTransaction => ({
  id: '10', transactionDate: '2026-11-26 10:00:00', accountNumber: '0000000000', subAccount: null,
  code: 'WYS00000001', content: 'WYS00000001', amountIn: 49000, amountOut: 0, referenceCode: 'FT1', gateway: 'MBBank', ...over,
});

test('con trỏ = id lớn nhất, so sánh theo số không theo chuỗi', () => {
  assert.equal(compareTxnId('9', '10') < 0, true);
  assert.equal(nextCursor(null, [txn({ id: '9' }), txn({ id: '10' })]), '10');
  assert.equal(nextCursor('99', [txn({ id: '9' })]), '99'); // không bao giờ tụt con trỏ
  assert.equal(nextCursor(null, []), null);
  assert.deepEqual(sortByIdAsc([txn({ id: '10' }), txn({ id: '9' })]).map((t) => t.id), ['9', '10']);
});

test('tiền ra không được đối soát', () => {
  assert.equal(isIncoming(txn()), true);
  assert.equal(isIncoming(txn({ amountIn: 0, amountOut: 49000 })), false);
});

test('giao dịch API → payload giống webhook (cùng id ⇒ cùng provider_txn_id)', () => {
  const p = toSepayPayload(txn())!;
  assert.equal(p.id, 10);
  assert.equal(p.transferType, 'in');
  assert.equal(p.transferAmount, 49000);
  assert.equal(p.code, 'WYS00000001');
  assert.equal(p.accountNumber, '0000000000');
  assert.equal(toSepayPayload(txn({ id: 'abc' })), null);
  assert.equal(toSepayPayload(txn({ code: '   ' }))!.code, null);
});

test('đọc JSON thô của API: bỏ phần tử thiếu id, số tiền dạng chuỗi vẫn ra số nguyên', () => {
  const rows = parseSepayApiTransactions({
    status: 200,
    transactions: [
      { id: '4357', transaction_date: '2026-11-26 10:00:00', account_number: '0000000000', amount_in: '49000', amount_out: '0', transaction_content: 'WYS00000001', reference_number: 'FT1', code: 'WYS00000001', sub_account: null, bank_brand_name: 'MBBank' },
      { transaction_date: '2026-11-26 11:00:00' },
      { id: 4358, amount_in: 0, amount_out: '12000' },
    ],
  });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.id), ['4357', '4358']);
  assert.equal(rows[0].amountIn, 49000);
  assert.equal(rows[1].amountOut, 12000);
  assert.equal(rows[1].content, '');
  assert.deepEqual(parseSepayApiTransactions(null), []);
  assert.deepEqual(parseSepayApiTransactions({ transactions: 'x' }), []);
});
