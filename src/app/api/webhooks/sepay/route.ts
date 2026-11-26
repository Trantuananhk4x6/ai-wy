import { NextResponse } from 'next/server';
import { processSepay } from '@/lib/payments/sepay';
import { verifySepayApiKey, verifySepayHmac, type SepayPayload } from '@/lib/payments/sepay-verify';

// Webhook SePay: xác thực → lưu sự kiện theo id (chống trùng) → khớp đơn → cấp quyền → trả kết quả.
// Bật "Dùng để xác thực thanh toán" trên my.sepay.vn: {"success": true} = giao dịch này đã thanh toán một đơn.
export async function POST(req: Request) {
  const raw = await req.text();
  const mode = process.env.SEPAY_WEBHOOK_AUTH || 'hmac';
  const authorized = mode === 'apikey'
    ? verifySepayApiKey(req.headers.get('authorization'), process.env.SEPAY_WEBHOOK_APIKEY || '')
    : verifySepayHmac({ rawBody: raw, timestamp: req.headers.get('x-sepay-timestamp'), signature: req.headers.get('x-sepay-signature'), secret: process.env.SEPAY_WEBHOOK_SECRET || '' });
  if (!authorized) return NextResponse.json({ success: false }, { status: 401 });

  let payload: SepayPayload;
  try { payload = JSON.parse(raw); } catch { return NextResponse.json({ success: false }, { status: 400 }); }
  if (payload?.id == null) return NextResponse.json({ success: false }, { status: 400 });

  try {
    const ok = await processSepay(payload);
    return NextResponse.json({ success: ok });
  } catch (e) {
    console.error('[sepay webhook]', e);
    // Lỗi lưu dữ liệu → 5xx để SePay gửi lại
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
