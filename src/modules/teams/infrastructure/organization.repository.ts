import { and, count, desc, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import { createId } from '@/shared/db/id';
import type { DbProvider } from '@/shared/db/client';
import { grantTarget } from '@/modules/commerce/domain/order';
import type { B2bOrderRow } from '../domain/reports';
import type { SeatPlan } from '../domain/seats';
import type {
  AuditWriter, B2bBillingReader, MemberAdminRow, MembershipRecord, OrganizationAdminRow,
  OrganizationRecord, OrganizationRepository, TeamProgressReader, TeamsTxRepos,
} from '../application/ports';

type OrgRow = typeof S.organizations.$inferSelect;
type MemberRow = typeof S.organizationMembers.$inferSelect;

const toOrg = (o: OrgRow): OrganizationRecord => ({
  id: o.id, name: o.name, taxCode: o.taxCode, address: o.address, invoiceEmail: o.invoiceEmail,
  contactPhone: o.contactPhone, ownerUserId: o.ownerUserId, seatsTotal: o.seatsTotal, status: o.status,
  note: o.note, createdAt: o.createdAt,
});

const toMember = (m: MemberRow): MembershipRecord => ({
  id: m.id, organizationId: m.organizationId, userId: m.userId, email: m.email, role: m.role,
  status: m.status, inviteExpiresAt: m.inviteExpiresAt, invitedAt: m.invitedAt,
  acceptedAt: m.acceptedAt, revokedAt: m.revokedAt,
});

/** Số ghế đã dùng = entitlements của tổ chức còn hiệu lực (KHÔNG có cột đếm) */
const seatsUsedWhere = (organizationId: string) =>
  and(eq(S.entitlements.organizationId, organizationId), isNull(S.entitlements.revokedAt));

export function makeOrganizationRepository(db: DbProvider): OrganizationRepository {
  return {
    async update(id, patch) {
      await (await db()).update(S.organizations).set({ ...patch, updatedAt: new Date() }).where(eq(S.organizations.id, id));
    },

    async findById(id) {
      const [o] = await (await db()).select().from(S.organizations).where(eq(S.organizations.id, id)).limit(1);
      return o ? toOrg(o) : null;
    },

    async existsByTaxCode(taxCode) {
      const [r] = await (await db()).select({ id: S.organizations.id }).from(S.organizations)
        .where(sql`lower(${S.organizations.taxCode}) = ${taxCode.trim().toLowerCase()}`).limit(1);
      return !!r;
    },

    /** 3 truy vấn cố định (tổ chức + ghế đã dùng + số thành viên), không lặp theo số tổ chức */
    async list(limit = 100) {
      const d = await db();
      const rows = await d.select({ o: S.organizations, ownerEmail: S.users.email }).from(S.organizations)
        .leftJoin(S.users, eq(S.users.id, S.organizations.ownerUserId))
        .orderBy(desc(S.organizations.createdAt)).limit(limit);
      if (!rows.length) return [];
      const ids = rows.map((r) => r.o.id);
      const [seats, members] = await Promise.all([
        d.select({ organizationId: S.entitlements.organizationId, n: count() }).from(S.entitlements)
          .where(and(inArray(S.entitlements.organizationId, ids), isNull(S.entitlements.revokedAt)))
          .groupBy(S.entitlements.organizationId),
        d.select({ organizationId: S.organizationMembers.organizationId, n: count() }).from(S.organizationMembers)
          .where(and(inArray(S.organizationMembers.organizationId, ids), ne(S.organizationMembers.status, 'REVOKED')))
          .groupBy(S.organizationMembers.organizationId),
      ]);
      const seatBy = new Map(seats.map((s) => [s.organizationId, Number(s.n)]));
      const memberBy = new Map(members.map((m) => [m.organizationId, Number(m.n)]));
      return rows.map<OrganizationAdminRow>(({ o, ownerEmail }) => ({
        ...toOrg(o),
        seatsUsed: seatBy.get(o.id) ?? 0,
        memberCount: memberBy.get(o.id) ?? 0,
        ownerEmail: ownerEmail ?? null,
      }));
    },

    async membership(organizationId, userId) {
      const [m] = await (await db()).select().from(S.organizationMembers)
        .where(and(eq(S.organizationMembers.organizationId, organizationId), eq(S.organizationMembers.userId, userId)))
        .limit(1);
      return m ? toMember(m) : null;
    },

    async myTeams(userId) {
      const d = await db();
      const rows = await d.select({ o: S.organizations, role: S.organizationMembers.role }).from(S.organizationMembers)
        .innerJoin(S.organizations, eq(S.organizations.id, S.organizationMembers.organizationId))
        .where(and(eq(S.organizationMembers.userId, userId), eq(S.organizationMembers.status, 'ACTIVE')));
      if (!rows.length) return [];
      const seats = await d.select({ organizationId: S.entitlements.organizationId, n: count() }).from(S.entitlements)
        .where(and(inArray(S.entitlements.organizationId, rows.map((r) => r.o.id)), isNull(S.entitlements.revokedAt)))
        .groupBy(S.entitlements.organizationId);
      const seatBy = new Map(seats.map((s) => [s.organizationId, Number(s.n)]));
      return rows.map((r) => ({ organization: toOrg(r.o), role: r.role, seatsUsed: seatBy.get(r.o.id) ?? 0 }));
    },

    async seatsUsed(organizationId) {
      const [r] = await (await db()).select({ n: count() }).from(S.entitlements).where(seatsUsedWhere(organizationId));
      return Number(r?.n ?? 0);
    },

    /** 2 truy vấn: thành viên (+tên) và tập người đang giữ ghế */
    async members(organizationId) {
      const d = await db();
      const [rows, seats] = await Promise.all([
        d.select({ m: S.organizationMembers, name: S.users.name }).from(S.organizationMembers)
          .leftJoin(S.users, eq(S.users.id, S.organizationMembers.userId))
          .where(eq(S.organizationMembers.organizationId, organizationId))
          .orderBy(desc(S.organizationMembers.invitedAt)),
        d.select({ userId: S.entitlements.userId }).from(S.entitlements).where(seatsUsedWhere(organizationId)),
      ]);
      const holders = new Set(seats.map((s) => s.userId));
      return rows.map<MemberAdminRow>(({ m, name }) => ({
        ...toMember(m), name: name ?? null, hasSeat: !!m.userId && holders.has(m.userId),
      }));
    },

    async userIdByEmail(email) {
      const [u] = await (await db()).select({ id: S.users.id }).from(S.users)
        .where(sql`lower(${S.users.email}) = ${email.trim().toLowerCase()}`).limit(1);
      return u?.id ?? null;
    },
  };
}

/** FR-B2B-03: tiến độ cả đội gom bằng `inArray`, 3 truy vấn cố định cho mọi số thành viên */
export function makeTeamProgressReader(db: DbProvider): TeamProgressReader {
  return {
    async activeMembers(organizationId) {
      const rows = await (await db()).select({
        memberId: S.organizationMembers.id, userId: S.organizationMembers.userId,
        role: S.organizationMembers.role, name: S.users.name,
      }).from(S.organizationMembers)
        .innerJoin(S.users, eq(S.users.id, S.organizationMembers.userId))
        .where(and(eq(S.organizationMembers.organizationId, organizationId), eq(S.organizationMembers.status, 'ACTIVE')));
      return rows.map((r) => ({ memberId: r.memberId, userId: r.userId!, role: r.role, name: r.name }));
    },

    async progressForUsers(userIds) {
      if (!userIds.length) return [];
      const rows = await (await db()).select({
        userId: S.lessonProgress.userId, lessonId: S.lessonProgress.lessonId,
        completedAt: S.lessonProgress.completedAt, updatedAt: S.lessonProgress.updatedAt,
        courseId: S.lessons.courseId,
      }).from(S.lessonProgress)
        .innerJoin(S.lessons, eq(S.lessons.id, S.lessonProgress.lessonId))
        .where(inArray(S.lessonProgress.userId, userIds));
      return rows;
    },

    async lessonsOfCourses(courseIds, locale) {
      if (!courseIds.length) return [];
      const lt = S.lessonTranslations;
      const ct = S.courseTranslations;
      const rows = await (await db()).select({
        lessonId: S.lessons.id, courseId: S.lessons.courseId, sortOrder: S.lessons.sortOrder,
        lessonTitle: lt.title, courseTitle: ct.title,
      }).from(S.lessons)
        .leftJoin(lt, and(eq(lt.lessonId, S.lessons.id), eq(lt.locale, locale)))
        .leftJoin(ct, and(eq(ct.courseId, S.lessons.courseId), eq(ct.locale, locale)))
        .where(inArray(S.lessons.courseId, courseIds));
      return rows.map((r) => ({
        lessonId: r.lessonId, courseId: r.courseId, sortOrder: r.sortOrder,
        lessonTitle: r.lessonTitle ?? `#${r.sortOrder}`,
        courseTitle: r.courseTitle ?? r.courseId,
      }));
    },
  };
}

/** FR-B2B-06: đơn mua ghế = orders có organization_id; thông tin hóa đơn ở orders.invoice_info */
export function makeB2bBillingReader(db: DbProvider): B2bBillingReader {
  return {
    async orders(organizationId, limit = 500) {
      const d = await db();
      const where = organizationId
        ? eq(S.orders.organizationId, organizationId)
        : isNotNull(S.orders.organizationId);
      const rows = await d.select({ o: S.orders, org: S.organizations }).from(S.orders)
        .innerJoin(S.organizations, eq(S.organizations.id, S.orders.organizationId))
        .where(where).orderBy(desc(S.orders.createdAt)).limit(limit);
      if (!rows.length) return [];
      const items = await d.select({ orderId: S.orderItems.orderId, name: S.orderItems.nameSnapshot })
        .from(S.orderItems).where(inArray(S.orderItems.orderId, rows.map((r) => r.o.id)));
      const itemsBy = new Map<string, string[]>();
      for (const i of items) {
        const list = itemsBy.get(i.orderId);
        if (list) list.push(i.name);
        else itemsBy.set(i.orderId, [i.name]);
      }
      return rows.map<B2bOrderRow>(({ o, org }) => ({
        orderId: o.id, code: o.code, organizationId: org.id, organizationName: org.name,
        taxCode: org.taxCode, invoiceEmail: org.invoiceEmail, status: o.status,
        totalVnd: o.totalVnd, paidVnd: o.paidVnd, createdAt: o.createdAt, paidAt: o.paidAt,
        invoiceInfo: o.invoiceInfo ?? null, items: itemsBy.get(o.id) ?? [],
      }));
    },
  };
}

export function makeAuditWriter(db: DbProvider): AuditWriter {
  return {
    async write(actorId, action, entity, entityId, data) {
      await (await db()).insert(S.auditLogs).values({ actorId, action, entity, entityId, data: data ?? null });
    },
  };
}

/**
 * Repository gắn với MỘT transaction (Unit of Work).
 * Mời / nhận lời mời / thu hồi ghế đều ghi nhiều bảng nên phải cùng commit.
 */
export function makeTeamsTxRepos(db: DbProvider): TeamsTxRepos {
  const member = async (where: ReturnType<typeof and>) => {
    const [m] = await (await db()).select().from(S.organizationMembers).where(where).limit(1);
    return m ? toMember(m) : null;
  };

  return {
    async createOrganization(i) {
      const d = await db();
      const [org] = await d.insert(S.organizations).values({
        name: i.name, taxCode: i.taxCode, address: i.address, invoiceEmail: i.invoiceEmail,
        contactPhone: i.contactPhone, ownerUserId: i.ownerUserId, seatsTotal: i.seatsTotal,
        status: 'ACTIVE', note: i.note, createdAt: i.now, updatedAt: i.now,
      }).returning();
      // Người quản trị thành OWNER/ACTIVE ngay; OWNER không chiếm ghế (ghế = entitlements)
      await d.insert(S.organizationMembers).values({
        organizationId: org.id, userId: i.ownerUserId, email: i.ownerEmail, role: 'OWNER',
        status: 'ACTIVE', invitedBy: i.ownerUserId, invitedAt: i.now, acceptedAt: i.now,
      });
      return org.id;
    },

    async findOrganization(id) {
      const [o] = await (await db()).select().from(S.organizations).where(eq(S.organizations.id, id)).limit(1);
      return o ? toOrg(o) : null;
    },

    membership: (organizationId, userId) =>
      member(and(eq(S.organizationMembers.organizationId, organizationId), eq(S.organizationMembers.userId, userId))),

    findMemberByEmail: (organizationId, email) =>
      member(and(eq(S.organizationMembers.organizationId, organizationId), eq(S.organizationMembers.email, email))),

    // luôn kèm organizationId → id của tổ chức khác không bao giờ khớp
    findMemberById: (organizationId, memberId) =>
      member(and(eq(S.organizationMembers.organizationId, organizationId), eq(S.organizationMembers.id, memberId))),

    findMemberByTokenHash: (tokenHash) => member(eq(S.organizationMembers.inviteTokenHash, tokenHash)),

    /** Mời trùng email → cập nhật dòng cũ theo unique (organization_id, email), không gây lỗi 500 */
    async upsertInvite(i) {
      const [row] = await (await db()).insert(S.organizationMembers).values({
        organizationId: i.organizationId, userId: null, email: i.email, role: i.role, status: 'INVITED',
        inviteTokenHash: i.tokenHash, inviteExpiresAt: i.expiresAt, invitedBy: i.invitedBy, invitedAt: i.now,
      }).onConflictDoUpdate({
        target: [S.organizationMembers.organizationId, S.organizationMembers.email],
        set: {
          role: i.role, status: 'INVITED', userId: null, inviteTokenHash: i.tokenHash,
          inviteExpiresAt: i.expiresAt, invitedBy: i.invitedBy, invitedAt: i.now,
          acceptedAt: null, revokedAt: null,
        },
      }).returning({ id: S.organizationMembers.id });
      return row.id;
    },

    /** Cập nhật có điều kiện: chỉ dòng đang INVITED mới đổi được → token dùng một lần */
    async activateMemberIfInvited(memberId, userId, at) {
      const rows = await (await db()).update(S.organizationMembers)
        .set({ status: 'ACTIVE', userId, acceptedAt: at, revokedAt: null, inviteTokenHash: null, inviteExpiresAt: null })
        .where(and(eq(S.organizationMembers.id, memberId), eq(S.organizationMembers.status, 'INVITED')))
        .returning({ id: S.organizationMembers.id });
      return rows.length === 1;
    },

    /**
     * Gói ghế của tổ chức.
     *
     * Ưu tiên `organizations.seat_product_id` nếu đã khai báo: suy từ "đơn B2B đã trả
     * gần nhất" sẽ cấp sai gói khi một tổ chức mua nhiều gói khác nhau (ví dụ mua Pro
     * đợt đầu rồi mua thêm một combo). Chưa khai báo → quay về cách suy cũ để các tổ
     * chức tạo trước khi có cột này vẫn chạy.
     */
    async seatPlans(organizationId) {
      const d = await db();
      const toPlan = (p: typeof S.products.$inferSelect): SeatPlan => {
        const t = grantTarget(p);
        return { productId: p.id, resourceType: t.type, resourceId: t.id, accessDays: p.accessDays };
      };

      const [declared] = await d.select({ p: S.products }).from(S.organizations)
        .innerJoin(S.products, eq(S.products.id, S.organizations.seatProductId))
        .where(eq(S.organizations.id, organizationId)).limit(1);
      if (declared) return [toPlan(declared.p)];

      const rows = await d.select({ p: S.products }).from(S.orders)
        .innerJoin(S.orderItems, eq(S.orderItems.orderId, S.orders.id))
        .innerJoin(S.products, eq(S.products.id, S.orderItems.productId))
        .where(and(eq(S.orders.organizationId, organizationId), eq(S.orders.status, 'PAID')))
        .orderBy(desc(S.orders.paidAt));
      return rows.map(({ p }) => toPlan(p));
    },

    /**
     * CHÈN CÓ ĐIỀU KIỆN – chống vượt ghế khi nhiều người nhận lời mời cùng lúc.
     * Dòng chỉ được chèn khi (số entitlements còn hiệu lực) < organizations.seats_total,
     * đánh giá ngay trong câu lệnh nên không có khoảng trống giữa "đọc" và "ghi".
     * Tổ chức không ACTIVE → vế phải là NULL → so sánh không đúng → 0 dòng.
     */
    async claimSeat({ organizationId, userId, plan, expiresAt, note, now }) {
      const d = await db();
      const res = await d.run(sql`
        insert into entitlements (id, user_id, resource_type, resource_id, source, organization_id, starts_at, expires_at, note)
        select ${createId()}, ${userId}, ${plan.resourceType}, ${plan.resourceId}, 'B2B', ${organizationId},
               ${now.getTime()}, ${expiresAt ? expiresAt.getTime() : null}, ${note}
        where (
          select count(*) from entitlements e
          where e.organization_id = ${organizationId} and e.revoked_at is null
        ) < (
          select o.seats_total from organizations o
          where o.id = ${organizationId} and o.status = 'ACTIVE'
        )
      `);
      return res.rowsAffected === 1;
    },

    /** Thu hồi ghế: thành viên REVOKED + entitlement revoked_at → ghế trống cấp lại được */
    async revokeSeat({ organizationId, memberId, userId, at, note }) {
      const d = await db();
      const rows = await d.update(S.organizationMembers)
        .set({ status: 'REVOKED', revokedAt: at, inviteTokenHash: null, inviteExpiresAt: null })
        .where(and(
          eq(S.organizationMembers.id, memberId),
          eq(S.organizationMembers.organizationId, organizationId),
          ne(S.organizationMembers.status, 'REVOKED'),
        ))
        .returning({ id: S.organizationMembers.id });
      if (!rows.length) return false;
      if (userId) {
        await d.update(S.entitlements).set({ revokedAt: at, note })
          .where(and(
            eq(S.entitlements.organizationId, organizationId),
            eq(S.entitlements.userId, userId),
            isNull(S.entitlements.revokedAt),
          ));
      }
      return true;
    },

    async seatsUsed(organizationId) {
      const [r] = await (await db()).select({ n: count() }).from(S.entitlements).where(seatsUsedWhere(organizationId));
      return Number(r?.n ?? 0);
    },
  };
}
