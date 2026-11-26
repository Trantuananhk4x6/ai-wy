import { chromium } from 'playwright-core';
import { createHmac } from 'node:crypto';
const B = 'http://localhost:3000'; const RUN = Date.now();
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ locale: 'vi-VN', viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const log = (...a) => console.log('✔', ...a);
const email = `test${Date.now()}@example.com`;

await page.goto(B + '/vi'); await page.screenshot({ path: 'home-desktop.png', fullPage: true }); log('trang chủ');
await page.goto(B + '/vi/dang-ky');
await page.fill('input[name=name]', 'Người Thử'); await page.fill('input[name=email]', email); await page.fill('input[name=password]', 'matkhau123');
await page.check('input[name=agree]'); await page.click('button:has-text("Tạo tài khoản")');
await page.waitForURL(/tai-khoan/); log('đăng ký + vào tài khoản');

await page.goto(B + '/vi/ky-nang/tom-tat-giao-trinh-so-do-y');
if (await page.locator('text=Đánh dấu ★').count()) throw new Error('prompt lộ khi chưa mua');
await page.click('button:has-text("Mua ngay")'); await page.waitForURL(/gio-hang/); log('thêm giỏ');
await page.screenshot({ path: 'cart.png', fullPage: true });
await page.check('input[name=agree]'); await page.click('button:has-text("Thanh toán bằng VietQR")');
await page.waitForURL(/thanh-toan\/WYS\d{8}/); const code = page.url().match(/WYS\d{8}/)[0]; log('tạo đơn', code);
await page.screenshot({ path: 'checkout.png', fullPage: true });

