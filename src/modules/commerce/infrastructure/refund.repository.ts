import { and, count, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DB, DbProvider } from '@/shared/db/client';
import type { RefundStatus } from '../domain/refund';
import type { AuditWriter, RefundRepository, RefundRequestRecord, RefundUsageReader } from '../application/ports';

/** Cột được phép rời repository – KHÔNG có `bank_account_enc` */
const COLUMNS = {
  id: S.refundRequests.id,
  orderId: S.refundRequests.orderId,
  orderCode: S.orders.code,
  userId: S.refundRequests.userId,
  status: S.refundRequests.status,
  reason: S.refundRequests.reason,
  reasonDetail: S.refundRequests.reasonDetail,
  requestedVnd: S.refundRequests.requestedVnd,
  approvedVnd: S.refundRequests.approvedVnd,
  bankAccountLast4: S.refundRequests.bankAccountLast4,
  bankName: S.refundRequests.bankName,
  hasBankAccount: sql<number>`(${S.refundRequests.bankAccountEnc} is not null)`,
  eligibility: S.refundRequests.eligibility,
  reviewedBy: S.refundRequests.reviewedBy,
  reviewedAt: S.refundRequests.reviewedAt,
  reviewNote: S.refundRequests.reviewNote,
  refundedAt: S.refundRequests.refundedAt,
  refundTxnRef: S.refundRequests.refundTxnRef,
  createdAt: S.refundRequests.createdAt,
  updatedAt: S.refundRequests.updatedAt,
};

type Row = { [K in keyof typeof COLUMNS]: K extends 'hasBankAccount' ? number : RefundRequestRecord[Extract<K, keyof RefundRequestRecord>] };

const toRecord = (r: Row): RefundRequestRecord => ({ ...r, hasBankAccount: Boolean(r.hasBankAccount) });

const OPEN_STATUSES: RefundStatus[] = ['REQUESTED', 'REVIEWING', 'APPROVED'];

export function makeRefundRepository(db: DbProvider): RefundRepository {
  /** Yêu cầu + mã đơn (join orders), không bao giờ kèm `bank_account_enc` */
  const base = (d: DB) => d.select(COLUMNS).from(S.refundRequests).innerJoin(S.orders, eq(S.orders.id, S.refundRequests.orderId));

  const repo: RefundRepository = {
    async create(input) {
      const [row] = await (await db()).insert(S.refundRequests).values({
        orderId: input.orderId, userId: input.userId, reason: input.reason, reasonDetail: input.reasonDetail,
        requestedVnd: input.requestedVnd, bankAccountEnc: input.bankAccountEnc, bankAccountLast4: input.bankAccountLast4,
        bankName: input.bankName, eligibility: input.eligibility, status: 'REQUESTED',
      }).returning({ id: S.refundRequests.id });
      return (await repo.findById(row.id))!;
    },

    async findById(id) {
      const [row] = await base(await db()).where(eq(S.refundRequests.id, id)).limit(1);
      return row ? toRecord(row as Row) : null;
    },

    async openForOrder(orderId) {
      const [row] = await base(await db())
        .where(and(eq(S.refundRequests.orderId, orderId), inArray(S.refundRequests.status, OPEN_STATUSES)))
        .orderBy(desc(S.refundRequests.createdAt))
        .limit(1);
      return row ? toRecord(row as Row) : null;
    },

    async listForUser(userId, limit = 20) {
      const rows = await base(await db())
        .where(eq(S.refundRequests.userId, userId))
        .orderBy(desc(S.refundRequests.createdAt))
        .limit(limit);
      return rows.map((r) => toRecord(r as Row));
    },

    async listByStatus(status, limit = 200) {
      const rows = await base(await db())
        .where(status ? eq(S.refundRequests.status, status) : undefined)
        .orderBy(desc(S.refundRequests.createdAt))
        .limit(limit);
      return rows.map((r) => toRecord(r as Row));
    },

    async transition(id, from, patch) {
      const now = new Date();
      const [row] = await (await db()).update(S.refundRequests).set({
        status: patch.status,
        updatedAt: now,
        ...(patch.reviewedBy !== undefined ? { reviewedBy: patch.reviewedBy, reviewedAt: now } : {}),
        ...(patch.reviewNote !== undefined ? { reviewNote: patch.reviewNote } : {}),
        ...(patch.approvedVnd !== undefined ? { approvedVnd: patch.approvedVnd } : {}),
        ...(patch.refundTxnRef !== undefined ? { refundTxnRef: patch.refundTxnRef } : {}),
        ...(patch.refundedAt !== undefined ? { refundedAt: patch.refundedAt } : {}),
        // Hết việc với số tài khoản nhận lại → xóa hẳn (UC-16)
        ...(patch.clearBankAccount ? { bankAccountEnc: null } : {}),
      })
        // Cập nhật có điều kiện: hai người cùng xử lý thì chỉ một người thắng
        .where(and(eq(S.refundRequests.id, id), eq(S.refundRequests.status, from)))
        .returning({ id: S.refundRequests.id });
      return row ? repo.findById(row.id) : null;
    },

    async bankAccountCipher(id) {
      const [row] = await (await db())
        .select({ enc: S.refundRequests.bankAccountEnc })
        .from(S.refundRequests)
        .where(eq(S.refundRequests.id, id))
        .limit(1);
      return row?.enc ?? null;
    },
  };
  return repo;
}

