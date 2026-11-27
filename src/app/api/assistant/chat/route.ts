import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/modules/identity';
import { assistantService } from '@/modules/assistant';
import { isDomainError } from '@/shared/lib/errors';

const ChatRequestSchema = z.object({
  message: z.string().max(1500),
  locale: z.enum(['vi', 'en']).default('vi'),
  currentPath: z.string().max(160).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(600),
      }),
    )
    .max(8)
    .optional(),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_REQUEST' }, { status: 400 });
  }

  const user = await getCurrentUser();
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const clientKey = `${user?.id ?? 'anon'}|${forwarded}`;

  try {
    const reply = await assistantService.chat({
      message: parsed.data.message,
      locale: parsed.data.locale,
      currentPath: parsed.data.currentPath,
      user: user ? { id: user.id, name: user.name } : null,
      clientKey,
      history: parsed.data.history,
    });
    return NextResponse.json(reply, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (isDomainError(e) && e.code === 'RATE_LIMITED') {
      return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429 });
    }
    throw e;
  }
}
