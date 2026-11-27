import { and, asc, count, desc, eq, gt, gte, inArray, isNull, or, sum } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import { slugify } from '@/shared/lib/format';
import type { AdminUserEntitlement, BackofficeRepository, SkillTextInput } from '../application/ports';

export function makeAdminTxHelper(db: DbProvider) {
  return {
    async refundOrder(orderId: string, note: string): Promise<boolean> {
      const d = await db();
      const updated = await d
        .update(S.orders)
        .set({ status: 'REFUNDED', note: `Hoàn tiền: ${note.trim()}` })
        .where(and(eq(S.orders.id, orderId), eq(S.orders.status, 'PAID')))
        .returning({ id: S.orders.id, code: S.orders.code });
      if (updated.length === 0) return false;
      const code = updated[0].code;
      const items = await d
        .select({ id: S.orderItems.id })
        .from(S.orderItems)
        .where(eq(S.orderItems.orderId, orderId));
      const itemIds = items.map((i) => i.id);
      if (itemIds.length > 0) {
        await d
          .update(S.entitlements)
          .set({ revokedAt: new Date(), note: `Hoàn tiền đơn ${code}` })
          .where(and(inArray(S.entitlements.orderItemId, itemIds), isNull(S.entitlements.revokedAt)));
      }
      return true;
    },
  };
}

