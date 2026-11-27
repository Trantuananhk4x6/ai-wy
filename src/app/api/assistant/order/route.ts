import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/modules/identity';
import { assistantService } from '@/modules/assistant';
import { isDomainError } from '@/shared/lib/errors';

const OrderActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('summary'), locale: z.enum(['vi', 'en']).default('vi') }),
  z.object({ action: z.literal('add'), productId: z.string().min(1).max(64), locale: z.enum(['vi', 'en']).default('vi') }),
  z.object({ action: z.literal('remove'), productId: z.string().min(1).max(64), locale: z.enum(['vi', 'en']).default('vi') }),
  z.object({ action: z.literal('apply_coupon'), couponCode: z.string().min(1).max(30), locale: z.enum(['vi', 'en']).default('vi') }),
  z.object({ action: z.literal('remove_coupon'), locale: z.enum(['vi', 'en']).default('vi') }),
  z.object({
    action: z.literal('confirm_order'),
    locale: z.enum(['vi', 'en']).default('vi'),
    agreedToTerms: z.boolean(),
    couponCode: z.string().max(30).optional(),
  }),
]);

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = OrderActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_REQUEST' }, { status: 400 });
  }

  const user = await getCurrentUser();
  const data = parsed.data;

  try {
    if (data.action === 'confirm_order') {
      const payment = await assistantService.confirmOrder({
        user: user ? { id: user.id, name: user.name } : null,
        locale: data.locale,
        agreedToTerms: data.agreedToTerms,
        couponCode: data.couponCode,
      });
      return NextResponse.json({ payment }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const res = await assistantService.mutateCart({
      action: data.action,
      productId: 'productId' in data ? data.productId : undefined,
      couponCode: 'couponCode' in data ? data.couponCode : undefined,
      locale: data.locale,
      user: user ? { id: user.id, name: user.name } : null,
    });
    return NextResponse.json(res, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (isDomainError(e)) {
      const status = e.code === 'UNAUTHORIZED' ? 401 : 400;
      return NextResponse.json({ error: e.code }, { status });
    }
    throw e;
  }
}
