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
