import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderPlacedEmail, orderPaidEmail } from './emails';

const d = { code: 'WYS00000001', name: '<script>x</script>', locale: 'vi', totalVnd: 49000, items: [{ name: 'Skill A', price: 49000 }], checkoutUrl: 'https://wyskil.com/vi/thanh-toan/WYS00000001', libraryUrl: 'https://wyskil.com/vi/tai-khoan', expiresAt: new Date() };

test('email đặt đơn có mã đơn, tổng tiền, link QR', () => {
  const m = orderPlacedEmail(d);
  assert.match(m.subject, /WYS00000001/);
  assert.match(m.html, /49\.000/);
  assert.match(m.html, /thanh-toan\/WYS00000001/);
});
test('tên người dùng được escape (chống chèn mã)', () => assert.ok(!orderPaidEmail(d).html.includes('<script>')));
test('song ngữ theo ngôn ngữ đơn', () => assert.match(orderPaidEmail({ ...d, locale: 'en' }).subject, /Payment received/));
test('email đã thanh toán hiển thị danh sách link Google Drive (html & text)', () => {
  const driveLinks = [
    { title: 'Bộ <b>Skill</b> AI', fileName: 'kit.zip', url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view', status: 'GRANTED' },
  ];
  const viMail = orderPaidEmail({ ...d, driveLinks });
  assert.match(viMail.html, /Tài liệu Google Drive của bạn/);
  assert.match(viMail.html, /kit\.zip/);
  assert.match(viMail.html, /https:\/\/drive\.google\.com\/file\/d\/1AbCdEfGhIjKlMnOpQrSt\/view/);
  assert.ok(!viMail.html.includes('<b>Skill</b>'));
  assert.match(viMail.text, /https:\/\/drive\.google\.com\/file\/d\/1AbCdEfGhIjKlMnOpQrSt\/view/);

  const enMail = orderPaidEmail({ ...d, locale: 'en', driveLinks });
  assert.match(enMail.html, /Your Google Drive materials/);
  assert.match(enMail.text, /Your Google Drive materials/);
});
