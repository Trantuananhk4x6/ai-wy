# Kiến trúc Wyskil

Wyskil là **modular monolith**: một ứng dụng Next.js duy nhất (một lần deploy, một cơ sở dữ liệu), bên trong chia thành nhiều module nghiệp vụ độc lập. Mỗi module có 3 tầng theo **Clean Architecture** (kiến trúc sạch: nghiệp vụ không phụ thuộc framework hay database).

Khi một module lớn đến mức cần tách thành dịch vụ riêng (ví dụ `payments`), chỉ cần thay composition root (`index.ts`), không phải viết lại nghiệp vụ.

## 1. Sơ đồ tầng

```
┌──────────────────────────────────────────────────────────────┐
│  app/  (TẦNG TRÌNH BÀY)                                      │
│  trang, layout, route API, _shell (Header/Footer)            │
│  → chỉ gọi service qua "@/modules/<tên>", không chạm DB      │
└───────────────┬──────────────────────────────────────────────┘
                │ import "@/modules/x"  |  "@/modules/x/actions"  |  "@/modules/x/ui/*"
┌───────────────▼──────────────────────────────────────────────┐
│  modules/<tên>/                                               │
│   index.ts        COMPOSITION ROOT – nối service với repo thật │
│   actions.ts      server actions (đọc form → gọi use case)    │
│   ui/             component riêng của module                  │
│   application/    USE CASE + PORT (interface)                 │
│   domain/         QUY TẮC NGHIỆP VỤ THUẦN – có test           │
│   infrastructure/ ADAPTER: Drizzle repo, cookie, QR, JWT…     │
└───────────────┬──────────────────────────────────────────────┘
┌───────────────▼──────────────────────────────────────────────┐
│  shared/  (TẦNG NỀN)                                          │
│   config/ env (zod)  db/ schema, client, migrate, seed        │
│   i18n/   lib/ (format, seo, errors, logger)  ui/ (primitives)│
│   infrastructure/ (notifier)                                  │
└──────────────────────────────────────────────────────────────┘
```

**Hướng phụ thuộc luôn đi vào trong:** `infrastructure → application → domain`. Domain không biết Next.js, React hay Drizzle là gì.

## 2. Các module

| Module | Trách nhiệm | Use case chính |
|---|---|---|
| `identity` | Tài khoản, phiên, giới hạn thiết bị, đăng nhập sai | `authService.login/register/logout/currentUser`, `requireRole` |
| `access` | Quyền xem nội dung (mua lẻ, combo, khóa kèm skill, Pro) | `accessService.canAccess/ownedKeys/library` |
| `catalog` | Skill, khóa học, combo, tài nguyên, tìm kiếm | `catalogService.skillPage/coursePage/search…` |
| `commerce` | Giỏ hàng, mã giảm giá, đặt đơn, cấp quyền khi trả tiền, email đơn hàng, tác vụ định kỳ | `checkoutService.*`, `fulfillOrder`, `orderEvents`, `commerceJobs` |
| `payments` | Webhook SePay, VietQR | `processSepay`, `qrImage` |
| `learning` | Trang học, tiến độ | `learningService.lessonView/markDone` |
| `marketing` | Đăng ký email, công cụ "Có cần AI không?" | `marketingService.subscribe` |
| `backoffice` | Quản trị: thống kê, duyệt đơn, gán giao dịch, skill, khóa học/bài học, combo/Pro, mã giảm giá, nhật ký | `backofficeService.*`, `contentAdmin.*` (tự kiểm tra quyền) |

## 3. Quy tắc phụ thuộc (script `npm run lint:arch` kiểm tra tự động)

