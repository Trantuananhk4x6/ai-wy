// Mẫu email giao dịch thuần (vi/en). Không IO – dễ test, dễ đổi giao diện.
export interface OrderDriveLink { title: string; fileName: string | null; url: string; status: string }
export interface OrderMailData { code: string; name: string; locale: string; totalVnd: number; items: { name: string; price: number }[]; checkoutUrl: string; libraryUrl: string; expiresAt: Date; driveLinks?: OrderDriveLink[] }

const vnd = (n: number, l: string) => new Intl.NumberFormat(l === 'vi' ? 'vi-VN' : 'en-US', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function layout(title: string, body: string, cta: { label: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#070b1f;font-family:Arial,sans-serif;color:#e8ecff">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<div style="font-size:20px;font-weight:800;letter-spacing:-.02em">wyskil<span style="color:#5ee7ff">.</span></div>
<div style="margin-top:24px;background:#0d1640;border:1px solid #24306a;border-radius:14px;padding:24px">
<h1 style="margin:0 0 12px;font-size:20px">${esc(title)}</h1>${body}
<a href="${esc(cta.url)}" style="display:inline-block;margin-top:20px;background:#5ee7ff;color:#04122a;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:8px">${esc(cta.label)}</a>
</div><p style="margin-top:20px;font-size:12px;color:#9aa6d1">Wyskil · Use AI wisely</p></div></body></html>`;
}

function itemsTable(d: OrderMailData) {
  const rows = d.items.map((i) => `<tr><td style="padding:6px 0">${esc(i.name)}</td><td style="padding:6px 0;text-align:right">${vnd(i.price, d.locale)}</td></tr>`).join('');
  return `<table style="width:100%;font-size:14px;border-collapse:collapse">${rows}<tr><td style="padding-top:10px;font-weight:700;border-top:1px solid #24306a">${d.locale === 'vi' ? 'Tổng' : 'Total'}</td><td style="padding-top:10px;text-align:right;font-weight:700;border-top:1px solid #24306a">${vnd(d.totalVnd, d.locale)}</td></tr></table>`;
}

export function orderPlacedEmail(d: OrderMailData) {
  const vi = d.locale === 'vi';
  const subject = vi ? `Đơn ${d.code} – quét mã QR để thanh toán` : `Order ${d.code} – scan the QR code to pay`;
  const intro = vi ? `Chào ${esc(d.name)}, đơn hàng của bạn đã được tạo. Hệ thống tự mở quyền khoảng 30 giây sau khi nhận tiền.` : `Hi ${esc(d.name)}, your order has been created. Access unlocks about 30 seconds after payment arrives.`;
  const keep = vi ? `Giữ nguyên nội dung chuyển khoản <b>${esc(d.code)}</b>.` : `Keep the transfer reference <b>${esc(d.code)}</b> unchanged.`;
  return { subject, html: layout(subject, `<p style="font-size:14px;line-height:1.6;color:#cfd6f6">${intro}</p>${itemsTable(d)}<p style="font-size:13px;color:#f5c46b">${keep}</p>`, { label: vi ? 'Mở mã QR thanh toán' : 'Open payment QR', url: d.checkoutUrl }),
    text: `${subject}\n${d.items.map((i) => `- ${i.name}: ${vnd(i.price, d.locale)}`).join('\n')}\n${vi ? 'Tổng' : 'Total'}: ${vnd(d.totalVnd, d.locale)}\n${d.checkoutUrl}` };
}

function driveLinksBlock(d: OrderMailData) {
  if (!d.driveLinks?.length) return { html: '', text: '' };
  const vi = d.locale === 'vi';
  const heading = vi ? 'Tài liệu Google Drive của bạn' : 'Your Google Drive materials';
  const note = vi
    ? 'Email của bạn đã được tự động cấp quyền xem và tải xuống trên Google Drive.'
    : 'Your email has been automatically granted Google Drive viewer and download access.';
  const openLabel = vi ? 'Mở / Tải xuống →' : 'Open / Download →';
  const rows = d.driveLinks.map((l) => {
    const fileMeta = l.fileName ? `<div style="font-size:12px;color:#9aa6d1;margin-top:2px">${esc(l.fileName)}</div>` : '';
    return `<li style="margin:0 0 10px;padding:10px 12px;background:#070b1f;border:1px solid #24306a;border-radius:10px;list-style:none">`
      + `<div style="font-size:14px;font-weight:700;color:#e8ecff">${esc(l.title)}</div>${fileMeta}`
      + `<a href="${esc(l.url)}" style="display:inline-block;margin-top:6px;font-size:13px;font-weight:700;color:#5ee7ff;text-decoration:none">${openLabel}</a>`
      + `</li>`;
  }).join('');
  const html = `<div style="margin-top:18px;padding-top:16px;border-top:1px solid #24306a">`
    + `<div style="font-size:15px;font-weight:700;color:#e8ecff;margin-bottom:6px">${heading}</div>`
    + `<p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#9aa6d1">${note}</p>`
    + `<ul style="margin:0;padding:0">${rows}</ul>`
    + `</div>`;
  const text = `\n\n${heading}\n${note}\n${d.driveLinks.map((l) => `- ${l.title}${l.fileName ? ` (${l.fileName})` : ''}: ${l.url}`).join('\n')}`;
  return { html, text };
}

export function orderPaidEmail(d: OrderMailData) {
  const vi = d.locale === 'vi';
  const subject = vi ? `Thanh toán thành công – đơn ${d.code}` : `Payment received – order ${d.code}`;
  const intro = vi ? `Cảm ơn ${esc(d.name)}! Quyền truy cập đã được mở. Chúc bạn học vui và dùng AI đúng việc.` : `Thanks ${esc(d.name)}! Your access is unlocked. Enjoy learning and use AI wisely.`;
  const drive = driveLinksBlock(d);
  return { subject, html: layout(subject, `<p style="font-size:14px;line-height:1.6;color:#cfd6f6">${intro}</p>${itemsTable(d)}${drive.html}`, { label: vi ? 'Vào thư viện của tôi' : 'Go to my library', url: d.libraryUrl }),
    text: `${subject}\n${d.libraryUrl}${drive.text}` };
}

export function membershipReminderEmail(d: { name: string; locale: string; expiresAt: Date; daysLeft: number; pricingUrl: string }) {
  const vi = d.locale === 'vi';
  const date = d.expiresAt.toLocaleDateString(vi ? 'vi-VN' : 'en-US', { timeZone: 'Asia/Ho_Chi_Minh' });
  const subject = vi ? `Gói Pro hết hạn sau ${d.daysLeft} ngày (${date})` : `Your Pro plan ends in ${d.daysLeft} day(s) (${date})`;
  const body = vi ? `Chào ${esc(d.name)}, gói Wyskil Pro của bạn sẽ hết hạn ngày ${date}. Gia hạn sớm thì thời gian được cộng dồn, không mất ngày nào.` : `Hi ${esc(d.name)}, your Wyskil Pro plan ends on ${date}. Renew early – the extra time is added on top, nothing is lost.`;
  return { subject, html: layout(subject, `<p style="font-size:14px;line-height:1.6;color:#cfd6f6">${body}</p>`, { label: vi ? 'Gia hạn Pro' : 'Renew Pro', url: d.pricingUrl }), text: `${subject}\n${d.pricingUrl}` };
}
