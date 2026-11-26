import 'server-only';
import { getDb } from '@/shared/db/client';
import { accessService } from '@/modules/access';
import { makeCatalogService } from './application/catalog.service';
import { makeCatalogRepository } from './infrastructure/catalog.repository';

export const catalogService = makeCatalogService(makeCatalogRepository(getDb), accessService);
export type * from './domain/types';
