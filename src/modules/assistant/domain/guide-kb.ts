import type { GuideLink, LocaleCode } from './types';

export interface GuideTopic {
  id: string;
  keywords: RegExp;
  replyVi: string;
  replyEn: string;
  links: { vi: GuideLink[]; en: GuideLink[] };
}

export const GUIDE_TOPICS: readonly GuideTopic[] = [
  {
    id: 'how-to-use-skills',
    keywords: /(dùng skill|dung skill|sử dụng skill|su dung skill|câu lệnh|prompt|sao chép|tạo câu lệnh|build prompt|use skill|how.*skill)/i,
    replyVi:
      '**Cách dùng Skill AI trên Wyskil (3 bước):**\n' +
      '1. Chọn **Skill AI** theo mục tiêu công việc hoặc nghề nghiệp của bạn.\n' +
      '2. Ở trang chi tiết skill, đọc phần **Giải quyết việc gì** và **Khi nào KHÔNG nên dùng AI** để kiểm tra độ phù hợp.\n' +
      '3. Điền thông tin vào form **Tạo câu lệnh** → bấm **Sao chép** (hoặc tải file `.md` / mở Google Drive nếu là skill đã sở hữu) và dán vào ChatGPT, Claude hoặc Gemini.',
    replyEn:
      '**How to use a Wyskil AI Skill (3 steps):**\n' +
      '1. Pick a skill from **AI Skills** by job goal or profession.\n' +
      '2. Check **What it solves** and **When NOT to use AI** first.\n' +
      '3. Fill in the interactive form to build your complete prompt, then **Copy** (or download `.md` / open Google Drive for unlocked skills) and paste into ChatGPT, Claude, or Gemini.',
    links: {
      vi: [{ label: 'Mở thư viện Skill AI', href: '/vi/ky-nang' }],
      en: [{ label: 'Open AI Skills', href: '/en/skills' }],
    },
  },
  {
    id: 'how-to-learn-courses',
    keywords: /(khóa học|khoa hoc|học thử|video|bài học|course|lesson|learn|preview)/i,
    replyVi:
      '**Cách học Khóa học video trên Wyskil:**\n' +
      '• Mọi khóa học đều cho **học thử miễn phí 2 bài đầu** mà không cần mua trước.\n' +
      '• Khi mua khóa học (hoặc Combo / gói Pro), toàn bộ video bài học và **Skill đi kèm** sẽ tự động mở khóa.\n' +
      '• Bạn có thể theo dõi tiến độ từng bài trong mục **Tài khoản** và đánh dấu hoàn thành khi học xong.',
    replyEn:
      '**How Wyskil Courses work:**\n' +
      '• Every course includes **2 free preview lessons** so you can evaluate the teaching style first.\n' +
      '• Purchasing a course (or a Bundle / Pro plan) unlocks all full lessons and any **bundled skills**.\n' +
      '• Track lesson completion anytime from your **Account** dashboard.',
    links: {
      vi: [{ label: 'Xem các Khóa học', href: '/vi/khoa-hoc' }],
      en: [{ label: 'Browse Courses', href: '/en/courses' }],
    },
  },
  {
    id: 'how-to-pay-vietqr',
    keywords: /(thanh toán|thanh toan|vietqr|sepay|chuyển khoản|chuyen khoan|mã qr|quét qr|pay|qr|payment|checkout|mua hàng|mua hang|hướng dẫn mua)/i,
    replyVi:
      '**Cách mua & thanh toán tự động bằng VietQR:**\n' +
      '1. Thêm sản phẩm vào giỏ (hoặc nhờ mình **chốt đơn ngay tại đây**!).\n' +
      '2. Nhập mã giảm giá nếu có (ví dụ: `SINHVIEN20`), tick đồng ý điều khoản và bấm **Thanh toán bằng VietQR**.\n' +
      '3. Mở app ngân hàng quét mã VietQR — giữ nguyên **số tiền** và **nội dung chuyển khoản** (mã `WYS...`).\n' +
      '4. Hệ thống SePay tự đối soát và **mở quyền truy cập sau ~30 giây**, đồng thời cấp quyền file Google Drive (nếu có) về email của bạn.',
    replyEn:
      '**How to buy & pay with VietQR:**\n' +
      '1. Add items to your cart (or ask me to **prepare & confirm your order right here**!).\n' +
      '2. Apply a coupon if you have one (e.g. `SINHVIEN20`), accept the terms, and generate the VietQR order.\n' +
      '3. Scan the VietQR code with your banking app, keeping the exact amount and transfer reference unchanged.\n' +
      '4. SePay verifies automatically and unlocks access within **~30 seconds**, including Google Drive permissions for your account email.',
    links: {
      vi: [
        { label: 'Xem Bảng giá', href: '/vi/bang-gia' },
        { label: 'Mở Giỏ hàng', href: '/vi/gio-hang' },
      ],
      en: [
        { label: 'View Pricing', href: '/en/pricing' },
        { label: 'Open Cart', href: '/en/cart' },
      ],
    },
  },
  {
    id: 'account-drive-refund-devices',
    keywords: /(hoàn tiền|hoan tien|refund|google drive|drive|thiết bị|thiet bi|device|tài khoản|tai khoan|bảo mật|account)/i,
    replyVi:
      '**Thông tin tài khoản, Google Drive & Chính sách:**\n' +
      '• **Giới hạn 3 thiết bị:** Mỗi tài khoản đăng nhập tối đa 3 thiết bị cùng lúc.\n' +
      '• **Google Drive tự động:** Sau khi đơn `PAID`, tài liệu Drive được cấp quyền trực tiếp cho email tài khoản của bạn (xem tại trang **Tài khoản**).\n' +
      '• **Hoàn tiền trong 7 ngày:** Hoàn 100% qua chuyển khoản nếu bạn chưa mở nội dung trả phí hoặc gặp lỗi kỹ thuật từ Wyskil không khắc phục được trong 48h.',
    replyEn:
      '**Account, Google Drive & Policies:**\n' +
      '• **3-device limit:** Each account supports up to 3 concurrent active sessions.\n' +
      '• **Automated Google Drive access:** Once paid, Drive files are shared directly with your registered email (accessible in **Account**).\n' +
      '• **7-day refund policy:** Eligible if paid content has not been used or if a platform technical issue cannot be resolved within 48 hours.',
    links: {
      vi: [
        { label: 'Tài khoản của tôi', href: '/vi/tai-khoan' },
        { label: 'Chính sách hoàn tiền', href: '/vi/hoan-tien' },
      ],
      en: [
        { label: 'My Account', href: '/en/account' },
        { label: 'Refund Policy', href: '/en/refund' },
      ],
    },
  },
  {
    id: 'anti-fomo-tool',
    keywords: /(có cần ai|co can ai|chống fomo|anti-fomo|khi nào không|do i need ai|should i use ai)/i,
    replyVi:
      '**Công cụ “Việc này có cần AI không?” (Miễn phí):**\n' +
      'Chỉ cần trả lời 6 câu hỏi nhanh về tần suất, rủi ro sai sót, dữ liệu nhạy cảm và thời gian tự làm — hệ thống sẽ kết luận **NÊN dùng AI**, **Dùng có người duyệt**, hay **KHÔNG nên dùng AI** để tránh tốn tiền và thời gian vô ích.',
    replyEn:
      '**“Do I need AI for this?” Checker (Free):**\n' +
      'Answer 6 quick questions about frequency, error risk, sensitive data, and manual time — Wyskil tells you whether to **Use AI**, **Use with human review**, or **Skip AI**.',
    links: {
      vi: [{ label: 'Thử công cụ kiểm tra ngay', href: '/vi/cong-cu/co-can-ai-khong' }],
      en: [{ label: 'Try the Checker', href: '/en/tools/do-i-need-ai' }],
    },
  },
];

