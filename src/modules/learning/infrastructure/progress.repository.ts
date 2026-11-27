import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { CourseProgressRow, ProgressRepository } from '../application/ports';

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
    async courseCompletion(userId, courseId) {
      // Một truy vấn duy nhất: mỗi lượt gọi Turso là một lượt gọi mạng.
      const [r] = await (await db())
        .select({
          total: sql<number>`count(*)`,
          done: sql<number>`coalesce(sum(case when ${S.lessonProgress.completedAt} is not null then 1 else 0 end), 0)`,
        })
        .from(S.lessons)
        .leftJoin(S.lessonProgress, and(eq(S.lessonProgress.lessonId, S.lessons.id), eq(S.lessonProgress.userId, userId)))
        .where(eq(S.lessons.courseId, courseId));
      return { total: Number(r?.total ?? 0), done: Number(r?.done ?? 0) };
    },
    async courseProgressForUser(userId, courseIds, locale) {
      if (!courseIds.length) return [];
      const d = await db();
      const [courses, lessonRows] = await Promise.all([
        d.select({ courseId: S.courseTranslations.courseId, title: S.courseTranslations.title, slug: S.courseTranslations.slug })
          .from(S.courseTranslations)
          .where(and(inArray(S.courseTranslations.courseId, courseIds), eq(S.courseTranslations.locale, locale))),
        d.select({ id: S.lessons.id, courseId: S.lessons.courseId, slug: S.lessonTranslations.slug })
          .from(S.lessons)
          .innerJoin(S.lessonTranslations, and(eq(S.lessonTranslations.lessonId, S.lessons.id), eq(S.lessonTranslations.locale, locale)))
          .where(inArray(S.lessons.courseId, courseIds))
          .orderBy(asc(S.lessons.sortOrder)),
      ]);
      const allLessonIds = lessonRows.map((l) => l.id);
      const completed = allLessonIds.length
        ? new Set((await d.select().from(S.lessonProgress).where(and(eq(S.lessonProgress.userId, userId), inArray(S.lessonProgress.lessonId, allLessonIds)))).filter((r) => r.completedAt).map((r) => r.lessonId))
        : new Set<string>();
      const out: CourseProgressRow[] = [];
      for (const c of courses) {
        const ls = lessonRows.filter((l) => l.courseId === c.courseId);
        const doneCount = ls.filter((l) => completed.has(l.id)).length;
        const next = ls.find((l) => !completed.has(l.id)) ?? ls[0] ?? null;
        out.push({
          courseId: c.courseId,
          slug: c.slug,
          title: c.title,
          totalLessons: ls.length,
          completedLessons: doneCount,
          nextLessonSlug: next?.slug ?? null,
        });
      }
      return out;
    },
  };
}
