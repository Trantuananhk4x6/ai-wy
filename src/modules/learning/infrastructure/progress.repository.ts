import { and, eq, inArray } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { ProgressRepository } from '../application/ports';

export function makeProgressRepository(db: DbProvider): ProgressRepository {
  return {
    async completedLessonIds(userId, lessonIds) {
      if (!lessonIds.length) return new Set();
      const rows = await (await db()).select().from(S.lessonProgress).where(and(eq(S.lessonProgress.userId, userId), inArray(S.lessonProgress.lessonId, lessonIds)));
      return new Set(rows.filter((r) => r.completedAt).map((r) => r.lessonId));
    },
    async markCompleted(userId, lessonId) {
      const now = new Date();
      await (await db()).insert(S.lessonProgress).values({ userId, lessonId, completedAt: now })
        .onConflictDoUpdate({ target: [S.lessonProgress.userId, S.lessonProgress.lessonId], set: { completedAt: now, updatedAt: now } });
    },
    async lessonGate(lessonId) {
      const [r] = await (await db()).select({ courseId: S.lessons.courseId, isFreePreview: S.lessons.isFreePreview, isProLibrary: S.courses.isProLibrary })
        .from(S.lessons).innerJoin(S.courses, eq(S.courses.id, S.lessons.courseId)).where(eq(S.lessons.id, lessonId)).limit(1);
      return r ?? null;
    },
  };
}
