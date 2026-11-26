import { chromium } from 'playwright-core';
import { createHmac } from 'node:crypto';
const B = 'http://localhost:3000'; const RUN = Date.now();
const log = (...a) => console.log('✔', ...a);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const hook = async (id, code, amount) => {
  const body = JSON.stringify({ id, gateway: 'MBBank', transactionDate: '2026-11-26 18:00:00', accountNumber: '0000000000', subAccount: null, code, content: code, transferType: 'in', transferAmount: amount, accumulated: 0, referenceCode: 'FT1' });
  const ts = String(Math.floor(Date.now() / 1000)); const sig = 'sha256=' + createHmac('sha256', 'test-webhook-secret').update(`${ts}.${body}`).digest('hex');
  return (await fetch(B + '/api/webhooks/sepay', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sepay-timestamp': ts, 'x-sepay-signature': sig }, body })).json();
};

// ---- ADMIN: tạo khóa học + bài, combo, mã giảm giá ----
const a = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
await a.goto(B + '/vi/dang-nhap'); await a.fill('input[name=email]', 'admin@wyskil.com'); await a.fill('input[name=password]', 'wyskil-admin-123'); await a.click('button:has-text("Đăng nhập")'); await a.waitForURL(/tai-khoan/);

await a.goto(B + '/admin/courses/new');
const SUF = String(RUN).slice(-5);
await a.fill('input[name="vi.title"]', 'Prompt cho dân kế toán ' + SUF); await a.fill('input[name="vi.subtitle"]', 'Dùng AI đối chiếu, tóm tắt báo cáo – đúng việc');
await a.fill('textarea[name="vi.description"]', 'Khóa ngắn cho kế toán.'); await a.fill('textarea[name="vi.outcomes"]', 'Tóm tắt báo cáo\nKiểm tra số liệu');
await a.fill('input[name="en.title"]', 'Prompts for accountants ' + SUF); await a.fill('input[name="en.subtitle"]', 'Use AI for reconciliation and reports');
await a.selectOption('select[name=status]', 'PUBLISHED'); await a.fill('input[name=priceVnd]', '399000');
await a.check('input[name=skillIds] >> nth=0');
await a.click('button:has-text("Lưu khóa học")'); await a.waitForURL(/admin\/courses\/[^n].*saved=1/); log('admin tạo khóa học');
await a.locator('details:has(summary:has-text("Thêm bài học"))').evaluate((el) => { el.open = true; });
await a.fill('details[open] input[name="vi.title"]', 'Bài 1: AI đọc báo cáo tài chính'); await a.fill('details[open] textarea[name="vi.content"]', 'Nội dung bài 1');
await a.fill('details[open] input[name="en.title"]', 'Lesson 1: AI reads financial reports');
await a.click('details[open] button:has-text("Thêm bài")'); await a.waitForURL(/saved=1/); log('admin thêm bài học');
await a.screenshot({ path: 'admin-course.png', fullPage: true });
let html = await (await fetch(B + '/vi/khoa-hoc/prompt-cho-dan-ke-toan-' + SUF)).text();
if (!html.includes('AI đọc báo cáo tài chính')) throw new Error('khóa/bài mới chưa hiện'); log('khóa + bài mới hiện trên web (vi)');
html = await (await fetch(B + '/en/courses/prompts-for-accountants-' + SUF)).text();
if (!html.includes('Prompts for accountants ' + SUF)) throw new Error('bản EN chưa có'); log('bản tiếng Anh có đường dẫn riêng');

await a.goto(B + '/admin/products/new?type=COMBO');
await a.fill('input[name="vi.name"]', 'Combo Kế toán ' + SUF); await a.fill('input[name=priceVnd]', '449000');
await a.check('input[name=items] >> nth=0'); await a.click('button:has-text("Lưu")');
await a.waitForURL(/error=COMBO_NEEDS_2_ITEMS/); log('combo 1 thành phần bị chặn:', await a.textContent('[role=alert]'));
await a.check('input[name=items] >> nth=0'); await a.check('input[name=items] >> nth=3');
await a.fill('input[name="vi.name"]', 'Combo Kế toán thông minh'); await a.fill('input[name=priceVnd]', '449000'); await a.click('button:has-text("Lưu")');
await a.waitForURL(/admin\/products\/[^n].*saved=1/); log('admin tạo combo 2 thành phần');

await a.goto(B + '/admin/coupons');
await a.fill('input[name=code]', 'flash' + SUF); await a.selectOption('select[name=kind]', 'amount'); await a.fill('input[name=value]', '50000'); await a.fill('input[name=maxUses]', '1');
await a.click('button:has-text("Tạo mã")'); await a.waitForURL(/saved=1/);
if (!(await a.textContent('body')).includes('FLASH' + SUF)) throw new Error('mã chưa chuẩn hóa IN HOA'); log('admin tạo mã FLASH50K (tự IN HOA, 1 lượt)');
await a.screenshot({ path: 'admin-coupons.png', fullPage: true });

// ---- HỌC VIÊN: áp mã giảm giá rồi thanh toán ----
const reg = async (ctx) => { const p = await ctx.newPage(); await p.goto(B + '/vi/dang-ky'); await p.fill('input[name=name]', 'Người Thử'); await p.fill('input[name=email]', `u${Date.now()}${Math.random().toString(36).slice(2,6)}@example.com`); await p.fill('input[name=password]', 'matkhau123'); await p.check('input[name=agree]'); await p.click('button:has-text("Tạo tài khoản")'); await p.waitForURL(/tai-khoan/); return p; };
const u = await reg(await b.newContext({ locale: 'vi-VN', viewport: { width: 1280, height: 900 } }));
await u.goto(B + '/vi/khoa-hoc/nhap-mon-ai-cho-sinh-vien'); await u.click('button:has-text("Mua ngay")'); await u.waitForURL(/gio-hang/);
await u.fill('input[name=code]', 'khongco'); await u.click('button:has-text("Áp dụng")'); await u.waitForURL(/error=COUPON_NOT_FOUND/); log('mã sai →', await u.textContent('[role=alert]'));
await u.fill('input[name=code]', 'sinhvien20'); await u.click('button:has-text("Áp dụng")'); await u.waitForURL(/gio-hang$/);
const cartText = await u.textContent('main'); if (!cartText.includes('−60.000')) throw new Error('chưa giảm 20% của 299k'); log('áp SINHVIEN20 → giảm 60.000đ, tổng 239.000đ');
await u.screenshot({ path: 'cart-coupon.png', fullPage: true });
await u.check('input[name=agree]'); await u.click('button:has-text("Thanh toán bằng VietQR")'); await u.waitForURL(/thanh-toan\/WYS\d{8}/);
const code = u.url().match(/WYS\d{8}/)[0];
if (!(await u.textContent('main')).includes('239.000')) throw new Error('số tiền QR sai'); log('đơn', code, 'QR đúng 239.000đ');
log('webhook 239.000đ →', JSON.stringify(await hook(RUN + 1, code, 239000)));
await u.waitForSelector('text=Thanh toán thành công', { timeout: 10000 }); log('thanh toán xong đơn có mã giảm giá');

// mỗi người dùng 1 lần
await u.goto(B + '/vi/ky-nang/viet-email-kho'); await u.click('button:has-text("Mua ngay")'); await u.waitForURL(/gio-hang/);
await u.fill('input[name=code]', 'SINHVIEN20'); await u.click('button:has-text("Áp dụng")'); await u.waitForURL(/error=COUPON_ALREADY_USED/); log('dùng lại mã →', await u.textContent('[role=alert]'));

// mã 1 lượt: người thứ 2 dùng hết, người thứ 3 bị chặn
for (const [i, expect] of [[1, 'ok'], [2, 'COUPON_USED_UP']]) {
  const p = await reg(await b.newContext({ locale: 'vi-VN' }));
  await p.goto(B + '/vi/ky-nang/mo-ta-san-pham-shopee-seo'); await p.click('button:has-text("Mua ngay")'); await p.waitForURL(/gio-hang/);
  await p.fill('input[name=code]', 'FLASH' + SUF); await p.click('button:has-text("Áp dụng")');
  if (expect === 'ok') {
    await p.waitForURL(/gio-hang$/); await p.check('input[name=agree]'); await p.click('button:has-text("Thanh toán bằng VietQR")');
    await p.waitForURL(/thanh-toan/); await p.waitForSelector('text=Thanh toán thành công', { timeout: 10000 }); log('FLASH50K giảm 50k > giá 49k → đơn 0đ, mở quyền ngay');
  } else { await p.waitForURL(/error=COUPON_USED_UP/); log('người thứ 2 dùng FLASH50K →', await p.textContent('[role=alert]')); }
}
await b.close(); console.log('PHASE2 OK');
