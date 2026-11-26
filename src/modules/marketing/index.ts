import 'server-only';
import { getDb } from '@/shared/db/client';
import { makeMarketingService } from './application/marketing.service';
import { makeMarketingRepository } from './infrastructure/marketing.repository';

export const marketingService = makeMarketingService(makeMarketingRepository(getDb));
