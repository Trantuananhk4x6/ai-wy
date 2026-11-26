import 'server-only';
import { getDb } from '@/shared/db/client';
import { accessService } from '@/modules/access';
import { catalogService } from '@/modules/catalog';
import { makeLearningService } from './application/learning.service';
import { makeProgressRepository } from './infrastructure/progress.repository';

export const learningService = makeLearningService({ courses: catalogService, progress: makeProgressRepository(getDb), access: accessService });
