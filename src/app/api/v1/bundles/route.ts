import { NextResponse } from 'next/server';
import { z } from 'zod';
import { bundleAdmin } from '@/modules/backoffice';
import { readJson, requireScope, run } from '../_guard';

export const dynamic = 'force-dynamic';

/**
 * Gói và giá qua API.
 *
 * Phạm vi cần: `catalog:write` – phạm vi DUY NHẤT đổi được tiền, nên nó tách
 * riêng khỏi `content:write`. Token viết bài không vào được đây.
 */

const RuleSchema = z.object({
  mode: z.enum(['MANUAL', 'RULE', 'BOTH']),
  categoryKeys: z.array(z.string()).max(50).default([]),
  professions: z.array(z.string()).max(50).default([]),
  goals: z.array(z.string()).max(50).default([]),
  levels: z.array(z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED'])).default([]),
  itemTypes: z.array(z.enum(['SKILL', 'COURSE', 'RESOURCE'])).default([]),
  includeFree: z.boolean().default(false),
  excludeProductIds: z.array(z.string()).max(200).default([]),
  maxItems: z.number().int().min(0).max(500).nullable().default(null),
  sortBy: z.enum(['PRICE_DESC', 'PRICE_ASC', 'NAME']).default('PRICE_DESC'),
});

const PricingSchema = z.object({
  strategy: z.enum(['MANUAL', 'DISCOUNT_FROM_SUM', 'FIXED_PER_ITEM']),
  discountPercent: z.number().int().min(0).max(90).default(40),
  perItemVnd: z.number().int().min(0).default(0),
  roundToVnd: z.number().int().min(0).max(1_000_000).default(10_000),
  floorVnd: z.number().int().min(0).nullable().default(null),
  capVnd: z.number().int().min(0).nullable().default(null),
});

const BodySchema = z.object({
  productId: z.string().min(1),
  rule: RuleSchema.optional(),
  pricing: PricingSchema.optional(),
  /** true = kết tinh luật xuống thành viên combo ngay sau khi lưu */
  sync: z.boolean().optional().default(false),
  /** true = đặt luôn giá đề xuất (chỉ có tác dụng khi sync và chiến lược khác MANUAL) */
  applyPrice: z.boolean().optional().default(false),
});

/** GET /api/v1/bundles – danh sách combo kèm cấu hình, để AI biết đang có gì */
export async function GET(req: Request) {
  const ctx = await requireScope(req, 'catalog:write');
  if (ctx instanceof NextResponse) return ctx;
  return run(ctx, '/api/v1/bundles', () => bundleAdmin.bundles(ctx.actor));
}

/**
 * POST /api/v1/bundles – lưu luật + quy tắc giá, tuỳ chọn đồng bộ luôn.
 *
 * Không gửi `sync` thì CHỈ lưu cấu hình, thành viên combo giữ nguyên: đổi quyền
 * của người đã mua là việc phải nói rõ ý định, không để xảy ra như một tác dụng phụ.
 */
export async function POST(req: Request) {
  const ctx = await requireScope(req, 'catalog:write');
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJson(req);
  if (body instanceof NextResponse) return body;

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'validation_failed', issues: parsed.error.issues.slice(0, 10) }, { status: 400 });
  }
  const { productId, rule, pricing, sync, applyPrice } = parsed.data;

  return run(ctx, '/api/v1/bundles', async () => {
    if (rule && pricing) await bundleAdmin.saveConfig(ctx.actor, productId, rule, pricing);

    // Luôn trả bản xem trước để người gọi biết luật sinh ra những gì
    const preview = await bundleAdmin.preview(ctx.actor, productId);
    if (!sync) {
      return {
        synced: false,
        memberCount: preview.members.length,
        willAdd: preview.diff.added.length,
        willRemove: preview.diff.removed.length,
        suggestedVnd: preview.price.suggestedVnd,
        sumOfPartsVnd: preview.price.sumOfPartsVnd,
        savePercent: preview.price.savePercent,
      };
    }

    const r = await bundleAdmin.sync(ctx.actor, productId, { applyPrice });
    return {
      synced: true,
      memberCount: r.count,
      added: r.diff.added.length,
      removed: r.diff.removed.length,
      appliedPriceVnd: r.appliedPriceVnd,
      suggestedVnd: r.price.suggestedVnd,
      savePercent: r.price.savePercent,
    };
  });
}
