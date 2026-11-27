# Wyskil – hướng dẫn cho AI coding agent

Đọc `docs/ARCHITECTURE.md` (kiến trúc + quy tắc tầng) và `docs/SRS_Wyskil_v2.1.docx` trước khi sửa.

## Kiến trúc (bắt buộc)
- Modular monolith: `src/modules/<module>/{domain,application,infrastructure,ui}` + `index.ts` (composition root) + `actions.ts`.
- Nghiệp vụ mới: quy tắc thuần → `domain/` (kèm test) → use case trong `application/` (khai báo port trong `ports.ts`) → hiện thực port trong `infrastructure/` → nối trong `index.ts`.
- Trang trong `src/app/` chỉ gọi service qua `@/modules/<module>`; KHÔNG import `drizzle-orm` hay `@/shared/db` ở `app/`.
- Từ ngoài module chỉ import: `@/modules/x`, `@/modules/x/actions`, `@/modules/x/ui/*`, `@/modules/x/domain/*`.
- Component `'use client'` không import DB, `@/shared/config`, `index.ts` hay infrastructure.
- Ghi nhiều bảng cùng lúc → dùng Unit of Work (`transaction` + repo gắn với `tx`), xem `payments/index.ts`.
- Lỗi nghiệp vụ → `throw new DomainError('MA_LOI')`; tầng trình bày dịch mã lỗi ra thông báo.
- Thao tác quản trị: service tự kiểm tra quyền bằng `can(role, permission)` và ghi `audit`.

## Cơ sở dữ liệu: Turso (libSQL/SQLite), KHÔNG phải PostgreSQL
- Schema dùng `drizzle-orm/sqlite-core`. Ngày giờ → `integer({ mode: 'timestamp_ms' })`, đúng/sai → `integer({ mode: 'boolean' })`, mảng/JSON → `text({ mode: 'json' }).$type<T>()`, enum → `text({ enum })`. Không dùng `pgTable`, `jsonb`, `ILIKE`, `TRUNCATE`, mảng Postgres.
- Kết nối: `DATABASE_URL` (`file:./.data/wyskil.db` khi chạy local, `libsql://…` khi dùng Turso) + `TURSO_AUTH_TOKEN`. Chỉ đọc qua `shared/config/env.ts` / `shared/db/connect.ts`.
- Transaction chỉ chứa thao tác DB; gọi mạng (Drive, email, SePay) làm sau khi commit.
- KHÔNG chạy `npm run db:seed`/`setup` khi `DATABASE_URL` trỏ vào Turso thật (seed xóa sạch dữ liệu). Cập nhật bảng dùng `npm run db:migrate`.
- Gom truy vấn (`inArray`, join), tránh N+1: mỗi truy vấn tới Turso là một lượt gọi mạng.

## Quy tắc nghiệp vụ cố định
- Mọi chữ hiển thị phải có trong cả `messages/vi.json` và `messages/en.json`.
- Link nội bộ dùng `Link`/`redirect` từ `@/shared/i18n/navigation` với pathname nội bộ (`/skills/[slug]`).
- Nội dung trả phí (prompt, videoId, setupGuide, file) chỉ rời máy chủ khi `accessService.canAccess` cho phép.
- Tiền là số nguyên VND. Không khớp đơn theo "số tiền + thời gian", chỉ theo `code` SePay nhận diện.
- Webhook SePay idempotent theo `payload.id`; lỗi lưu → 5xx; không khớp → 200 `{"success": false}`.
- Sửa `src/shared/db/schema.ts` → `npx drizzle-kit generate`, đọc lại SQL sinh ra (SQLite có thể tạo lại bảng khi đổi cột) và commit thư mục `drizzle/`.
- Cấp quyền Google Drive idempotent theo `(userId, driveFileId)`; lỗi Drive không được làm hỏng đơn đã thanh toán.

## Trước khi báo xong
`npm run check && npm run build` (typecheck + lint:arch + test + build).

## Giao diện
Navy gradient "không nhựa": dùng lớp `glass`, `btn`, `btn-primary`, `btn-ghost`, `badge`, `input` (`@layer components` trong `globals.css`) và `@/shared/ui/primitives`. Không đổ bóng đen dày, không gradient chói, không hiệu ứng nảy.
