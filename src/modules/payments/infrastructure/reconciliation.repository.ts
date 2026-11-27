import { desc, eq, isNotNull } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { ReconciliationRunRepository } from '../application/ports';

export type ReconciliationRunRow = typeof S.reconciliationRuns.$inferSelect;

/** Lịch sử các lần đối soát (FR-COM-14): mỗi lần chạy đúng một dòng */
export function makeReconciliationRunRepository(db: DbProvider): ReconciliationRunRepository & {
  recent(limit?: number): Promise<ReconciliationRunRow[]>;
} {
  return {
    async lastCursor() {
      const [row] = await (await db())
        .select({ toCursor: S.reconciliationRuns.toCursor })
        .from(S.reconciliationRuns)
        .where(isNotNull(S.reconciliationRuns.toCursor))
        .orderBy(desc(S.reconciliationRuns.startedAt))
        .limit(1);
      return row?.toCursor ?? null;
    },

    async start(fromCursor) {
      const [row] = await (await db())
        .insert(S.reconciliationRuns)
        .values({ status: 'RUNNING', fromCursor })
        .returning({ id: S.reconciliationRuns.id });
      return row.id;
    },

    async finish(runId, r) {
      await (await db())
        .update(S.reconciliationRuns)
        .set({
          status: r.status, toCursor: r.toCursor, fetched: r.fetched, inserted: r.inserted,
          matched: r.matched, unmatched: r.unmatched, error: r.error, finishedAt: new Date(),
        })
        .where(eq(S.reconciliationRuns.id, runId));
    },

    async recent(limit = 50) {
      return (await db())
        .select()
        .from(S.reconciliationRuns)
        .orderBy(desc(S.reconciliationRuns.startedAt))
        .limit(limit);
    },
  };
}
