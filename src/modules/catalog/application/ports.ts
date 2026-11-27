import type {
  Alternate, BundleView, ComboRef, CourseRecord, CourseSummary, CourseText, LessonRow, MembershipPlan,
  PostDetail, PostSummary, PriceInfo, ResourceRow, SkillRecord, SkillSummary, SkillText,
} from '../domain/types';
import type { Target, AccessReason } from '@/modules/access/domain/access-rules';

export interface CatalogRepository {
  categories(locale: string): Promise<{ id: string; key: string; name: string; slug: string }[]>;
  skills(locale: string): Promise<SkillSummary[]>;
  skillBySlug(locale: string, slug: string): Promise<{ skill: SkillRecord; tr: SkillText; alternates: Alternate[]; price: PriceInfo | null; combos: ComboRef[] } | null>;
  courses(locale: string): Promise<CourseSummary[]>;
  courseBySlug(locale: string, slug: string): Promise<{ course: CourseRecord; tr: CourseText; lessons: LessonRow[]; skills: { id: string; title: string; slug: string }[]; alternates: Alternate[]; price: PriceInfo | null; combos: ComboRef[] } | null>;
  resources(locale: string): Promise<ResourceRow[]>;
  bundles(locale: string): Promise<BundleView[]>;
  bundleBySlug(locale: string, slug: string): Promise<(BundleView & { alternates: Alternate[] }) | null>;
  memberships(locale: string): Promise<MembershipPlan[]>;
  posts(locale: string): Promise<PostSummary[]>;
  postBySlug(locale: string, slug: string): Promise<PostDetail | null>;
  incrementCopies(skillId: string): Promise<void>;
  titlesByIds(locale: string, courseIds: string[], skillIds: string[], resourceIds?: string[]): Promise<{ courses: { id: string; title: string; slug: string }[]; skills: { id: string; title: string; slug: string }[]; resources: { id: string; title: string; slug: string }[] }>;
}

/** Cổng sang module access (chỉ phần catalog cần) */
export interface AccessChecker {
  canAccess(userId: string | null | undefined, target: Target): Promise<AccessReason>;
  ownedKeys(userId: string): Promise<Set<string>>;
}
