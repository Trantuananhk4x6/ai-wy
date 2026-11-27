import 'server-only';
import { getDb, transaction } from '@/shared/db/client';
import { commerceRepos, driveDeliveryService, fulfillOrder, orderEvents } from '@/modules/commerce';
import { paymentRepository, paymentRepositoryFor } from '@/modules/payments';
import { makeBackofficeService } from './application/backoffice.service';
import { makeAdminTxHelper, makeBackofficeRepository } from './infrastructure/backoffice.repository';
import { makeContentAdminService } from './application/content.service';
import { makeContentRepository } from './infrastructure/content.repository';

const repo = makeBackofficeRepository(getDb);

export const backofficeService = makeBackofficeService({
  repo,
  payments: paymentRepository,
  onPaid: orderEvents.paid,
  onRetryDrive: (id) => driveDeliveryService.deliverForOrder(id),
  uow: (fn) => transaction((tx) => {
    const db = () => Promise.resolve(tx);
    const c = commerceRepos(db);
    const p = paymentRepositoryFor(db);
    const adminTx = makeAdminTxHelper(db);
    return fn({
      findOrderById: c.orders.findById,
      findOrderByCode: c.orders.findByCode,
      fulfill: (id, paid) => fulfillOrder(c, id, paid),
      refundOrder: adminTx.refundOrder,
      setPartial: c.orders.setPartial,
      setNote: c.orders.setNote,
      findPayment: p.findById,
      resolvePayment: p.resolve,
    });
  }),
});

export const contentAdmin = makeContentAdminService({ content: makeContentRepository(getDb), audit: repo.audit });