export function generalOverviewReply(locale: LocaleCode, currentPath: string): { reply: string; links: GuideLink[] } {
  if (locale === 'en') {
    const contextTip = currentPath.includes('pricing')
      ? '\n\n*Tip: You are on Pricing — tell me which Pro plan or bundle you want and I can prepare your order right here!*'
      : currentPath.includes('skills')
        ? '\n\n*Tip: Tell me your job or goal (e.g. slides, TikTok video, vibe coding) and I will recommend the best skill.*'
        : '';
    return {
      reply:
        'Hi! I am the **Wyskil AI Concierge**. Here is what I can help you with right now:\n' +
        '• **Platform guide:** How to use AI Skills, watch free course previews, pay via VietQR, and access Google Drive files.\n' +
        '• **Smart recommendations:** Tell me your profession or goal to find the best Skill, Course, Bundle, or Pro plan.\n' +
        '• **Express checkout:** Say *"Buy Pro yearly"* or *"Checkout"* and I will prepare your cart, apply coupons, and generate your **VietQR** right in this chat!' +
        contextTip,
      links: [
        { label: 'AI Skills', href: '/en/skills' },
        { label: 'Courses', href: '/en/courses' },
        { label: 'Pricing & Pro', href: '/en/pricing' },
      ],
    };
  }

  const contextTip = currentPath.includes('bang-gia') || currentPath.includes('pricing')
    ? '\n\n*Mẹo: Bạn đang ở trang Bảng giá — nhắn tên gói Pro hoặc Combo bạn muốn, mình chuẩn bị đơn & mã QR ngay tại đây!*'
    : currentPath.includes('ky-nang') || currentPath.includes('skills')
      ? '\n\n*Mẹo: Nhắn công việc bạn đang làm (vd: làm slide, TikTok, vibe coding), mình lọc đúng skill cho bạn.*'
      : '';

  return {
    reply:
      'Chào bạn! Mình là **Trợ lý AI của Wyskil**. Mình có thể hỗ trợ bạn ngay tại đây:\n' +
      '• **Hướng dẫn sử dụng:** Cách điền form tạo câu lệnh từ Skill, học thử 2 bài đầu Khóa học, thanh toán VietQR & nhận file Google Drive.\n' +
      '• **Tư vấn đúng việc:** Nhắn nghề nghiệp hoặc mục tiêu (slide, video, vibe coding, bán hàng…) để mình gợi ý Skill/Combo/Pro phù hợp.\n' +
      '• **Tự động chốt đơn:** Nhắn *"Chốt đơn gói Pro 1 năm"* hoặc *"Mua skill TikTok áp mã SINHVIEN20"* — mình tự thêm giỏ, tính giá và xuất **mã VietQR** ngay trong khung chat!' +
      contextTip,
    links: [
      { label: 'Thư viện Skill AI', href: '/vi/ky-nang' },
      { label: 'Khóa học', href: '/vi/khoa-hoc' },
      { label: 'Bảng giá & Pro', href: '/vi/bang-gia' },
    ],
  };
}

export function matchGuideTopic(normalizedQuery: string): GuideTopic | null {
  for (const topic of GUIDE_TOPICS) {
    if (topic.keywords.test(normalizedQuery)) return topic;
  }
  return null;
}
