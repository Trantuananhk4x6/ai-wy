import type { AccessReason, Target } from '@/modules/access/domain/access-rules';
import type { ComboRef, CourseRecord, CourseText, LessonRow, PriceInfo } from '@/modules/catalog/domain/types';

export interface CoursePort {
  coursePage(locale: string, slug: string, userId?: string | null): Promise<{ course: CourseRecord; tr: CourseText; lessons: LessonRow[]; owned: boolean; price: PriceInfo | null; combos: ComboRef[] } | null>;
}
export interface ProgressRepository {
  completedLessonIds(userId: string, lessonIds: string[]): Promise<Set<string>>;
  markCompleted(userId: string, lessonId: string): Promise<void>;
  lessonGate(lessonId: string): Promise<{ courseId: string; isFreePreview: boolean; isProLibrary: boolean } | null>;
}
export interface AccessPort { canAccess(userId: string | null | undefined, target: Target): Promise<AccessReason> }
