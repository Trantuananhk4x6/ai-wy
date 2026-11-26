// Composition root của module access: nối service với repository thật. Tầng trình bày chỉ import từ đây.
import 'server-only';
import { cache } from 'react';
import { getDb } from '@/shared/db/client';
import { makeAccessService } from './application/access.service';
import { makeEntitlementRepository } from './infrastructure/entitlement.repository';

const repo = makeEntitlementRepository(getDb);
// Gộp truy vấn trùng trong cùng một request (React cache)
const cachedRepo = { ...repo, listForUser: cache(repo.listForUser), packageItems: cache(repo.packageItems) };

export const accessService = makeAccessService(cachedRepo);
export type { AccessReason, Target } from './domain/access-rules';
