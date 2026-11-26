import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import { cache } from 'react';
import { getDb, schema } from '@/db';
import { decideAccess, type AccessReason, type Target } from './access-rules';

const loadContext = cache(async (userId: string) => {
  const db = await getDb();
  const ents = await db.select().from(schema.entitlements).where(eq(schema.entitlements.userId, userId));
  const pkgIds = ents.filter((e) => e.resourceType === 'PACKAGE').map((e) => e.resourceId);
  const pkgItems = pkgIds.length
    ? await db.select().from(schema.packageItems).where(inArray(schema.packageItems.productId, pkgIds))
    : [];
  return {
    entitlements: ents.map((e) => ({ resourceType: e.resourceType, resourceId: e.resourceId, startsAt: e.startsAt, expiresAt: e.expiresAt, revokedAt: e.revokedAt })),
    packageItems: pkgItems.map((p) => ({ productId: p.productId, itemType: p.itemType, itemId: p.itemId })),
  };
});

/** Kiểm tra quyền ở máy chủ – dùng chung cho trang, API, video, file tải (FR-ENT-02) */
export async function canAccess(userId: string | null | undefined, target: Target): Promise<AccessReason> {
  if (target.isFree) return 'FREE';
  if (!userId) return 'NONE';
  const ctx = await loadContext(userId);
  let coursesContainingSkill: string[] | undefined;
  if (target.type === 'SKILL') {
    const db = await getDb();
    const rows = await db.select({ courseId: schema.courseSkills.courseId }).from(schema.courseSkills)
      .innerJoin(schema.courses, eq(schema.courses.id, schema.courseSkills.courseId))
      .where(and(eq(schema.courseSkills.skillId, target.id), eq(schema.courses.includeSkills, true)));
    coursesContainingSkill = rows.map((r) => r.courseId);
  }
  return decideAccess(target, { ...ctx, coursesContainingSkill });
}

/** Các sản phẩm người dùng đã sở hữu trực tiếp (để chặn mua trùng) */
export async function ownedProductKeys(userId: string): Promise<Set<string>> {
  const ctx = await loadContext(userId);
  const now = new Date();
  const keys = new Set<string>();
  for (const e of ctx.entitlements) {
    if (e.revokedAt || (e.expiresAt && e.expiresAt < now)) continue;
    keys.add(`${e.resourceType}:${e.resourceId}`);
  }
  for (const p of ctx.packageItems) if (keys.has(`PACKAGE:${p.productId}`)) keys.add(`${p.itemType}:${p.itemId}`);
  return keys;
}
