import { catalogService } from '@/modules/catalog';
import { localizedPath, siteUrl } from '@/shared/lib/seo';

/**
 * `/llms.txt` – bản tóm tắt site dành cho máy trả lời (ChatGPT, Perplexity,
 * Google AI Overviews). Theo đề xuất llmstxt.org: tiêu đề H1, một đoạn mô tả
 * trong blockquote, rồi các mục danh sách link.
 *
 * Toàn bộ nội dung sinh từ danh mục THẬT trong database – thêm skill mới là file
 * tự có, không phải sửa file này. Chỉ liệt kê thứ công khai: trang tài khoản,
 * giỏ hàng, thanh toán, trang học đều nằm ngoài (xem robots.ts).
 *
 * Vì sao cần: nội dung trả phí chỉ hiện sau khi `canAccess` cho phép, nên máy
 * trả lời không đọc được giá trị thật của skill. File này nói rõ mỗi skill LÀM RA
 * CÁI GÌ và dành cho ai, để được trích dẫn đúng thay vì bị đoán sai.
 */
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const MAX_PER_SECTION = 200;

/** Một dòng link, cắt mô tả cho gọn và bỏ ký tự xuống dòng làm vỡ markdown */
const line = (title: string, url: string, desc: string) => {
  const clean = desc.replace(/\s+/g, ' ').trim().slice(0, 180);
  return `- [${title.replace(/[[\]]/g, '')}](${url})${clean ? `: ${clean}` : ''}`;
};

export async function GET() {
  const base = siteUrl();
  const abs = (p: Parameters<typeof localizedPath>[1]) => base + localizedPath('vi', p);

  const [skills, courses, bundles, posts] = await Promise.all([
    catalogService.listSkills('vi'),
    catalogService.listCourses('vi'),
    catalogService.listBundles('vi'),
    catalogService.listPosts('vi'),
  ]);

  const sections: string[] = [
    '# Wyskil',
    '',
    '> Nền tảng tiếng Việt bán skill AI, khóa học và tài nguyên vibe coding cho người không biết code:'
    + ' dân văn phòng, marketing, kế toán, chủ shop. Mỗi skill giao ra một kết quả dùng được ngay'
    + ' (slide, video, báo cáo, file Excel), kèm phần "khi nào KHÔNG nên dùng AI". Thanh toán bằng'
    + ' chuyển khoản VND qua VietQR.',
    '',
    '## Trang chính',
    line('Trang chủ', abs('/'), 'Giới thiệu Wyskil và các skill nổi bật'),
    line('Skill AI', abs('/skills'), 'Toàn bộ skill AI, lọc theo nghề và mục tiêu công việc'),
    line('Khóa học', abs('/courses'), 'Khóa học video có bài học và tiến độ'),
    line('Bảng giá', abs('/pricing'), 'Giá skill lẻ, combo theo nghề và gói Pro toàn thư viện'),
    line('Tài nguyên vibe coding', abs('/resources'), 'Repo mẫu, rule và cấu hình cho người làm web bằng AI'),
    line('Việc này có cần AI không?', abs('/tools/need-ai'), 'Công cụ miễn phí chấm bằng luật, không cần đăng nhập, trả lời nên hay không nên dùng AI cho một việc'),
    line('Bài viết', abs('/blog'), 'Hướng dẫn dùng AI đúng việc trong bối cảnh Việt Nam'),
  ];

  if (skills.length) {
    sections.push('', '## Skill AI');
    for (const s of skills.slice(0, MAX_PER_SECTION)) {
      sections.push(line(s.title, abs({ pathname: '/skills/[slug]', params: { slug: s.slug } }), s.summary ?? ''));
    }
  }

  if (courses.length) {
    sections.push('', '## Khóa học');
    for (const c of courses.slice(0, MAX_PER_SECTION)) {
      sections.push(line(c.title, abs({ pathname: '/courses/[slug]', params: { slug: c.slug } }), c.subtitle));
    }
  }

  if (bundles.length) {
    sections.push('', '## Combo và gói');
    for (const b of bundles.slice(0, MAX_PER_SECTION)) {
      sections.push(line(b.name, abs({ pathname: '/bundles/[slug]', params: { slug: b.slug } }), b.description));
    }
  }

  if (posts.length) {
    sections.push('', '## Bài viết');
    for (const p of posts.slice(0, MAX_PER_SECTION)) {
      sections.push(line(p.title, abs({ pathname: '/blog/[slug]', params: { slug: p.slug } }), p.excerpt ?? ''));
    }
  }

  sections.push(
    '',
    '## Điều khoản khi trích dẫn',
    line('Điều khoản', abs('/terms'), 'Điều khoản sử dụng'),
    line('Chính sách bảo mật', abs('/privacy'), 'Cách Wyskil xử lý dữ liệu người dùng'),
    line('Chính sách hoàn tiền', abs('/refund'), 'Điều kiện và thời hạn hoàn tiền'),
    '',
    '## Ghi chú',
    '- Nội dung trả phí (câu lệnh đầy đủ, video, file) không nằm trong các trang công khai ở trên.',
    '- Trang tài khoản, giỏ hàng, thanh toán và trang học là riêng tư, không index và không nên trích dẫn.',
    '- Bản tiếng Anh của mỗi trang thay tiền tố /vi/ bằng /en/.',
    '',
  );

  return new Response(sections.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      // Máy trả lời quét lại không thường xuyên; cache ngắn để skill mới lên nhanh
      'Cache-Control': 'public, max-age=300, s-maxage=3600',
    },
  });
}
