import { NextResponse } from 'next/server';
import { requireScope } from '../_guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/me – kiểm token còn sống và xem nó có những phạm vi nào.
 *
 * Dùng `content:read` làm phạm vi tối thiểu: mọi token đều có ít nhất quyền đọc,
 * nên endpoint này luôn gọi được để thử token trước khi chạy việc thật.
 * Cố ý KHÔNG trả email người sở hữu – người cầm token không cần biết điều đó.
 */
export async function GET(req: Request) {
  const ctx = await requireScope(req, 'content:read');
  if (ctx instanceof NextResponse) return ctx;

  return NextResponse.json({
    ok: true,
    data: {
      tokenId: ctx.tokenId,
      scopes: ctx.scopes,
      can: {
        writeContent: ctx.scopes.includes('content:write'),
        writeCatalog: ctx.scopes.includes('catalog:write'),
        writeMedia: ctx.scopes.includes('media:write'),
        readOrders: ctx.scopes.includes('orders:read'),
      },
    },
  });
}
