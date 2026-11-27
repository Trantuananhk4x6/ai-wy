import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contentAdmin } from '@/modules/backoffice';
import { readJson, requireScope, run } from '../_guard';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/posts – AI tạo hoặc cập nhật một bài viết.
 *
 * Phạm vi cần: `content:write`.
 * Mặc định `status = DRAFT`: bài AI viết KHÔNG tự lên trang công khai. Muốn đăng
 * thẳng thì gửi `status: "PUBLISHED"` – để người gọi phải nói rõ ý định đó.
 */
const TextSchema = z.object({
  title: z.string().min(3).max(200),
  slug: z.string().max(200).optional().default(''),
  excerpt: z.string().max(500).optional().default(''),
  content: z.string().min(1),
  metaTitle: z.string().max(200).nullable().optional().default(null),
  metaDesc: z.string().max(300).nullable().optional().default(null),
});

const BodySchema = z.object({
  id: z.string().optional(),
  categoryId: z.string().nullable().optional().default(null),
  goal: z.string().nullable().optional().default(null),
  coverUrl: z.string().url().nullable().optional().default(null),
  tags: z.array(z.string().max(40)).max(12).optional().default([]),
  readingMin: z.number().int().min(1).max(120).optional().default(5),
  isFeatured: z.boolean().optional().default(false),
  relatedSkillId: z.string().nullable().optional().default(null),
  status: z.enum(['DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED']).optional().default('DRAFT'),
  texts: z.object({ vi: TextSchema.optional(), en: TextSchema.optional() })
    .refine((t) => !!t.vi, { message: 'texts.vi là bắt buộc' }),
});

export async function POST(req: Request) {
  const ctx = await requireScope(req, 'content:write');
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJson(req);
  if (body instanceof NextResponse) return body;

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'validation_failed', issues: parsed.error.issues.slice(0, 10) }, { status: 400 });
  }

  return run(ctx, '/api/v1/posts', async () => {
    const id = await contentAdmin.savePost(ctx.actor, {
      ...parsed.data,
      // Bài do token tạo vẫn ghi tác giả là người sở hữu token
      authorId: ctx.actor.id,
    });
    return { id, status: parsed.data.status };
  });
}

/** GET /api/v1/posts – danh sách bài để AI biết đã có gì, tránh viết trùng */
export async function GET(req: Request) {
  const ctx = await requireScope(req, 'content:read');
  if (ctx instanceof NextResponse) return ctx;
  return run(ctx, '/api/v1/posts', () => contentAdmin.posts(ctx.actor));
}
