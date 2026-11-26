import { z } from 'zod';
import { DomainError } from '@/shared/lib/errors';
import type { MarketingRepository } from './ports';

export function makeMarketingService(repo: MarketingRepository) {
  return {
    async subscribe(emailRaw: string, locale: string, source = 'footer') {
      const email = emailRaw.trim().toLowerCase();
      if (!z.email().safeParse(email).success) throw new DomainError('invalid');
      await repo.subscribe(email, locale, source);
    },
    async logToolUsage(toolId: string, result: string) {
      if (!/^[a-z-]{2,30}$/.test(toolId)) return;
      await repo.logToolUsage(toolId, result.slice(0, 40));
    },
  };
}
