import type { AccessPort, CoursePort, GamificationPort, ProgressRepository } from './ports';

export function makeLearningService(d: {
  courses: CoursePort; progress: ProgressRepository; access: AccessPort;
  gamification?: GamificationPort; log?: (message: string, meta?: Record<string, unknown>) => void;
}) {
  return {
    /** Trang học: bài mở khi học thử hoặc đã có quyền khóa; nội dung + videoId chỉ trả về khi mở (FR-VID-03) */
    async lessonView(locale: string, courseSlug: string, lessonSlug: string, userId?: string | null) {
      const c = await d.courses.coursePage(locale, courseSlug, userId);
      if (!c) return null;
      const index = c.lessons.findIndex((x) => x.t.slug === lessonSlug);
      if (index < 0) return null;
      const current = c.lessons[index];
      const open = current.l.isFreePreview || c.owned;
      const done = userId ? await d.progress.completedLessonIds(userId, c.lessons.map((x) => x.l.id)) : new Set<string>();
      return {
        course: c,
        index,
        lesson: { id: current.l.id, title: current.t.title, open, content: open ? current.t.content : null, videoId: open ? current.l.videoId : null },
        outline: c.lessons.map((x) => ({ id: x.l.id, title: x.t.title, slug: x.t.slug, canOpen: c.owned || x.l.isFreePreview, done: done.has(x.l.id) })),
        prev: c.lessons[index - 1]?.t.slug ?? null,
        next: c.lessons[index + 1]?.t.slug ?? null,
      };
    },

    async markDone(userId: string, lessonId: string) {
      const gate = await d.progress.lessonGate(lessonId);
      if (!gate) return false;
      const ok = gate.isFreePreview || (await d.access.canAccess(userId, { type: 'COURSE', id: gate.courseId, isProLibrary: gate.isProLibrary })) !== 'NONE';
      if (!ok) return false;
      await d.progress.markCompleted(userId, lessonId);

      // Cộng XP + chuỗi ngày. `recordActivity` idempotent theo (userId, kind, refId)
      // nên bấm lại không cộng trùng. Lỗi ở đây chỉ ghi log: bài vẫn được đánh dấu xong.
      if (d.gamification) {
        try {
          await d.gamification.recordActivity({ userId, kind: 'LESSON_DONE', refId: lessonId });
          const { total, done } = await d.progress.courseCompletion(userId, gate.courseId);
          if (total > 0 && done >= total) {
            await d.gamification.recordActivity({ userId, kind: 'COURSE_DONE', refId: gate.courseId });
          }
        } catch (e) {
          d.log?.('gamification.recordActivity thất bại', { userId, lessonId, error: String(e) });
        }
      }
      return true;
    },

    async myCoursesProgress(userId: string, courseIds: string[], locale: string) {
      if (!courseIds.length) return [];
      return d.progress.courseProgressForUser(userId, courseIds, locale);
    },
  };
}
