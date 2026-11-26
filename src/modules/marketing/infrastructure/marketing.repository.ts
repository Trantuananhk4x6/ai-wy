import * as S from '@/shared/db/schema';
import type { DbProvider } from '@/shared/db/client';
import type { MarketingRepository } from '../application/ports';

export function makeMarketingRepository(db: DbProvider): MarketingRepository {
  return {
    async subscribe(email, locale, source) {
      await (await db()).insert(S.subscribers).values({ email, locale, source }).onConflictDoNothing();
    },
    async logToolUsage(toolId, result) {
      await (await db()).insert(S.toolUsages).values({ toolId, result });
    },
  };
}
