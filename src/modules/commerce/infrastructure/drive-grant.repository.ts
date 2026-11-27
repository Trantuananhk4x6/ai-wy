import { and, desc, eq, inArray, isNotNull, lt } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import { buildDriveUrl } from '../domain/drive';
import type { DriveGrantRepository, OrderDriveAsset } from '../application/drive-delivery.service';

function pickTitle(
  rows: Array<{ id: string; locale: string; title: string }>,
  id: string,
  locale: string,
  fallback: string,
): string {
  const exact = rows.find((r) => r.id === id && r.locale === locale);
  if (exact) return exact.title;
  const vi = rows.find((r) => r.id === id && r.locale === 'vi');
  if (vi) return vi.title;
  return fallback;
}

export function makeDriveGrantRepository(db: DbProvider): DriveGrantRepository {
  return {
    async assetsForOrder(orderId) {
      const d = await db();
      const [orderRow] = await d
        .select({ id: S.orders.id, userId: S.orders.userId, locale: S.orders.locale, email: S.users.email })
        .from(S.orders)
        .innerJoin(S.users, eq(S.users.id, S.orders.userId))
        .where(eq(S.orders.id, orderId))
        .limit(1);
      if (!orderRow) return null;

      const items = await d
        .select({ i: S.orderItems, p: S.products })
        .from(S.orderItems)
        .innerJoin(S.products, eq(S.products.id, S.orderItems.productId))
        .where(eq(S.orderItems.orderId, orderId));

      const skillIds = new Set<string>();
      const courseIds = new Set<string>();
      const resourceIds = new Set<string>();
      const comboProductIds = new Set<string>();
      const fallbackNames = new Map<string, string>();
      let hasMembership = false;

      for (const { i, p } of items) {
        if (p.type === 'SKILL' && p.skillId) {
          skillIds.add(p.skillId);
          fallbackNames.set(`SKILL:${p.skillId}`, i.nameSnapshot);
        } else if (p.type === 'COURSE' && p.courseId) {
          courseIds.add(p.courseId);
          fallbackNames.set(`COURSE:${p.courseId}`, i.nameSnapshot);
        } else if (p.type === 'RESOURCE' && p.resourceId) {
          resourceIds.add(p.resourceId);
          fallbackNames.set(`RESOURCE:${p.resourceId}`, i.nameSnapshot);
        } else if (p.type === 'COMBO') {
          comboProductIds.add(p.id);
        } else if (p.type === 'MEMBERSHIP') {
          hasMembership = true;
        }
      }

      if (comboProductIds.size > 0) {
        const pkgRows = await d
          .select()
          .from(S.packageItems)
          .where(inArray(S.packageItems.productId, [...comboProductIds]));
        for (const pkg of pkgRows) {
          if (pkg.itemType === 'SKILL') skillIds.add(pkg.itemId);
          else if (pkg.itemType === 'COURSE') courseIds.add(pkg.itemId);
          else if (pkg.itemType === 'RESOURCE') resourceIds.add(pkg.itemId);
        }
      }

      if (hasMembership) {
        const [proSkills, proCourses, proResources] = await Promise.all([
          d.select({ id: S.skills.id }).from(S.skills).where(and(eq(S.skills.status, 'PUBLISHED'), eq(S.skills.isProLibrary, true), isNotNull(S.skills.driveFileId))),
          d.select({ id: S.courses.id }).from(S.courses).where(and(eq(S.courses.status, 'PUBLISHED'), eq(S.courses.isProLibrary, true), isNotNull(S.courses.driveFileId))),
          d.select({ id: S.resources.id }).from(S.resources).where(and(eq(S.resources.status, 'PUBLISHED'), eq(S.resources.isProLibrary, true), isNotNull(S.resources.driveFileId))),
        ]);
        for (const s of proSkills) skillIds.add(s.id);
        for (const c of proCourses) courseIds.add(c.id);
        for (const r of proResources) resourceIds.add(r.id);
      }

      const locales = orderRow.locale === 'vi' ? ['vi'] : [orderRow.locale, 'vi'];
      const assets: OrderDriveAsset[] = [];

      if (courseIds.size > 0) {
        const courseList = await d.select().from(S.courses).where(inArray(S.courses.id, [...courseIds]));
        const includeSkillCourseIds = courseList.filter((c) => c.includeSkills).map((c) => c.id);
        if (includeSkillCourseIds.length > 0) {
          const csRows = await d
            .select({ skillId: S.courseSkills.skillId })
            .from(S.courseSkills)
            .where(inArray(S.courseSkills.courseId, includeSkillCourseIds));
          for (const cs of csRows) skillIds.add(cs.skillId);
        }

        const withDrive = courseList.filter((c) => Boolean(c.driveFileId?.trim()));
        if (withDrive.length > 0) {
          const trs = await d
            .select({ id: S.courseTranslations.courseId, locale: S.courseTranslations.locale, title: S.courseTranslations.title })
            .from(S.courseTranslations)
            .where(and(inArray(S.courseTranslations.courseId, withDrive.map((c) => c.id)), inArray(S.courseTranslations.locale, locales)));
          for (const c of withDrive) {
            const fileId = c.driveFileId!.trim();
            assets.push({
              resourceType: 'COURSE',
              resourceId: c.id,
              resourceTitle: pickTitle(trs, c.id, orderRow.locale, fallbackNames.get(`COURSE:${c.id}`) ?? 'Course'),
              driveFileId: fileId,
              driveUrl: buildDriveUrl(fileId, c.driveUrl),
              driveFileName: c.driveFileName ?? null,
            });
          }
        }
      }

      if (skillIds.size > 0) {
        const skillList = await d
          .select()
          .from(S.skills)
          .where(and(inArray(S.skills.id, [...skillIds]), isNotNull(S.skills.driveFileId)));
        const withDrive = skillList.filter((s) => Boolean(s.driveFileId?.trim()));
        if (withDrive.length > 0) {
          const trs = await d
            .select({ id: S.skillTranslations.skillId, locale: S.skillTranslations.locale, title: S.skillTranslations.title })
            .from(S.skillTranslations)
            .where(and(inArray(S.skillTranslations.skillId, withDrive.map((s) => s.id)), inArray(S.skillTranslations.locale, locales)));
          for (const s of withDrive) {
            const fileId = s.driveFileId!.trim();
            assets.push({
              resourceType: 'SKILL',
              resourceId: s.id,
              resourceTitle: pickTitle(trs, s.id, orderRow.locale, fallbackNames.get(`SKILL:${s.id}`) ?? 'Skill'),
              driveFileId: fileId,
              driveUrl: buildDriveUrl(fileId, s.driveUrl),
              driveFileName: s.driveFileName ?? null,
            });
          }
        }
      }

      if (resourceIds.size > 0) {
        const resourceList = await d
          .select()
          .from(S.resources)
          .where(and(inArray(S.resources.id, [...resourceIds]), isNotNull(S.resources.driveFileId)));
        const withDrive = resourceList.filter((r) => Boolean(r.driveFileId?.trim()));
        if (withDrive.length > 0) {
          const trs = await d
            .select({ id: S.resourceTranslations.resourceId, locale: S.resourceTranslations.locale, title: S.resourceTranslations.title })
            .from(S.resourceTranslations)
            .where(and(inArray(S.resourceTranslations.resourceId, withDrive.map((r) => r.id)), inArray(S.resourceTranslations.locale, locales)));
          for (const r of withDrive) {
            const fileId = r.driveFileId!.trim();
            assets.push({
              resourceType: 'RESOURCE',
              resourceId: r.id,
              resourceTitle: pickTitle(trs, r.id, orderRow.locale, fallbackNames.get(`RESOURCE:${r.id}`) ?? 'Resource'),
              driveFileId: fileId,
              driveUrl: buildDriveUrl(fileId, r.driveUrl),
              driveFileName: r.driveFileName ?? null,
            });
          }
        }
      }

      return { orderId: orderRow.id, userId: orderRow.userId, email: orderRow.email, assets };
    },

    async findByUserAndFile(userId, driveFileId) {
      const [row] = await (await db())
        .select()
        .from(S.driveGrants)
        .where(and(eq(S.driveGrants.userId, userId), eq(S.driveGrants.driveFileId, driveFileId)))
        .limit(1);
      return row ?? null;
    },

    async upsertGrant(input) {
      const now = new Date();
      const [row] = await (await db())
        .insert(S.driveGrants)
        .values({ ...input, updatedAt: now })
        .onConflictDoUpdate({
          target: [S.driveGrants.userId, S.driveGrants.driveFileId],
          set: {
            orderId: input.orderId,
            email: input.email,
            resourceType: input.resourceType,
            resourceId: input.resourceId,
            resourceTitle: input.resourceTitle,
            driveUrl: input.driveUrl,
            driveFileName: input.driveFileName,
            permissionId: input.permissionId,
            status: input.status,
            error: input.error,
            attempts: input.attempts,
            grantedAt: input.grantedAt,
            updatedAt: now,
          },
        })
        .returning();
      return row;
    },

    async listRetryable(limit) {
      return (await db())
        .select()
        .from(S.driveGrants)
        .where(and(inArray(S.driveGrants.status, ['FAILED', 'PENDING']), lt(S.driveGrants.attempts, 5)))
        .orderBy(S.driveGrants.updatedAt)
        .limit(limit);
    },

    async listForUser(userId) {
      return (await db())
        .select()
        .from(S.driveGrants)
        .where(eq(S.driveGrants.userId, userId))
        .orderBy(desc(S.driveGrants.createdAt));
    },

    async listForOrder(orderId) {
      return (await db())
        .select()
        .from(S.driveGrants)
        .where(eq(S.driveGrants.orderId, orderId))
        .orderBy(desc(S.driveGrants.createdAt));
    },
  };
}
