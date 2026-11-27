// Mẫu email mời nhân viên (vi/en) – thuần, không IO (FR-B2B-02).
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const day = (d: Date, locale: string) =>
  new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);

function layout(title: string, body: string, cta: { label: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#070b1f;font-family:Arial,sans-serif;color:#e8ecff">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<div style="font-size:20px;font-weight:800;letter-spacing:-.02em">wyskil<span style="color:#5ee7ff">.</span></div>
<div style="margin-top:24px;background:#0d1640;border:1px solid #24306a;border-radius:14px;padding:24px">
<h1 style="margin:0 0 12px;font-size:20px">${esc(title)}</h1>${body}
<a href="${esc(cta.url)}" style="display:inline-block;margin-top:20px;background:#5ee7ff;color:#04122a;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:8px">${esc(cta.label)}</a>
</div><p style="margin-top:20px;font-size:12px;color:#9aa6d1">Wyskil · Use AI wisely</p></div></body></html>`;
}

export interface InviteMailData {
  organizationName: string;
  inviterName: string;
  inviteUrl: string;
  expiresAt: Date;
  locale: string;
}

/** Link mời chứa token gốc; email là nơi duy nhất token xuất hiện (database chỉ lưu băm) */
export function inviteEmail(d: InviteMailData) {
  const vi = d.locale === 'vi';
  const subject = vi
    ? `${d.organizationName} mời bạn học trên Wyskil`
    : `${d.organizationName} invited you to learn on Wyskil`;
  const intro = vi
    ? `Chào bạn, <b>${esc(d.inviterName)}</b> đã dành cho bạn một ghế học của <b>${esc(d.organizationName)}</b> trên Wyskil.`
    : `Hi, <b>${esc(d.inviterName)}</b> has reserved a Wyskil seat for you at <b>${esc(d.organizationName)}</b>.`;
  const steps = vi
    ? 'Bấm nút bên dưới, đăng nhập (hoặc tạo tài khoản miễn phí) là ghế được mở ngay.'
    : 'Click the button below, sign in (or create a free account) and your seat unlocks right away.';
  const expiry = vi
    ? `Lời mời có hiệu lực đến ngày ${day(d.expiresAt, 'vi')}. Nếu hết hạn, hãy nhờ người quản trị gửi lại.`
    : `This invitation is valid until ${day(d.expiresAt, 'en')}. If it expires, ask your admin to resend it.`;

  const html = layout(
    subject,
    `<p style="font-size:14px;line-height:1.6;color:#cfd6f6">${intro}</p>`
    + `<p style="font-size:14px;line-height:1.6;color:#cfd6f6">${esc(steps)}</p>`
    + `<p style="font-size:13px;color:#f5c46b">${esc(expiry)}</p>`,
    { label: vi ? 'Nhận ghế học' : 'Accept your seat', url: d.inviteUrl },
  );

  const text = `${subject}\n\n${steps}\n${d.inviteUrl}\n\n${expiry}`;
  return { subject, html, text };
}
