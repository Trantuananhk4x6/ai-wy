import { NextResponse } from 'next/server';
import { processSepay, verifySepayRequest, type SepayPayload } from '@/modules/payments';
import { logger } from '@/shared/lib/logger';

// Webhook SePay – tầng trình bày mỏng: xác thực → parse → gọi use case → trả mã HTTP đúng ngữ nghĩa SePay
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySepayRequest(raw, req.headers)) return NextResponse.json({ success: false }, { status: 401 });

  let payload: SepayPayload;
  try { payload = JSON.parse(raw); } catch { return NextResponse.json({ success: false }, { status: 400 }); }
  if (payload?.id == null) return NextResponse.json({ success: false }, { status: 400 });

  try {
    return NextResponse.json({ success: await processSepay(payload) });
  } catch (e) {
    logger.error('sepay_webhook_failed', { id: payload.id, error: String(e) });
    return NextResponse.json({ success: false }, { status: 500 }); // 5xx → SePay gửi lại
  }
}