/**
 * Đơn → REFUNDED + thu hồi entitlement của mọi dòng trong đơn.
 * Dùng bên trong `RefundUow` để đổi trạng thái và thu hồi quyền cùng commit.
 */
export function makeRefundOrderWriter(db: DbProvider) {
  return async function refundOrder(orderId: string, note: string): Promise<boolean> {
    const d = await db();
    const updated = await d.update(S.orders)
      .set({ status: 'REFUNDED', note: `Hoàn tiền: ${note.trim()}` })
      .where(and(eq(S.orders.id, orderId), eq(S.orders.status, 'PAID')))
      .returning({ code: S.orders.code });
    if (updated.length === 0) return false;

    const items = await d.select({ id: S.orderItems.id }).from(S.orderItems).where(eq(S.orderItems.orderId, orderId));
    if (items.length > 0) {
      await d.update(S.entitlements)
        .set({ revokedAt: new Date(), note: `Hoàn tiền đơn ${updated[0].code}` })
        .where(and(inArray(S.entitlements.orderItemId, items.map((i) => i.id)), isNull(S.entitlements.revokedAt)));
    }
    return true;
  };
}

/**
 * Đếm mức tiêu thụ nội dung của một đơn (UC-16):
 * - bài học: khóa học mua lẻ + khóa trong combo (+ toàn bộ khóa thư viện Pro nếu đơn có Pro);
 * - đã tải file: có bản `drive_grants` GRANTED thuộc đơn này.
 */
export function makeRefundUsageReader(db: DbProvider): RefundUsageReader {
  return {
    async usageForOrder(orderId) {
      const d = await db();
      const [order] = await d.select({ userId: S.orders.userId }).from(S.orders).where(eq(S.orders.id, orderId)).limit(1);
      if (!order) return { lessonsDone: 0, lessonsTotal: 0, hasDownloaded: false };

      const items = await d.select({ p: S.products }).from(S.orderItems)
        .innerJoin(S.products, eq(S.products.id, S.orderItems.productId))
        .where(eq(S.orderItems.orderId, orderId));

      const courseIds = new Set<string>();
      const comboIds = new Set<string>();
      let hasMembership = false;
      for (const { p } of items) {
        if (p.type === 'COURSE' && p.courseId) courseIds.add(p.courseId);
        else if (p.type === 'COMBO') comboIds.add(p.id);
        else if (p.type === 'MEMBERSHIP') hasMembership = true;
      }
      if (comboIds.size > 0) {
        const pkg = await d.select({ itemType: S.packageItems.itemType, itemId: S.packageItems.itemId })
          .from(S.packageItems).where(inArray(S.packageItems.productId, [...comboIds]));
        for (const i of pkg) if (i.itemType === 'COURSE') courseIds.add(i.itemId);
      }
      if (hasMembership) {
        const pro = await d.select({ id: S.courses.id }).from(S.courses)
          .where(and(eq(S.courses.status, 'PUBLISHED'), eq(S.courses.isProLibrary, true)));
        for (const c of pro) courseIds.add(c.id);
      }

      const [grant] = await d.select({ id: S.driveGrants.id }).from(S.driveGrants)
        .where(and(eq(S.driveGrants.orderId, orderId), eq(S.driveGrants.status, 'GRANTED'))).limit(1);
      const hasDownloaded = Boolean(grant);

      if (courseIds.size === 0) return { lessonsDone: 0, lessonsTotal: 0, hasDownloaded };

      const ids = [...courseIds];
      // Hai truy vấn gom sẵn, không lặp theo từng bài học (mỗi truy vấn là một lượt gọi mạng tới Turso)
      const [[total], [done]] = await Promise.all([
        d.select({ n: count() }).from(S.lessons).where(inArray(S.lessons.courseId, ids)),
        d.select({ n: count() }).from(S.lessonProgress)
          .innerJoin(S.lessons, eq(S.lessons.id, S.lessonProgress.lessonId))
          .where(and(eq(S.lessonProgress.userId, order.userId), isNotNull(S.lessonProgress.completedAt), inArray(S.lessons.courseId, ids))),
      ]);
      return { lessonsDone: done?.n ?? 0, lessonsTotal: total?.n ?? 0, hasDownloaded };
    },
  };
}

export function makeAuditWriter(db: DbProvider): AuditWriter {
  return {
    async write(actorId, action, entity, entityId, data) {
      await (await db()).insert(S.auditLogs).values({ actorId, action, entity, entityId, data: (data ?? null) as object });
    },
  };
}
