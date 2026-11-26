import { and, desc, eq } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { PaymentRepository } from '../application/ports';

export function makePaymentRepository(db: DbProvider): PaymentRepository & {
  listUnmatched(limit: number): Promise<(typeof S.payments.$inferSelect)[]>;
  findById(id: string): Promise<typeof S.payments.$inferSelect | null>;
  resolve(id: string, input: { orderId?: string; note: string }): Promise<void>;
} {
  return {
    async findEvent(provider, externalId) {
      const [e] = await (await db()).select().from(S.webhookEvents).where(and(eq(S.webhookEvents.provider, provider), eq(S.webhookEvents.externalId, externalId))).limit(1);
      return e ? { verdict: e.verdict } : null;
    },
    async recordEvent(provider, externalId, verdict) {
      await (await db()).insert(S.webhookEvents).values({ provider, externalId, verdict });
    },
    async savePayment(p) {
      await (await db()).insert(S.payments).values({
        orderId: p.orderId, providerTxnId: p.providerTxnId, amountVnd: p.amountVnd, code: p.code, accountNumber: p.accountNumber,
        referenceCode: p.referenceCode, content: p.content, transactionDate: p.transactionDate, matchStatus: p.matched ? 'MATCHED' : 'UNMATCHED', matchNote: p.note,
      }).onConflictDoNothing();
    },
    async listUnmatched(limit) {
      return (await db()).select().from(S.payments).where(eq(S.payments.matchStatus, 'UNMATCHED')).orderBy(desc(S.payments.createdAt)).limit(limit);
    },
    async findById(id) {
      const [p] = await (await db()).select().from(S.payments).where(eq(S.payments.id, id)).limit(1);
      return p ?? null;
    },
    async resolve(id, input) {
      await (await db()).update(S.payments).set({ matchStatus: 'RESOLVED', matchNote: input.note, ...(input.orderId ? { orderId: input.orderId } : {}) }).where(eq(S.payments.id, id));
    },
  };
}
