# Kiến trúc Wyskil

Wyskil là **modular monolith**: một ứng dụng Next.js duy nhất (một lần deploy, một cơ sở dữ liệu **Turso / libSQL**), bên trong chia thành nhiều module nghiệp vụ độc lập. Mỗi module có 3 tầng theo **Clean Architecture** (kiến trúc sạch: nghiệp vụ không phụ thuộc framework hay database).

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
│   config/ env (zod)  db/ schema SQLite, kết nối libSQL, migrate│
│   i18n/   lib/ (format, seo, errors, logger)  ui/ (primitives)│
│   infrastructure/ (mailer, google-drive, notifier)            │
└──────────────────────────────────────────────────────────────┘
```

**Hướng phụ thuộc luôn đi vào trong:** `infrastructure → application → domain`. Domain không biết Next.js, React hay Drizzle là gì.

## 2. Các module

| Module | Trách nhiệm | Use case chính |
|---|---|---|
| `identity` | Tài khoản, phiên, giới hạn thiết bị, đăng nhập sai, OAuth Google/Apple/GitHub, hồ sơ | `authService.login/oauthLogin/register/logout/currentUser/updateProfile/changePassword`, `requireRole` |
| `access` | Quyền xem nội dung (mua lẻ, combo, khóa kèm skill, Pro) | `accessService.canAccess/ownedKeys/library` |
| `catalog` | Skill, khóa học, combo, tài nguyên, bài viết (blog), mục tiêu công việc, tìm kiếm | `catalogService.skillPage/coursePage/search…`, `domain/goals.ts` |
| `commerce` | Giỏ hàng, mã giảm giá, đặt đơn, cấp quyền khi trả tiền, giao file Google Drive, email đơn hàng, tác vụ định kỳ | `checkoutService.*`, `fulfillOrder`, `orderEvents`, `driveDeliveryService`, `commerceJobs` |
| `payments` | Webhook SePay, VietQR | `processSepay`, `qrImage` |
| `learning` | Trang học, tiến độ | `learningService.lessonView/markDone` |
| `marketing` | Đăng ký email, công cụ "Có cần AI không?" | `marketingService.subscribe` |
| `backoffice` | Quản trị: thống kê, duyệt đơn, gán giao dịch, skill, khóa học/bài học, tài nguyên, bài viết, combo/Pro, mã giảm giá, người dùng, nhật ký | `backofficeService.*`, `contentAdmin.*` (tự kiểm tra quyền) |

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

## 4b. Tầng dữ liệu: Turso / libSQL

| Thành phần | Vai trò |
|---|---|
| `shared/db/schema.ts` | Bảng viết bằng `drizzle-orm/sqlite-core`. Bản dịch lưu ở bảng `*_translations` riêng |
| `shared/db/connect.ts` | `createClient({ url, authToken })` của `@libsql/client` + `drizzle-orm/libsql` |
| `shared/db/client.ts` | `getDb()`, `DbProvider`, `transaction(fn)` dùng chung cho mọi repository |
| `drizzle/` | Migration SQL dạng SQLite, sinh bằng `npx drizzle-kit generate` |
| `drizzle.config.ts` | `dialect: 'sqlite'` khi URL là `file:`, `'turso'` khi URL là `libsql://` |

**Hai chế độ, cùng một code:**
- `DATABASE_URL` trống hoặc `file:./.data/wyskil.db` → file SQLite local (chạy trên máy, chạy test e2e, VPS 1 máy chủ).
- `DATABASE_URL=libsql://…` + `TURSO_AUTH_TOKEN` → Turso cloud (production, Vercel).

**Quy ước kiểu dữ liệu.** SQLite không có các kiểu riêng của PostgreSQL, nên schema dùng các quy ước sau:

| Ý nghĩa | Khai báo trong schema |
|---|---|
| Mã định danh | `text('id')` + `createId()` |
| Ngày giờ | `integer(..., { mode: 'timestamp_ms' })`; mặc định `$defaultFn(() => new Date())` |
| Đúng/sai | `integer(..., { mode: 'boolean' })` |
| Danh sách, JSON | `text(..., { mode: 'json' }).$type<T>()` (ví dụ `aiTools`, `tags`, `invoiceInfo`) |
| Giá trị cố định (enum) | `text(..., { enum: ROLES })`; danh sách hằng xuất ra từ `schema.ts` |
| Tiền | `integer` (VND, không có số lẻ) |

**Lưu ý khi viết repository:**
- **Giao dịch (transaction):** libSQL ghi tuần tự, mỗi transaction khóa ghi toàn database trong lúc chạy.
  - Chỉ đặt **thao tác DB** trong transaction.
  - Không gọi mạng (SePay, Google Drive, gửi email) bên trong transaction. Các việc đó chạy sau khi commit, qua `orderEvents`.