const send = async (id, amount) => {
  const body = JSON.stringify({ id, gateway: 'MBBank', transactionDate: '2026-11-26 15:30:00', accountNumber: '0000000000', subAccount: null, code, content: `${code} chuyen khoan`, transferType: 'in', description: '', transferAmount: amount, accumulated: 0, referenceCode: 'FT123' });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = 'sha256=' + createHmac('sha256', 'test-webhook-secret').update(`${ts}.${body}`).digest('hex');
  const r = await fetch(B + '/api/webhooks/sepay', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sepay-timestamp': ts, 'x-sepay-signature': sig }, body });
  return [r.status, await r.json()];
};
const bad = await fetch(B + '/api/webhooks/sepay', { method: 'POST', headers: { 'x-sepay-timestamp': '1', 'x-sepay-signature': 'sha256=00' }, body: '{}' });
log('webhook chữ ký sai →', bad.status);
log('chuyển thiếu 10.000đ →', JSON.stringify(await send(RUN+1, 10000)));
await page.waitForSelector('text=Vui lòng chuyển thêm', { timeout: 10000 }); log('trang QR báo thiếu tiền');
log('chuyển nốt 9.000đ →', JSON.stringify(await send(RUN+2, 9000)));
log('gửi lại cùng giao dịch →', JSON.stringify(await send(RUN+2, 9000)));
await page.waitForSelector('text=Thanh toán thành công', { timeout: 10000 }); log('trang QR tự chuyển “thành công”');
await page.screenshot({ path: 'paid.png', fullPage: true });

await page.goto(B + '/vi/ky-nang/tom-tat-giao-trinh-so-do-y');
if (!(await page.locator('text=Đánh dấu ★').count())) throw new Error('đã mua mà vẫn khóa');
log('đã mua → thấy prompt đầy đủ');
await page.goto(B + '/vi/ky-nang/viet-email-kho');
if (await page.locator('text=Mềm mỏng').count()) throw new Error('mua A mở luôn B');
log('mua lẻ skill A KHÔNG mở skill B');

await page.goto(B + '/vi/ky-nang/viet-cv-thuc-tap');
await page.locator('textarea').first().fill('Thực tập sinh marketing');
log('form điền biến hoạt động');

// đổi ngôn ngữ trên trang chi tiết → đúng slug tiếng Anh
await page.click('button:has-text("EN")'); await page.waitForURL(/\/en\/skills\/internship-cv-writer/); log('đổi ngôn ngữ giữ đúng trang:', page.url());

const m = await browser.newContext({ locale: 'vi-VN', viewport: { width: 375, height: 812 }, isMobile: true });
const mp = await m.newPage(); await mp.goto(B + '/vi'); await mp.screenshot({ path: 'home-mobile.png', fullPage: true });
const sw = await mp.evaluate(() => document.documentElement.scrollWidth); log('mobile 375px, scrollWidth =', sw);
await mp.goto(B + '/vi/cong-cu/co-can-ai-khong'); await mp.screenshot({ path: 'tool-mobile.png', fullPage: true });

// admin
const a = await browser.newContext({ viewport: { width: 1366, height: 900 } }); const ap = await a.newPage();
await ap.goto(B + '/vi/dang-nhap'); await ap.fill('input[name=email]', 'admin@wyskil.com'); await ap.fill('input[name=password]', 'wyskil-admin-123'); await ap.click('button:has-text("Đăng nhập")');
await ap.waitForURL(/tai-khoan/); await ap.goto(B + '/admin'); await ap.screenshot({ path: 'admin.png', fullPage: true });
const txt = await ap.textContent('body'); log('admin dashboard', txt.includes('19.000') ? 'có doanh thu 19.000đ' : '??');
await ap.goto(B + '/admin/skills/new'); await ap.screenshot({ path: 'admin-skill.png' }); log('form tạo skill');

// Giao dịch không có mã → vào hàng chưa khớp → admin gán vào đơn mới của học viên
await page.goto(B + '/vi/ky-nang/viet-email-kho'); await page.click('button:has-text("Mua ngay")'); await page.waitForURL(/gio-hang/);
await page.check('input[name=agree]'); await page.click('button:has-text("Thanh toán bằng VietQR")');
await page.waitForURL(/thanh-toan\/WYS\d{8}/); const code2 = page.url().match(/WYS\d{8}/)[0];
{ const body = JSON.stringify({ id: RUN + 9, gateway: 'MBBank', transactionDate: '2026-11-26 16:00:00', accountNumber: '0000000000', code: null, content: 'chuyen tien hoc', transferType: 'in', transferAmount: 29000, accumulated: 0, referenceCode: '' });
  const ts = String(Math.floor(Date.now() / 1000)); const sig = 'sha256=' + createHmac('sha256', 'test-webhook-secret').update(`${ts}.${body}`).digest('hex');
  const r = await fetch(B + '/api/webhooks/sepay', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sepay-timestamp': ts, 'x-sepay-signature': sig }, body }); log('giao dịch thiếu mã →', JSON.stringify(await r.json())); }
await ap.goto(B + '/admin/payments'); await ap.fill('input[name=code]', code2); await ap.click('button:has-text("Gán vào đơn")'); await ap.waitForTimeout(1500);
await ap.screenshot({ path: 'admin-payments.png', fullPage: true });
await page.waitForSelector('text=Thanh toán thành công', { timeout: 10000 }); log('admin gán giao dịch → đơn', code2, 'thành công');
await page.goto(B + '/vi/ky-nang/viet-email-kho'); if (!(await page.locator('text=Mềm mỏng').count())) throw new Error('gán xong mà chưa mở quyền'); log('quyền đã mở sau khi admin gán');

// Duyệt tay một đơn
await page.goto(B + '/vi/ky-nang/mo-ta-san-pham-shopee-seo'); await page.click('button:has-text("Mua ngay")'); await page.waitForURL(/gio-hang/);
await page.check('input[name=agree]'); await page.click('button:has-text("Thanh toán bằng VietQR")'); await page.waitForURL(/thanh-toan\/WYS\d{8}/);
const code3 = page.url().match(/WYS\d{8}/)[0];
await ap.goto(B + '/admin/orders?status=PENDING'); const row = ap.locator('tr', { hasText: code3 });
await row.locator('input[name=note]').fill('Khách chuyển nhầm nội dung, FT999'); await row.locator('button:has-text("Xác nhận")').click(); await ap.waitForTimeout(1500);
await page.waitForSelector('text=Thanh toán thành công', { timeout: 10000 }); log('admin duyệt tay đơn', code3, 'thành công');
await browser.close();
console.log('ALL OK');
