import 'server-only';
import { getDb, transaction } from '@/shared/db/client';
import { commerceRepos, fulfillOrder } from '@/modules/commerce';
import { paymentRepository, paymentRepositoryFor } from '@/modules/payments';
import { makeBackofficeService } from './application/backoffice.service';
import { makeBackofficeRepository } from './infrastructure/backoffice.repository';

export const backofficeService = makeBackofficeService({
  repo: makeBackofficeRepository(getDb),
  payments: paymentRepository,
  uow: (fn) => transaction((tx) => {
    const db = () => Promise.resolve(tx);
    const c = commerceRepos(db);
    const p = paymentRepositoryFor(db);
    return fn({
      findOrderById: c.orders.findById,
      findOrderByCode: c.orders.findByCode,
      fulfill: (id, paid) => fulfillOrder(c, id, paid),
      setPartial: c.orders.setPartial,
      setNote: c.orders.setNote,
      findPayment: p.findById,
      resolvePayment: p.resolve,
    });
  }),
});
