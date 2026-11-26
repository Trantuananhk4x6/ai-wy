# Wyskil – Use AI wisely

Nền tảng bán **skill AI** (bộ câu lệnh), **khóa học video**, **combo** và **tài nguyên vibe coding**. Có song ngữ Việt/Anh, thanh toán VND bằng **VietQR + SePay** và chuẩn SEO.
Đặc tả đầy đủ: [`docs/SRS_Wyskil_v2.0.docx`](docs/SRS_Wyskil_v2.0.docx).

---

## 1. Chạy thử trên máy (5 phút, không cần cài database)

Yêu cầu: **Node.js 20 trở lên** (kiểm tra bằng `node -v`).

```bash
cd ~/DEV/wyskil
npm install
cp .env.example .env        # mở .env sửa AUTH_SECRET thành chuỗi ngẫu nhiên
npm run setup               # tạo bảng + nạp dữ liệu mẫu (PGlite, lưu trong .data/)
npm run dev                 # mở http://localhost:3000
```

Mặc định web dùng **PGlite**, một PostgreSQL thu gọn chạy ngay trong Node.js, lưu dữ liệu ở thư mục `.data/`. Khi lên server thật, đổi `DATABASE_URL` sang PostgreSQL (xem mục 4).

**Tài khoản mẫu** (đổi mật khẩu ngay khi lên server thật):

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị | admin@wyskil.com | wyskil-admin-123 |
| Học viên | hocvien@wyskil.com | hocvien-123 |

Trang quản trị: http://localhost:3000/admin

> Lưu ý: `npm run setup` **xóa toàn bộ dữ liệu** rồi nạp lại dữ liệu mẫu. Chỉ chạy lần đầu, và tắt `npm run dev` trước khi chạy.

---

## 2. Đã làm được gì (bản MVP – đối chiếu SRS)

| Module SRS | Trạng thái | Ở đâu |
|---|---|---|
| Đa ngôn ngữ vi/en (I18N) | ✅ Tự nhận Accept-Language, cookie, đường dẫn dịch theo ngôn ngữ (`/vi/ky-nang` ↔ `/en/skills`), Googlebot luôn nhận bản `/vi`, nút đổi ngôn ngữ giữ đúng trang | `src/proxy.ts`, `src/shared/i18n/`, `messages/` |
| Xác thực (AUTH) | ✅ Đăng ký/đăng nhập email, mật khẩu băm bcrypt, phiên lưu trong DB, giới hạn 3 thiết bị, giới hạn đăng nhập sai, lưu bằng chứng đồng ý điều khoản | `modules/identity` |
| Catalog skill / khóa học / tài nguyên | ✅ Danh sách, lọc, chi tiết, form điền biến ra câu lệnh hoàn chỉnh, tìm nhanh ⌘K có dấu/không dấu | `modules/catalog` |
| Mua lẻ / combo / Pro | ✅ Mua lẻ chỉ mở đúng món, combo mở mọi thành phần, Pro mở thư viện Pro theo hạn, gia hạn cộng dồn | `modules/access` (có test) |
| Thanh toán VietQR + SePay | ✅ QR tự sinh chuẩn NAPAS, trang chờ tự chuyển "thành công", webhook HMAC, chống xử lý trùng, chuyển thiếu, đơn hết hạn, hàng giao dịch chưa khớp | `modules/payments`, `modules/commerce` |
| Video | ✅ Nhúng YouTube (youtube-nocookie). ID video chỉ có trong trang khi người xem có quyền, kèm watermark email | `learn/[course]/[lesson]` |
| Quản trị | ✅ Tổng quan doanh thu (trước/sau VAT), tạo/sửa skill song ngữ + giá, đơn hàng + duyệt tay, gán giao dịch chưa khớp, nhật ký thao tác | `modules/backoffice`, `src/app/admin/` |
| SEO | ✅ Meta động, canonical, hreflang + x-default, sitemap đa ngôn ngữ, robots.txt, JSON-LD (Organization, Product, Course, FAQ, Breadcrumb) | `shared/lib/seo.ts`, `sitemap.ts` |
| Công cụ miễn phí "Có cần AI không?" | ✅ Chấm bằng luật, không tốn tiền gọi AI | `modules/marketing` |
| Responsive | ✅ Kiểm tra ở màn 360px, 375px và 1366px, không tràn ngang | |
| Mã giảm giá | ✅ Theo % hoặc số tiền, đơn tối thiểu, giới hạn lượt, mỗi người 1 lần, ngày bắt đầu/kết thúc; trừ lượt trong cùng transaction với đơn (không vượt lượt khi nhiều người dùng cùng lúc); đơn 0đ mở quyền ngay | `modules/commerce`, `/admin/coupons` |
| Quản trị nội dung & bán hàng | ✅ Khóa học + bài học (vi/en, học thử, video), skill đi kèm khóa, combo (chọn thành phần, giá KM có ngày kết thúc), gói Pro (thời hạn), giá bán lẻ; biên tập viên chỉ gửi duyệt, không sửa giá | `modules/backoffice`, `/admin/courses`, `/admin/products` |
| Email giao dịch | ✅ Đặt đơn (kèm link QR), thanh toán thành công, nhắc gia hạn Pro 7 ngày/1 ngày – song ngữ, không gửi trùng | `commerce/domain/emails.ts`, `shared/infrastructure/mailer.ts` |
| Tác vụ định kỳ | ✅ Hết hạn đơn quá giờ, nhắc gia hạn Pro – bảo vệ bằng `CRON_SECRET` | `/api/cron/[job]`, `vercel.json` |

