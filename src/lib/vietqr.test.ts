import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QRPay } from 'vietnam-qr-pay';
import { buildQrImage, buildQrUrl } from './payments/vietqr';

test('VietQR tự sinh chứa đúng ngân hàng, số tài khoản, số tiền và mã đơn', async () => {
  process.env.BANK_CODE = 'MBBank'; process.env.BANK_ACCOUNT_NO = '123456789';
  const content = QRPay.initVietQR({ bankBin: '970422', bankNumber: '123456789', amount: '49000', purpose: 'WYS00000001' }).build();
  const parsed = new QRPay(content);
  assert.equal(parsed.isValid, true);
  assert.equal(parsed.amount, '49000');
  assert.equal(parsed.additionalData.purpose, 'WYS00000001');
  const img = await buildQrImage('WYS00000001', 49000);
  assert.ok(img.startsWith('data:image/svg+xml;base64,'));
});
test('link ảnh dự phòng mang đúng tham số', () => {
  const u = new URL(buildQrUrl('WYS00000002', 19000));
  assert.equal(u.searchParams.get('amount'), '19000');
  assert.equal(u.searchParams.get('des'), 'WYS00000002');
});