export function makeBackofficeRepository(db: DbProvider): BackofficeRepository {
  return {
    async stats() {
      const d = await db();
      const since = (days: number) => new Date(Date.now() - days * 86_400_000);
      const revenue = async (days: number) => Number((await d.select({ v: sum(S.orders.totalVnd) }).from(S.orders).where(and(eq(S.orders.status, 'PAID'), gte(S.orders.paidAt, since(days)))))[0]?.v ?? 0);
      const [[{ n: pending }], [{ n: unmatched }], [{ n: users }], [{ n: subs }]] = await Promise.all([
        d.select({ n: count() }).from(S.orders).where(eq(S.orders.status, 'PENDING')),
        d.select({ n: count() }).from(S.payments).where(eq(S.payments.matchStatus, 'UNMATCHED')),
        d.select({ n: count() }).from(S.users),
        d.select({ n: count() }).from(S.subscribers),
      ]);
      const topSellers = await d.select({ name: S.orderItems.nameSnapshot, n: count() }).from(S.orderItems)
        .innerJoin(S.orders, eq(S.orders.id, S.orderItems.orderId)).where(eq(S.orders.status, 'PAID'))
        .groupBy(S.orderItems.nameSnapshot).orderBy(desc(count())).limit(5);
      return { revenue1: await revenue(1), revenue7: await revenue(7), revenue30: await revenue(30), pendingOrders: pending, unmatchedPayments: unmatched, users, subscribers: subs, topSellers };
    },

    async orders(status) {
      const d = await db();
      const q = d.select({ o: S.orders, email: S.users.email }).from(S.orders).innerJoin(S.users, eq(S.users.id, S.orders.userId));
      const rows = await (status ? q.where(eq(S.orders.status, status)) : q).orderBy(desc(S.orders.createdAt)).limit(200);
      const orderIds = rows.map(({ o }) => o.id);
      const grants = orderIds.length
        ? await d.select({ orderId: S.driveGrants.orderId, status: S.driveGrants.status }).from(S.driveGrants).where(inArray(S.driveGrants.orderId, orderIds))
        : [];
      const summaryByOrder = new Map<string, { total: number; granted: number; failed: number; skipped: number }>();
      for (const g of grants) {
        if (!g.orderId) continue;
        const cur = summaryByOrder.get(g.orderId) ?? { total: 0, granted: 0, failed: 0, skipped: 0 };
        cur.total += 1;
        if (g.status === 'GRANTED') cur.granted += 1;
        else if (g.status === 'FAILED') cur.failed += 1;
        else if (g.status === 'SKIPPED') cur.skipped += 1;
        summaryByOrder.set(g.orderId, cur);
      }
      return rows.map(({ o, email }) => ({
        id: o.id, code: o.code, email, status: o.status, totalVnd: o.totalVnd, paidVnd: o.paidVnd, createdAt: o.createdAt, note: o.note,
        driveSummary: summaryByOrder.get(o.id),
      }));
    },

    async skills() {
      const d = await db();
      const [skills, trs, products] = await Promise.all([
        d.select().from(S.skills).orderBy(desc(S.skills.updatedAt)),
        d.select({ skillId: S.skillTranslations.skillId, locale: S.skillTranslations.locale, title: S.skillTranslations.title }).from(S.skillTranslations),
        d.select().from(S.products).where(and(eq(S.products.type, 'SKILL'), eq(S.products.isActive, true))),
      ]);
      return skills.map((s) => {
        const tr = trs.filter((t) => t.skillId === s.id);
        return {
          id: s.id, titleVi: tr.find((t) => t.locale === 'vi')?.title ?? tr[0]?.title ?? null, locales: tr.map((t) => t.locale),
          accessMode: s.accessMode, status: s.status, copies: s.copies, price: products.find((p) => p.skillId === s.id)?.priceVnd ?? null,
        };
      });
    },

    async skillForEdit(id) {
      const d = await db();
      const [s] = await d.select().from(S.skills).where(eq(S.skills.id, id));
      if (!s) return null;
      const trs = await d.select().from(S.skillTranslations).where(eq(S.skillTranslations.skillId, id));
      const [p] = await d.select().from(S.products).where(and(eq(S.products.type, 'SKILL'), eq(S.products.skillId, id)));
      const texts: Partial<Record<'vi' | 'en', SkillTextInput>> = {};
      for (const t of trs) if (t.locale === 'vi' || t.locale === 'en') texts[t.locale] = t;
      return {
        id: s.id, categoryId: s.categoryId, level: s.level, estMinutes: s.estMinutes, accessMode: s.accessMode, isProLibrary: s.isProLibrary,
        aiTools: s.aiTools, goals: s.goals ?? [], status: s.status, videoId: s.videoId, teaserId: s.teaserId,
        driveFileId: s.driveFileId, driveUrl: s.driveUrl, driveFileName: s.driveFileName,
        priceVnd: p?.priceVnd ?? 0, texts,
      };
    },

    async categories() {
      return (await db()).select({ id: S.categories.id, name: S.categoryTranslations.name }).from(S.categories)
        .innerJoin(S.categoryTranslations, and(eq(S.categoryTranslations.categoryId, S.categories.id), eq(S.categoryTranslations.locale, 'vi'))).orderBy(asc(S.categories.sortOrder));
    },

    async saveSkill(input) {
      const d = await db();
      return d.transaction(async (tx) => {
        const base = {
          categoryId: input.categoryId, level: input.level, estMinutes: input.estMinutes, accessMode: input.accessMode, isProLibrary: input.isProLibrary,
          aiTools: input.aiTools, goals: input.goals, status: input.status, videoId: input.videoId, teaserId: input.teaserId,
          driveFileId: input.driveFileId, driveUrl: input.driveUrl, driveFileName: input.driveFileName, updatedAt: new Date(),
        };
        let skillId = input.id;
        if (skillId) {
          const [old] = await tx.select().from(S.skills).where(eq(S.skills.id, skillId));
          await tx.update(S.skills).set({ ...base, version: (old?.version ?? 1) + 1 }).where(eq(S.skills.id, skillId));
        } else {
          skillId = (await tx.insert(S.skills).values(base).returning())[0].id;
        }
        for (const loc of ['vi', 'en'] as const) {
          const t = input.texts[loc];
          if (!t?.title) continue; // chưa dịch → chỉ xuất bản ngôn ngữ đã có (FR-I18N-08)
          const values = { ...t, slug: slugify(t.slug || t.title) };
          const [existing] = await tx.select().from(S.skillTranslations).where(and(eq(S.skillTranslations.skillId, skillId), eq(S.skillTranslations.locale, loc)));
          if (existing) await tx.update(S.skillTranslations).set(values).where(eq(S.skillTranslations.id, existing.id));
          else await tx.insert(S.skillTranslations).values({ ...values, skillId, locale: loc });
        }
        const [product] = await tx.select().from(S.products).where(and(eq(S.products.type, 'SKILL'), eq(S.products.skillId, skillId)));
        if (input.accessMode !== 'FREE' && input.priceVnd > 0) {
          if (product) await tx.update(S.products).set({ priceVnd: input.priceVnd, isActive: true }).where(eq(S.products.id, product.id));
          else {
            const [p] = await tx.insert(S.products).values({ type: 'SKILL', skillId, priceVnd: input.priceVnd }).returning();
            for (const loc of ['vi', 'en'] as const) {
              const t = input.texts[loc];
              if (t?.title) await tx.insert(S.productTranslations).values({ productId: p.id, locale: loc, name: `Skill: ${t.title}`, slug: `skill-${slugify(t.title)}-${p.id.slice(-4)}`, description: t.summary });
            }
          }
        } else if (product) await tx.update(S.products).set({ isActive: false }).where(eq(S.products.id, product.id));
        return skillId;
      });
    },

    async users(limit = 200) {
      const d = await db();
      const userRows = await d.select().from(S.users).orderBy(desc(S.users.createdAt)).limit(limit);
      const userIds = userRows.map((u) => u.id);
      const now = new Date();
      const ents = userIds.length
        ? await d
            .select({
              id: S.entitlements.id,
              userId: S.entitlements.userId,
              resourceType: S.entitlements.resourceType,
              resourceId: S.entitlements.resourceId,
              expiresAt: S.entitlements.expiresAt,
              source: S.entitlements.source,
              note: S.entitlements.note,
            })
            .from(S.entitlements)
            .where(
              and(
                inArray(S.entitlements.userId, userIds),
                isNull(S.entitlements.revokedAt),
                or(isNull(S.entitlements.expiresAt), gt(S.entitlements.expiresAt, now)),
              ),
            )
            .orderBy(desc(S.entitlements.startsAt))
        : [];
      const entsByUser = new Map<string, AdminUserEntitlement[]>();
      for (const e of ents) {
        const list = entsByUser.get(e.userId) ?? [];
        list.push({
          id: e.id,
          resourceType: e.resourceType,
          resourceId: e.resourceId,
          expiresAt: e.expiresAt,
          source: e.source,
          note: e.note,
        });
        entsByUser.set(e.userId, list);
      }
      return userRows.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        profession: u.profession,
        createdAt: u.createdAt,
        activeEntitlements: entsByUser.get(u.id) ?? [],
      }));
    },

    async updateUserRole(userId, role) {
      await (await db()).update(S.users).set({ role }).where(eq(S.users.id, userId));
    },

    async grantEntitlement(input) {
      const [row] = await (await db())
        .insert(S.entitlements)
        .values({
          userId: input.userId,
          resourceType: input.resourceType,
          resourceId: input.resourceId,
          source: 'GRANT',
          expiresAt: input.expiresAt,
          note: input.note.trim(),
        })
        .returning({ id: S.entitlements.id });
      return row.id;
    },

    async revokeEntitlement(entitlementId, note) {
      await (await db())
        .update(S.entitlements)
        .set({ revokedAt: new Date(), note: note.trim() || 'Thu hồi thủ công' })
        .where(and(eq(S.entitlements.id, entitlementId), isNull(S.entitlements.revokedAt)));
    },

    async auditLogs(limit = 200) {
      const d = await db();
      return d
        .select({
          id: S.auditLogs.id,
          actorEmail: S.users.email,
          action: S.auditLogs.action,
          entity: S.auditLogs.entity,
          entityId: S.auditLogs.entityId,
          data: S.auditLogs.data,
          at: S.auditLogs.at,
        })
        .from(S.auditLogs)
        .leftJoin(S.users, eq(S.users.id, S.auditLogs.actorId))
        .orderBy(desc(S.auditLogs.at))
        .limit(limit);
    },

    async audit(actorId, action, entity, entityId, data) {
      await (await db()).insert(S.auditLogs).values({ actorId, action, entity, entityId, data: (data ?? null) as object });
    },
  };
}
