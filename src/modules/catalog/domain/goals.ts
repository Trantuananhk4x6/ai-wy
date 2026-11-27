// Mục tiêu công việc chuẩn cho Skill AI và Bài viết (pure domain – mọi module đều dùng được)
export interface JobGoal {
  key: string;
  vi: string;
  en: string;
  descVi: string;
  descEn: string;
}

export const JOB_GOALS: readonly JobGoal[] = [
  { key: 'slide-ppt', vi: 'Làm Slide & PowerPoint', en: 'Slides & PowerPoint', descVi: 'Pitch deck, báo cáo trình chiếu, thuyết trình', descEn: 'Pitch decks, presentations, visual slides' },
  { key: 'video-motion', vi: 'Render Video & Motion', en: 'Video & Motion', descVi: 'Claude + Remotion, kịch bản TikTok/Reels, B-roll', descEn: 'Claude + Remotion, short-form scripts, motion' },
  { key: 'design-ui', vi: 'Thiết kế Giao diện & UI/UX', en: 'UI/UX & Frontend', descVi: 'Web có gu, chống AI slop, design system', descEn: 'Taste-driven web UI, anti-slop, design systems' },
  { key: 'content-seo', vi: 'Viết Content & SEO', en: 'Content & SEO', descVi: 'Bài blog, mô tả sàn TMĐT, kịch bản bán hàng', descEn: 'SEO articles, marketplace copy, hooks' },
  { key: 'data-report', vi: 'Phân tích Dữ liệu & Excel', en: 'Data & Excel Reports', descVi: 'Đọc bảng số, tìm insight, báo cáo tuần', descEn: 'Spreadsheets, insights, executive reports' },
  { key: 'automation-code', vi: 'Vibe Coding & Tự động hóa', en: 'Vibe Coding & Automation', descVi: 'Đặc tả, MCP, Playwright, trợ lý nội bộ', descEn: 'Specs, MCP, Playwright, internal assistants' },
  { key: 'sales-ops', vi: 'Bán hàng, HR & Vận hành', en: 'Sales, HR & Operations', descVi: 'Lọc CV, soi hợp đồng, email khó, CSKH', descEn: 'CV screening, contract review, ops & support' },
  { key: 'learning-research', vi: 'Học tập & Nghiên cứu', en: 'Study & Research', descVi: 'Ôn thi, tóm tắt giáo trình, viết CV thực tập', descEn: 'Exam prep, study maps, academic research' },
] as const;

export function goalLabel(key: string, locale: string): string {
  const g = JOB_GOALS.find((x) => x.key === key);
  if (!g) return key;
  return locale === 'en' ? g.en : g.vi;
}