- **Cập nhật có điều kiện** (`UPDATE … WHERE used < max_uses`, `WHERE status IN (…)`) là cách chống chạy đua (race condition). Kiểm tra số dòng bị ảnh hưởng hoặc dùng `.returning()`.
- **`onConflictDoNothing` / `onConflictDoUpdate`** dùng được như PostgreSQL. Cần có `uniqueIndex` tương ứng trong schema.
- **So sánh không phân biệt hoa/thường:** dùng `lower()`/`upper()` trong `sql\`…\``. Không có `ILIKE`.
- **Tìm kiếm** đang chạy bằng chuẩn hóa bỏ dấu ở tầng ứng dụng. Khi dữ liệu lớn, chuyển sang bảng ảo FTS5 của SQLite.
- **Seed** xóa dữ liệu bằng `DELETE` theo thứ tự bảng con → bảng cha. SQLite không có `TRUNCATE … CASCADE`.
- **Đổi schema:**
  1. Sửa `schema.ts`.
  2. Chạy `npx drizzle-kit generate`.
  3. Đọc lại file SQL vừa sinh. SQLite không đổi được kiểu cột tại chỗ, nên drizzle-kit có thể tạo bảng mới rồi chép dữ liệu sang; với bảng lớn cần kiểm tra kỹ.
  4. Commit thư mục `drizzle/`.
  5. Chạy `npm run db:migrate` trên từng môi trường.
- **Độ trễ mạng:** với Turso, mỗi truy vấn là một lượt gọi mạng. Nên gom truy vấn (`inArray`, join) thay vì lặp N lần, và đặt máy chủ web cùng vùng với database.

**Muốn đổi sang cơ sở dữ liệu khác về sau:**
- Chỉ phải sửa `shared/db/*` và các file `infrastructure/*.repository.ts`.
- `domain/` và `application/` không biết đang dùng SQLite. Đây là lợi ích chính của việc chia tầng.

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

Mọi đường làm đơn thành PAID đều gọi `orderEvents.paid(orderId)` sau khi transaction commit: webhook SePay, admin duyệt tay, admin gán giao dịch, và đơn 0đ. `orderEvents.paid` làm 2 việc: **cấp quyền Google Drive** cho các món có file, rồi **gửi email** (kèm link Drive). Module gọi nhận hàm này qua port (`onPaid`), không import trực tiếp phần gửi email.

- **Idempotent:** mỗi email có khóa trong bảng `sent_notifications` (`order-paid:<id>`, `pro-reminder-7d:<entitlementId>`), nên webhook gửi lại hay cron chạy 2 lần cũng không gửi trùng.
- **Không chặn luồng chính:** gửi email lỗi chỉ ghi log, đơn hàng vẫn thành công.
- **Cấp quyền Drive idempotent:** bảng `drive_grants` có khóa duy nhất `(user_id, drive_file_id)`, nên mua 2 lần cùng file chỉ cấp 1 lần. Trạng thái `PENDING → GRANTED | FAILED | SKIPPED`. Cron `retry-drive-grants` thử lại các bản `FAILED`/`PENDING`, tối đa 5 lần (đếm `attempts`). Chưa cấu hình service account → `SKIPPED`, khách vẫn thấy link.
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
| Lộ token database | `TURSO_AUTH_TOKEN` chỉ đọc ở `shared/config/env.ts` (máy chủ); quy tắc 6 chặn client import; thu hồi bằng `turso db tokens invalidate` |
| Chia sẻ nhầm file Drive | Chỉ cấp quyền `reader` cho đúng email người mua, theo file gắn với món đã mua; service account chỉ có quyền trên thư mục được chia sẻ |
| Giả mạo đăng nhập OAuth | Tham số `state` ký JWT bằng `AUTH_SECRET`, kiểm tra khi callback; Google/Apple kiểm chữ ký `id_token` bằng khóa công khai (JWKS) của nhà cung cấp |
| Cấu hình sai khi deploy | `shared/config/env.ts` kiểm tra bằng zod, production bắt buộc `AUTH_SECRET` ≥ 32 ký tự |

## 7. Thêm tính năng mới (quy trình)

1. Quy tắc nghiệp vụ → `domain/` + test.
2. Use case → `application/`, khai báo port cần dùng.
3. Hiện thực port → `infrastructure/`.
4. Nối trong `index.ts`; nếu có form thì thêm `actions.ts`.
5. Trang trong `app/` gọi service.
6. `npm run check && npm run build`.
