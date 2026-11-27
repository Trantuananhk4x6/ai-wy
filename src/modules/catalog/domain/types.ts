export type Level = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export interface PriceInfo { productId: string; price: number; listPrice: number }
export interface Alternate { locale: string; slug: string }
export interface ComboRef { productId: string; name: string; slug: string; price: number }

export interface SkillSummary {
  id: string; slug: string; title: string; summary: string; level: Level; estMinutes: number;
  accessMode: 'FREE' | 'PREVIEW' | 'PAID'; aiTools: string[]; goals: string[]; isProLibrary: boolean;
  categoryKey: string | null; categoryName: string | null; price: PriceInfo | null;
}
export interface CourseSummary { id: string; slug: string; title: string; subtitle: string; level: Level; durationMin: number; lessons: number; price: PriceInfo | null }
export interface BundlePart { type: 'SKILL' | 'COURSE' | 'RESOURCE'; id: string; title: string; slug: string; price: number }

export interface SkillRecord { id: string; level: Level; estMinutes: number; accessMode: 'FREE' | 'PREVIEW' | 'PAID'; isProLibrary: boolean; aiTools: string[]; goals: string[]; videoId: string | null; teaserId: string | null; driveUrl: string | null; driveFileName: string | null }
export interface SkillText { title: string; slug: string; summary: string; problem: string; audience: string; prerequisites: string; promptBody: string; exampleOutput: string; whenNotToUseAI: string; metaTitle: string | null; metaDesc: string | null }
export interface CourseRecord { id: string; level: Level; durationMin: number; isProLibrary: boolean; teaserId: string | null; driveUrl: string | null; driveFileName: string | null }
export interface CourseText { title: string; slug: string; subtitle: string; description: string; outcomes: string[] }
export interface LessonRow { l: { id: string; sortOrder: number; isFreePreview: boolean; videoId: string | null; durationSec: number }; t: { title: string; slug: string; content: string } }
export interface ResourceRow { id: string; kind: string; repoUrl: string | null; license: string | null; isProLibrary: boolean; driveUrl: string | null; driveFileName: string | null; title: string; slug: string; description: string; setupGuide: string; price: PriceInfo | null; combos: ComboRef[] }
export interface BundleView { id: string; name: string; slug: string; description: string; price: number; parts: BundlePart[]; sumPrice: number }
export interface MembershipPlan { id: string; name: string; description: string; price: number; accessDays: number | null; isFeatured: boolean }

export interface PostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  goal: string | null;
  coverUrl: string | null;
  tags: string[];
  readingMin: number;
  isFeatured: boolean;
  publishedAt: Date | null;
  categoryName: string | null;
}

export type PostDetail = PostSummary & {
  content: string;
  metaTitle: string | null;
  metaDesc: string | null;
  authorName: string | null;
  alternates: Alternate[];
  relatedSkill: SkillSummary | null;
};
