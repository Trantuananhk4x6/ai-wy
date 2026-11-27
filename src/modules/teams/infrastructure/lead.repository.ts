import { and, desc, eq } from 'drizzle-orm';
import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { LeadRecord, LeadRepository } from '../application/ports';

type LeadRow = typeof S.organizationLeads.$inferSelect;

const toLead = (l: LeadRow): LeadRecord => ({
  id: l.id, companyName: l.companyName, contactName: l.contactName, email: l.email,
  phone: l.phone, seats: l.seats, note: l.note, locale: l.locale === 'en' ? 'en' : 'vi',
  status: l.status, createdAt: l.createdAt,
});

/** FR-B2B-05: form "Wyskil cho doanh nghiệp" → bảng organization_leads */
export function makeLeadRepository(db: DbProvider): LeadRepository {
  return {
    async create(input) {
      const [row] = await (await db()).insert(S.organizationLeads).values({
        companyName: input.companyName, contactName: input.contactName, email: input.email,
        phone: input.phone, seats: input.seats, note: input.note, locale: input.locale, status: 'NEW',
      }).returning({ id: S.organizationLeads.id });
      return row.id;
    },

    async findById(id) {
      const [l] = await (await db()).select().from(S.organizationLeads).where(eq(S.organizationLeads.id, id)).limit(1);
      return l ? toLead(l) : null;
    },

    async list(status, limit = 200) {
      const rows = await (await db()).select().from(S.organizationLeads)
        .where(status ? eq(S.organizationLeads.status, status) : undefined)
        .orderBy(desc(S.organizationLeads.createdAt)).limit(limit);
      return rows.map(toLead);
    },

    /** Cập nhật có điều kiện theo trạng thái cũ: hai admin bấm cùng lúc thì chỉ một người thắng */
    async setStatusIf(id, from, to) {
      const rows = await (await db()).update(S.organizationLeads).set({ status: to })
        .where(and(eq(S.organizationLeads.id, id), eq(S.organizationLeads.status, from)))
        .returning({ id: S.organizationLeads.id });
      return rows.length === 1;
    },
  };
}
