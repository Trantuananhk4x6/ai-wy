import { and, eq, inArray } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { EntitlementReader } from '../application/ports';

export function makeEntitlementRepository(db: DbProvider): EntitlementReader {
  return {
    async listForUser(userId) {
      const rows = await (await db()).select().from(S.entitlements).where(eq(S.entitlements.userId, userId));
      return rows.map((e) => ({ resourceType: e.resourceType, resourceId: e.resourceId, startsAt: e.startsAt, expiresAt: e.expiresAt, revokedAt: e.revokedAt }));
    },
    async packageItems(packageIds) {
      const rows = await (await db()).select().from(S.packageItems).where(inArray(S.packageItems.productId, packageIds));
      return rows.map((p) => ({ productId: p.productId, itemType: p.itemType, itemId: p.itemId }));
    },
    async coursesContainingSkill(skillId) {
      const rows = await (await db()).select({ courseId: S.courseSkills.courseId }).from(S.courseSkills)
        .innerJoin(S.courses, eq(S.courses.id, S.courseSkills.courseId))
        .where(and(eq(S.courseSkills.skillId, skillId), eq(S.courses.includeSkills, true)));
      return rows.map((r) => r.courseId);
    },
    async skillsInCourses(courseIds) {
      if (!courseIds.length) return [];
      const rows = await (await db()).select({ skillId: S.courseSkills.skillId }).from(S.courseSkills)
        .innerJoin(S.courses, eq(S.courses.id, S.courseSkills.courseId))
        .where(and(inArray(S.courseSkills.courseId, courseIds), eq(S.courses.includeSkills, true)));
      return rows.map((r) => r.skillId);
    },
    async proLibraryIds() {
      const d = await db();
      const [courses, skills, resources] = await Promise.all([
        d.select({ id: S.courses.id }).from(S.courses).where(and(eq(S.courses.status, 'PUBLISHED'), eq(S.courses.isProLibrary, true))),
        d.select({ id: S.skills.id }).from(S.skills).where(and(eq(S.skills.status, 'PUBLISHED'), eq(S.skills.isProLibrary, true))),
        d.select({ id: S.resources.id }).from(S.resources).where(and(eq(S.resources.status, 'PUBLISHED'), eq(S.resources.isProLibrary, true))),
      ]);
      return {
        courseIds: courses.map((c) => c.id),
        skillIds: skills.map((s) => s.id),
        resourceIds: resources.map((r) => r.id),
      };
    },
  };
}
