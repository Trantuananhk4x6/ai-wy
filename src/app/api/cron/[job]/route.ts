import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { commerceJobs } from '@/modules/commerce';
import { gamificationJobs } from '@/modules/gamification';
import { paymentJobs } from '@/modules/payments';
import { env } from '@/shared/config/env';
import { logger } from '@/shared/lib/logger';

// Tác vụ định kỳ. Gọi bằng: Authorization: Bearer <CRON_SECRET>
// Vercel Cron tự gửi header này; VPS dùng crontab + curl (xem README).
const JOBS: Record<string, () => Promise<unknown>> = {
  'expire-orders': () => commerceJobs.expireOrders(),
  'membership-reminders': () => commerceJobs.remindMemberships(),
  'retry-drive-grants': () => commerceJobs.retryDriveGrants(),
  // FR-COM-14: bắt các khoản tiền mà webhook SePay bị lỡ
  'reconcile-sepay': () => paymentJobs.reconcileSepay(),
  // FR-GAM-01: nhắc lúc 20:00 giờ Việt Nam cho người sắp mất chuỗi ngày học
  'streak-reminders': () => gamificationJobs.remindStreaks(),
};

function authorized(req: Request) {
  const secret = env().CRON_SECRET;
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!secret || got.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

export async function GET(req: Request, { params }: { params: Promise<{ job: string }> }) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { job } = await params;
  const run = JOBS[job];
  if (!run) return NextResponse.json({ error: 'unknown_job' }, { status: 404 });
  const started = Date.now();
  const result = await run();
  logger.info('cron_done', { job, ms: Date.now() - started, result: result as Record<string, unknown> });
  return NextResponse.json({ job, result });
}