1. **domain** thuần: không import framework/DB/tầng khác; chỉ được dùng domain (của mình hoặc module khác) + `shared/lib`.
2. **application** chỉ dùng domain + port; không import Drizzle/Next/infrastructure. Cần thứ gì từ bên ngoài thì khai báo **port** (interface) trong `application/ports.ts`.
3. **infrastructure** hiện thực port; không đụng `ui/index/actions` và không chạm vào module khác (ngoài domain).
4. **Ranh giới module**: từ ngoài chỉ được import `@/modules/x` (index), `actions`, `ui/*`, `domain/*`.
5. **shared** không phụ thuộc `modules` hay `app`.
6. **Component client** (`'use client'`) không được import DB, cấu hình bí mật, composition root hay thư viện máy chủ, để chặn lộ bí mật xuống trình duyệt.
7. **app/** không truy vấn DB trực tiếp.

Vi phạm → `npm run lint:arch` báo lỗi kèm tên tệp và lý do, CI chặn merge.

## 4. Mẫu viết một use case

```ts
// application/ports.ts – khai báo thứ cần, không quan tâm hiện thực
export interface OrderRepository { findByCode(code: string): Promise<OrderRecord | null> }

// application/xxx.service.ts – nghiệp vụ, nhận phụ thuộc qua tham số
export function makeXService(d: { orders: OrderRepository }) { return { async doIt() { … } } }

// infrastructure/order.repository.ts – hiện thực bằng Drizzle
export function makeOrderRepository(db: DbProvider): OrderRepository { … }

// index.ts – composition root
export const xService = makeXService({ orders: makeOrderRepository(getDb) });
```

Test use case bằng **fake trong bộ nhớ**, không cần database. Xem `payments/application/sepay.processor.test.ts`, `backoffice/application/backoffice.service.test.ts`.

## 5. Giao dịch (transaction) xuyên module

Thanh toán phải đổi trạng thái đơn, cấp quyền và lưu giao dịch **trong cùng một transaction**. Mẫu Unit of Work:

```ts
// payments/index.ts
uow: (fn) => transaction((tx) => {
  const c = commerceRepos(() => Promise.resolve(tx));        // repo commerce gắn với tx
  return fn({ orders: c.orders, payments: paymentRepositoryFor(() => Promise.resolve(tx)),
              fulfill: (id, paid) => fulfillOrder(c, id, paid) });
})
```

Module `payments` không biết Drizzle; nó chỉ nhận `PaymentUow` qua port.

## 5b. Sự kiện sau thanh toán (email)

Mọi đường làm đơn thành PAID đều gọi `orderEvents.paid(orderId)` sau khi transaction commit: webhook SePay, admin duyệt tay, admin gán giao dịch, và đơn 0đ. Module gọi nhận hàm này qua port (`onPaid`), không import trực tiếp phần gửi email.

- **Idempotent:** mỗi email có khóa trong bảng `sent_notifications` (`order-paid:<id>`, `pro-reminder-7d:<entitlementId>`), nên webhook gửi lại hay cron chạy 2 lần cũng không gửi trùng.
- **Không chặn luồng chính:** gửi email lỗi chỉ ghi log, đơn hàng vẫn thành công.
- **Đổi nhà cung cấp email** (Resend → Amazon SES…): viết `Mailer` mới trong `shared/infrastructure/mailer.ts`, không phải sửa nghiệp vụ.

## 6. Bảo mật theo tầng

| Rủi ro | Chặn ở đâu |
|---|---|
| Lộ câu lệnh/video/hướng dẫn trả phí | `catalog/domain/prompt-visibility.ts` + service chỉ trả `videoId`, `setupGuide` khi có quyền |
| Cấp quyền 2 lần khi SePay gửi lại | `payments` lưu sự kiện theo `id` + `markPaidIfPayable` cập nhật có điều kiện |
| Nhân viên vượt quyền | `backoffice/domain/permissions.ts`; service tự kiểm tra, không chỉ dựa vào giao diện |
| Lộ bí mật xuống trình duyệt | Quy tắc 6 của `lint:arch` |
| Vượt lượt mã giảm giá khi nhiều người dùng cùng lúc | `couponRepository.redeem` cập nhật có điều kiện `used < maxUses` trong cùng transaction tạo đơn |
| Gọi trộm tác vụ định kỳ | `/api/cron/*` yêu cầu `Authorization: Bearer CRON_SECRET`, so sánh an toàn thời gian |
| Cấu hình sai khi deploy | `shared/config/env.ts` kiểm tra bằng zod, production bắt buộc `AUTH_SECRET` ≥ 32 ký tự |

## 7. Thêm tính năng mới (quy trình)

1. Quy tắc nghiệp vụ → `domain/` + test.
2. Use case → `application/`, khai báo port cần dùng.
3. Hiện thực port → `infrastructure/`.
4. Nối trong `index.ts`; nếu có form thì thêm `actions.ts`.
5. Trang trong `app/` gọi service.
6. `npm run check && npm run build`.
