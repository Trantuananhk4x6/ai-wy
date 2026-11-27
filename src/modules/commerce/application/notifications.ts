import { membershipReminderEmail, orderPaidEmail, orderPlacedEmail } from '../domain/emails';
import type { DriveDeliverer, MailSender, MembershipReader, NotificationLog, OrderEvents, OrderMailReader, OrderRepository } from './ports';

type Urls = { checkout: (locale: string, code: string) => string; library: (locale: string) => string; pricing: (locale: string) => string };

/** Sự kiện đơn hàng → cấp quyền Google Drive + gửi email. Idempotent để không gửi trùng khi webhook gửi lại */
/**
 * `onPaid` là các việc phụ chạy sau khi đơn thành PAID (ví dụ trả thưởng giới thiệu).
 * Nhận qua port để commerce không phải biết module nào đang móc vào; mỗi hook được
 * bọc riêng nên một hook lỗi không chặn hook khác và không làm hỏng đơn đã thanh toán.
 */
export function makeOrderEvents(d: {
  reader: OrderMailReader; mailer: MailSender; log: NotificationLog; urls: Urls; drive?: DriveDeliverer;
  onPaid?: ((orderId: string) => Promise<unknown>)[];
}): OrderEvents {
  async function runPaidHooks(orderId: string) {
    for (const hook of d.onPaid ?? []) {
      try { await hook(orderId); } catch { /* việc phụ: bỏ qua, đơn vẫn thành công */ }
    }
  }

  async function send(kind: 'placed' | 'paid', orderId: string) {
    const driveLinks = kind === 'paid' && d.drive
      ? await d.drive.deliverForOrder(orderId).catch(() => [])
      : [];
    if (!(await d.log.tryMark(`order-${kind}:${orderId}`))) return;
    const o = await d.reader.orderForMail(orderId);
    if (!o) return;
    const data = { ...o, checkoutUrl: d.urls.checkout(o.locale, o.code), libraryUrl: d.urls.library(o.locale), driveLinks };
    await d.mailer.send({ to: o.email, ...(kind === 'placed' ? orderPlacedEmail(data) : orderPaidEmail(data)) });
  }
  return {
    placed: (id) => send('placed', id).catch(() => {}),
    // Hook chạy độc lập với email: email đã gửi trước đó (tryMark) hay mailer lỗi
    // thì việc trả thưởng vẫn phải được thực hiện.
    paid: async (id) => { await runPaidHooks(id); await send('paid', id).catch(() => {}); },
  };
}

/** Tác vụ định kỳ của commerce (gọi từ /api/cron) */
export function makeCommerceJobs(d: { orders: Pick<OrderRepository, 'expireStale'>; memberships: MembershipReader; mailer: MailSender; log: NotificationLog; urls: Urls; drive?: DriveDeliverer }) {
  return {
    /** Đơn PENDING quá hạn → EXPIRED */
    async expireOrders(now = new Date()) { return { expired: await d.orders.expireStale(now) }; },

    /** Nhắc gia hạn Pro trước 7 ngày và 1 ngày (mỗi mốc gửi đúng 1 lần) */
    async remindMemberships(now = new Date()) {
      let sent = 0;
      for (const days of [7, 1]) {
        const from = new Date(now.getTime() + (days - 1) * 86_400_000);
        const to = new Date(now.getTime() + days * 86_400_000);
        for (const m of await d.memberships.expiringBetween(from, to)) {
          if (!(await d.log.tryMark(`pro-reminder-${days}d:${m.entitlementId}`))) continue;
          await d.mailer.send({ to: m.email, ...membershipReminderEmail({ name: m.name, locale: m.locale, expiresAt: m.expiresAt, daysLeft: days, pricingUrl: d.urls.pricing(m.locale) }) });
          sent++;
        }
      }
      return { reminded: sent };
    },

    /** Thử cấp lại các quyền Google Drive bị lỗi */
    async retryDriveGrants() {
      if (!d.drive?.retryFailed) return { retried: 0, granted: 0, failed: 0 };
      return d.drive.retryFailed(50);
    },
  };
}