**Để giai đoạn sau** (đã có chỗ trong SRS): đăng nhập Google, đối soát định kỳ qua API SePay, hoàn tiền, quản lý tài nguyên vibe coding trong admin, trò chơi hóa, giới thiệu bạn bè, gói doanh nghiệp, thử thách 21 ngày.

---

## 3. Kết nối SePay (nhận tiền thật)

1. Đăng nhập **my.sepay.vn**, liên kết tài khoản ngân hàng công ty.
2. Vào **Công ty → Cấu hình chung → Cấu trúc mã thanh toán**: tạo tiền tố `WYS`, hậu tố **Số nguyên**, độ dài **8–8**. Tiền tố phải khớp với `ORDER_CODE_PREFIX` trong `.env`.
3. Bật **Test mode**, tạo webhook:
   - URL: `https://<tên-miền>/api/webhooks/sepay`
   - Loại: **Tiền vào**, bật **Dùng để xác thực thanh toán**
   - Xác thực: **HMAC-SHA256** → dán secret vào `SEPAY_WEBHOOK_SECRET`
   - **Không** bật "Chỉ gửi khi có mã thanh toán", để giao dịch gõ sai mã vẫn về hàng "Giao dịch chưa khớp".
4. Điền `BANK_CODE`, `BANK_ACCOUNT_NO`, `BANK_ACCOUNT_NAME` trong `.env`.
5. Dùng **Mô phỏng giao dịch** trong Test mode để thử, sau đó chuyển thật 1 khoản nhỏ rồi mới mở bán.
6. Sau khi chạy thật: bật gửi lại khi máy chủ lỗi và cảnh báo khi webhook thất bại trên my.sepay.vn.

Webhook khi chạy trên máy cá nhân: SePay không gọi được `localhost`. Dùng `sepay webhook listen` (SePay CLI) hoặc thử trên một bản staging có tên miền.

Chi tiết và cập nhật mới nhất: https://developer.sepay.vn

---

## 3b. Email và tác vụ định kỳ

**Email (Resend):** tạo tài khoản resend.com, xác minh tên miền gửi, điền `RESEND_API_KEY` và `MAIL_FROM` trong `.env`. Chưa điền thì web vẫn chạy, email chỉ được ghi vào log.

**Tác vụ định kỳ:** đặt `CRON_SECRET` (chuỗi ngẫu nhiên dài) trong `.env`, rồi gọi:

| Đường dẫn | Việc | Nên chạy |
|---|---|---|
| `/api/cron/expire-orders` | Đơn chờ thanh toán quá giờ → hết hạn | 10 phút/lần |
| `/api/cron/membership-reminders` | Email nhắc gia hạn Pro trước 7 ngày và 1 ngày | Mỗi ngày 1 lần |

- **Vercel:** `vercel.json` đã khai báo sẵn. Gói miễn phí của Vercel chỉ cho chạy tác vụ định kỳ ngày 1 lần; không sao, vì đơn quá hạn vẫn tự chuyển "hết hạn" khi khách mở lại trang thanh toán.
- **VPS:** thêm vào `crontab -e`:
  ```
  */10 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<tên-miền>/api/cron/expire-orders
  0 8 * * *    curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<tên-miền>/api/cron/membership-reminders
  ```

## 4. Lên server thật

```bash
docker compose up -d db                                   # hoặc dùng Neon/Supabase
# .env: DATABASE_URL="postgresql://wyskil:wyskil@localhost:5432/wyskil"
npm run setup                                             # lần đầu
npm run build && npm start
```

Có thể deploy lên **Vercel** (đặt biến môi trường giống `.env`, dùng PostgreSQL ngoài) hoặc **VPS + Docker + Cloudflare**.
Nhớ đổi: `AUTH_SECRET`, mật khẩu admin, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_COMPANY_NAME` (tên pháp nhân hiển thị ở chân trang).

---

## 5. Lệnh hay dùng

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy chế độ phát triển |
| `npm run check` | Kiểm tra kiểu + kiến trúc + toàn bộ test (chạy trước khi đẩy code) |
| `npm test` | Test domain và use case (không cần database) |
| `npm run lint:arch` | Kiểm tra quy tắc phụ thuộc giữa các tầng |
| `npx drizzle-kit generate` | Sinh migration sau khi sửa `src/shared/db/schema.ts` |
| `npm run db:migrate` | Áp migration (không xóa dữ liệu) – chạy sau mỗi lần cập nhật code có thư mục `drizzle/` mới |

## 6. Kiến trúc

**Modular monolith + Clean Architecture**: chi tiết, sơ đồ và quy tắc xem [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

```
src/
  app/                    TẦNG TRÌNH BÀY: trang, route API, _shell (Header/Footer) – chỉ gọi service
  modules/
    identity/  access/  catalog/  commerce/  payments/  learning/  marketing/  backoffice/
      domain/             quy tắc nghiệp vụ thuần (có test)
      application/        use case + ports (interface)
      infrastructure/     Drizzle repository, cookie, JWT, QR…
      ui/                 component của module
      index.ts            composition root (nối service ↔ repo)
      actions.ts          server actions
  shared/
    config/ db/ i18n/ lib/ ui/ infrastructure/
scripts/check-architecture.ts   kiểm tra 7 quy tắc phụ thuộc
messages/vi.json, en.json       chữ giao diện
drizzle/                        migration SQL
docs/                           SRS, ARCHITECTURE.md
.github/workflows/ci.yml        CI: typecheck → lint:arch → test → build
```
