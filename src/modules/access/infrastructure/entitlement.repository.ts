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
  };
}
