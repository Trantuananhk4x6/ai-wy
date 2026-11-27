import { decideAccess, isActive, type AccessReason, type Target } from '../domain/access-rules';
import type { EntitlementReader } from './ports';

/** Use case kiểm tra quyền – dùng chung cho trang, API, video, file tải (FR-ENT-02) */
export function makeAccessService(repo: EntitlementReader) {
  async function context(userId: string) {
    const entitlements = await repo.listForUser(userId);
    const pkgIds = entitlements.filter((e) => e.resourceType === 'PACKAGE').map((e) => e.resourceId);
    const packageItems = pkgIds.length ? await repo.packageItems(pkgIds) : [];
    return { entitlements, packageItems };
  }

  return {
    async canAccess(userId: string | null | undefined, target: Target): Promise<AccessReason> {
      if (target.isFree) return 'FREE';
      if (!userId) return 'NONE';
      const ctx = await context(userId);
      const coursesContainingSkill = target.type === 'SKILL' ? await repo.coursesContainingSkill(target.id) : undefined;
      return decideAccess(target, { ...ctx, coursesContainingSkill });
    },

    /** Khóa “LOẠI:id” người dùng đang sở hữu (trực tiếp + qua combo) – để chặn mua trùng và hiện “Đã sở hữu” */
    async ownedKeys(userId: string): Promise<Set<string>> {
      const { entitlements, packageItems } = await context(userId);
      const keys = new Set<string>();
      for (const e of entitlements) if (isActive(e)) keys.add(`${e.resourceType}:${e.resourceId}`);
      for (const p of packageItems) if (keys.has(`PACKAGE:${p.productId}`)) keys.add(`${p.itemType}:${p.itemId}`);
      return keys;
    },

    async library(userId: string) {
      const { entitlements, packageItems } = await context(userId);
      const active = entitlements.filter((e) => isActive(e));
      const owned = new Set(active.filter((e) => e.resourceType === 'PACKAGE').map((e) => e.resourceId));
      const membership = active.filter((e) => e.resourceType === 'MEMBERSHIP')
        .sort((a, b) => (b.expiresAt?.getTime() ?? Infinity) - (a.expiresAt?.getTime() ?? Infinity))[0] ?? null;

      const directIds = (t: 'COURSE' | 'SKILL' | 'RESOURCE') => [
        ...active.filter((e) => e.resourceType === t).map((e) => e.resourceId),
        ...packageItems.filter((p) => owned.has(p.productId) && p.itemType === t).map((p) => p.itemId),
      ];

      const pro = membership ? await repo.proLibraryIds() : { courseIds: [], skillIds: [], resourceIds: [] };
      const courseIds = [...new Set([...directIds('COURSE'), ...pro.courseIds])];
      const courseBundledSkills = await repo.skillsInCourses(courseIds);
      const skillIds = [...new Set([...directIds('SKILL'), ...courseBundledSkills, ...pro.skillIds])];
      const resourceIds = [...new Set([...directIds('RESOURCE'), ...pro.resourceIds])];

      return { courseIds, skillIds, resourceIds, membership };
    },
  };
}

export type AccessService = ReturnType<typeof makeAccessService>;
