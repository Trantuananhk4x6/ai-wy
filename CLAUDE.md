# Wyskil – hướng dẫn cho AI coding agent

Đọc `README.md` và `docs/SRS_Wyskil_v2.0.docx` trước khi sửa.

## Quy tắc bắt buộc
- Next.js 16 App Router: `params`/`searchParams` là Promise; middleware nằm ở `src/proxy.ts`.
- Mọi chữ hiển thị cho người dùng phải có trong cả `messages/vi.json` và `messages/en.json`.
- Link nội bộ dùng `Link`/`redirect` từ `@/i18n/navigation` với pathname nội bộ tiếng Anh (`/skills/[slug]`), không viết cứng `/vi/...`.
- Kiểm tra quyền xem nội dung chỉ qua `canAccess()` ở máy chủ. Nội dung bị khóa (prompt, videoId, file) không bao giờ được gửi xuống trình duyệt.
- Tiền là số nguyên VND. Không khớp đơn theo "số tiền + thời gian", chỉ theo `code` mà SePay nhận diện.
- Webhook SePay phải idempotent theo `payload.id`. Lỗi lưu dữ liệu trả 5xx; không khớp đơn trả 200 `{"success": false}`.
- Sửa `src/db/schema.ts` thì chạy `npx drizzle-kit generate` và commit file trong `drizzle/`.
- Thao tác admin: gọi `requireRole()` và ghi `auditLogs`.
- Trước khi báo xong: `npm run typecheck && npm test && npm run build`.

## Giao diện
Navy gradient "không nhựa": dùng các lớp `glass`, `btn`, `btn-primary`, `btn-ghost`, `badge`, `input` trong `globals.css` (`@layer components`). Không dùng đổ bóng đen dày, không gradient bão hòa chói, không hiệu ứng nảy.
