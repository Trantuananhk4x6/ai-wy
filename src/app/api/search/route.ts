import { NextResponse } from 'next/server';
import { catalogService } from '@/modules/catalog';

export const dynamic = 'force-dynamic';

/**
 * Tìm nhanh cho hộp ⌘K. Trả về hit đã xếp hạng sẵn: xếp hạng là quy tắc nghiệp vụ
 * nên nằm ở domain, không để mỗi nơi gọi tự sắp xếp một kiểu.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const locale = url.searchParams.get('locale') === 'en' ? 'en' : 'vi';
  const q = url.searchParams.get('q') ?? '';
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 12) || 12, 1), 30);

  const { hits, total } = await catalogService.search(locale, q, limit);

  return NextResponse.json(
    {
      total,
      hits: hits.map((h) => ({
        type: h.kind, title: h.title, summary: h.summary, url: h.url, isFree: h.isFree ?? false,
      })),
    },
    // Kết quả thay đổi theo danh mục, không theo người dùng → cache ngắn ở biên
    { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=60' } },
  );
}
