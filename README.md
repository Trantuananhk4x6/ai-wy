# Wyskil – Use AI wisely

Nền tảng bán **skill AI** (bộ câu lệnh), **khóa học video**, **combo**, **tài nguyên vibe coding** và **blog hướng dẫn**. Có song ngữ Việt/Anh, thanh toán VND bằng **VietQR + SePay**, giao file qua **Google Drive** và chuẩn SEO.

- Cơ sở dữ liệu: **Turso** (libSQL, bản SQLite chạy trên đám mây). Không dùng PostgreSQL, Neon hay Docker.
- Đặc tả đầy đủ: [`docs/SRS_Wyskil_v2.1.docx`](docs/SRS_Wyskil_v2.1.docx).
- Kiến trúc: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## 1. Chạy thử trên máy (5 phút, không cần tài khoản Turso)

Yêu cầu: **Node.js 22** (xem `.nvmrc`; kiểm tra bằng `node -v`).

```bash
cd ~/DEV/wyskil
npm install
cp .env.example .env        # sửa AUTH_SECRET thành chuỗi ngẫu nhiên; để DATABASE_URL trống
npm run setup               # tạo bảng + nạp dữ liệu mẫu vào .data/wyskil.db
npm run dev                 # mở http://localhost:3000
```

Khi `DATABASE_URL` để trống, web dùng **file SQLite local** `file:./.data/wyskil.db`. File này đọc bằng cùng thư viện `@libsql/client` với Turso, nên code chạy giống hệt trên máy và trên server.

**Tài khoản mẫu** (đổi mật khẩu ngay khi lên server thật):

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị | admin@wyskil.com | wyskil-admin-123 |
| Học viên | hocvien@wyskil.com | hocvien-123 |

Trang quản trị: http://localhost:3000/admin

> **Lưu ý:** `npm run setup` (cũng như `npm run db:seed`) **xóa toàn bộ dữ liệu** rồi nạp lại dữ liệu mẫu. Chỉ chạy lần đầu, và **không bao giờ chạy khi `DATABASE_URL` đang trỏ vào Turso thật đã có khách**. Cập nhật cấu trúc bảng thì dùng `npm run db:migrate`: lệnh này không xóa dữ liệu.

---

## 2. Tạo cơ sở dữ liệu Turso

Turso là dịch vụ cơ sở dữ liệu dựa trên **libSQL**, một nhánh mã nguồn mở của SQLite. Bạn nhận một địa chỉ `libsql://…` và một **auth token** (mã xác thực).

**Cách 1 – qua trang web** (dễ nhất): đăng nhập https://app.turso.tech → **Create Database** → chọn vùng gần máy chủ web. Sau đó mở database, chép **URL**, bấm **Create Token** để lấy token.

**Cách 2 – qua Turso CLI (công cụ dòng lệnh):**

```bash
brew install tursodatabase/tap/turso      # macOS
turso auth login
turso db create wyskil                    # tạo database
turso db show wyskil --url                # → libsql://wyskil-<tên-tài-khoản>.<vùng>.turso.io
turso db tokens create wyskil             # → token, chỉ hiện 1 lần, lưu lại ngay
```

Điền vào `.env` (máy chủ thật: điền vào biến môi trường của Vercel/VPS):

```env
DATABASE_URL="libsql://wyskil-<tên-tài-khoản>.<vùng>.turso.io"
TURSO_AUTH_TOKEN="<token>"
```

Tạo bảng trên Turso:

```bash
npm run db:migrate          # áp các file trong drizzle/ (không xóa dữ liệu)
npm run db:seed             # CHỈ lần đầu, nếu muốn có dữ liệu mẫu
```

**Bảo mật token:**
- `TURSO_AUTH_TOKEN` có toàn quyền đọc/ghi database.
- Không commit `.env` lên GitHub, không dán token vào chat hay tài liệu.
- Lộ token → thu hồi ngay bằng `turso db tokens invalidate wyskil`, rồi tạo token mới.

**Gói miễn phí của Turso** (giá tham khảo, kiểm tra lại tại https://turso.tech/pricing):
- 5 GB lưu trữ.
- 500 triệu lượt đọc dòng / tháng.
- 10 triệu lượt ghi dòng / tháng.
- Khôi phục theo thời điểm (PITR) trong 1 ngày.

Mức này dư cho giai đoạn đầu. Khi có doanh thu nên lên gói trả phí, vì gói trả phí giữ lịch sử khôi phục lâu hơn.

---

## 3. Đã làm được gì (đối chiếu SRS)

| Module SRS | Trạng thái | Ở đâu |
|---|---|---|
| Đa ngôn ngữ vi/en (I18N) | ✅ Tự nhận `Accept-Language`, cookie, đường dẫn dịch theo ngôn ngữ (`/vi/ky-nang` ↔ `/en/skills`, `/vi/bai-viet` ↔ `/en/blog`), Googlebot luôn nhận bản `/vi`, nút đổi ngôn ngữ giữ đúng trang | `src/proxy.ts`, `src/shared/i18n/`, `messages/` |
| Xác thực (AUTH) | ✅ Email + mật khẩu (bcrypt), **đăng nhập Google / Apple / GitHub** (nút chỉ hiện khi đã cấu hình), phiên lưu trong DB, tối đa 3 thiết bị, giới hạn đăng nhập sai, lưu bằng chứng đồng ý điều khoản, sửa hồ sơ & đổi mật khẩu | `modules/identity`, `/api/auth/oauth/[provider]` |
| Catalog skill / khóa học / tài nguyên | ✅ Lọc theo **mục tiêu công việc** (Slide, Video, UI, Content-SEO, Dữ liệu, Vibe coding, Vận hành, Học tập) và ngành, form điền biến ra câu lệnh hoàn chỉnh, tìm nhanh ⌘K có dấu/không dấu | `modules/catalog` (`domain/goals.ts`) |
| Blog / bài viết | ✅ Bài song ngữ, ảnh bìa, thẻ, thời gian đọc, bài nổi bật, gắn skill liên quan, meta SEO riêng; admin soạn và duyệt | `/blog`, `/admin/posts` |
| Mua lẻ / combo / Pro | ✅ Mua lẻ chỉ mở đúng món, combo mở mọi thành phần, Pro mở thư viện Pro theo hạn, gia hạn cộng dồn | `modules/access` (có test) |
| Thanh toán VietQR + SePay | ✅ QR tự sinh chuẩn NAPAS, trang chờ tự chuyển "thành công", webhook HMAC, chống xử lý trùng, chuyển thiếu, đơn hết hạn, hàng giao dịch chưa khớp | `modules/payments`, `modules/commerce` |
| Giao file qua Google Drive | ✅ Trả tiền xong, hệ thống tự cấp quyền xem file/thư mục Drive cho email người mua; không cấp trùng; lỗi thì thử lại theo lịch; chưa cấu hình Drive thì vẫn hiện link (trạng thái SKIPPED). Admin tải file lên Drive ngay trong trang quản trị | `commerce/application/drive-delivery.service.ts`, `shared/infrastructure/google-drive.ts` |
| Video | ✅ Nhúng YouTube (youtube-nocookie). ID video chỉ có trong trang khi người xem có quyền, kèm watermark email | `learn/[course]/[lesson]` |
| Quản trị | ✅ Doanh thu (trước/sau VAT), skill, khóa học/bài học, tài nguyên, bài viết, combo/Pro, mã giảm giá, đơn hàng + duyệt tay, gán giao dịch chưa khớp, **người dùng**, **nhật ký thao tác** | `modules/backoffice`, `src/app/admin/` |
| SEO | ✅ Meta động, canonical, hreflang + x-default, sitemap đa ngôn ngữ (có bài viết), robots.txt, JSON-LD (Organization, Product, Course, Article, FAQ, Breadcrumb) | `shared/lib/seo.ts`, `sitemap.ts` |
| Trang pháp lý | ✅ Điều khoản, Chính sách bảo mật, Chính sách hoàn tiền (vi/en) | `/terms`, `/privacy`, `/refund` |
| Công cụ miễn phí "Có cần AI không?" | ✅ Chấm bằng luật, không tốn tiền gọi AI | `modules/marketing` |
| Responsive | ✅ Kiểm tra ở màn 360px, 375px và 1366px, không tràn ngang | |
| Mã giảm giá | ✅ Theo % hoặc số tiền, đơn tối thiểu, giới hạn lượt, mỗi người 1 lần, ngày bắt đầu/kết thúc; trừ lượt trong cùng transaction với đơn; đơn 0đ mở quyền ngay | `modules/commerce`, `/admin/coupons` |
| Email giao dịch | ✅ Đặt đơn (kèm link QR), thanh toán thành công (kèm link Drive), nhắc gia hạn Pro 7 ngày/1 ngày – song ngữ, không gửi trùng | `commerce/domain/emails.ts`, `shared/infrastructure/mailer.ts` |
| Tác vụ định kỳ | ✅ Hết hạn đơn, thử lại cấp quyền Drive, nhắc gia hạn Pro – bảo vệ bằng `CRON_SECRET` | `/api/cron/[job]`, `vercel.json` |

**Để giai đoạn sau** (đã có chỗ trong SRS):
- đối soát định kỳ qua API SePay;
- hoàn tiền tự động;
- trò chơi hóa;
- giới thiệu bạn bè;
- gói doanh nghiệp;
- thử thách 21 ngày.

---

## 4. Kết nối SePay (nhận tiền thật)

1. Đăng nhập **my.sepay.vn**, liên kết tài khoản ngân hàng công ty.
2. Vào **Công ty → Cấu hình chung → Cấu trúc mã thanh toán**: tạo tiền tố `WYS`, hậu tố **Số nguyên**, độ dài **8–8**. Tiền tố phải khớp với `ORDER_CODE_PREFIX` trong `.env`.
3. Bật **Test mode**, tạo webhook:
   - URL: `https://<tên-miền>/api/webhooks/sepay`.
   - Loại: **Tiền vào**, bật **Dùng để xác thực thanh toán**.
   - Xác thực: **HMAC-SHA256**, dán secret vào `SEPAY_WEBHOOK_SECRET`.
   - **Không** bật "Chỉ gửi khi có mã thanh toán", để giao dịch gõ sai mã vẫn về hàng "Giao dịch chưa khớp".
4. Điền `BANK_CODE`, `BANK_ACCOUNT_NO`, `BANK_ACCOUNT_NAME` trong `.env`.
5. Dùng **Mô phỏng giao dịch** trong Test mode để thử, sau đó chuyển thật 1 khoản nhỏ rồi mới mở bán.
6. Sau khi chạy thật: bật gửi lại khi máy chủ lỗi và cảnh báo khi webhook thất bại trên my.sepay.vn.

Khi chạy trên máy cá nhân, SePay không gọi được `localhost`. Dùng `sepay webhook listen` (SePay CLI) hoặc thử trên một bản staging có tên miền. Chi tiết mới nhất: https://developer.sepay.vn

---

## 5. Google Drive, đăng nhập mạng xã hội, email và tác vụ định kỳ

Mọi mục dưới đây đều **tùy chọn**: bỏ trống thì web vẫn chạy, chỉ tắt tính năng tương ứng.

### 5.1 Google Drive (tự cấp quyền file sau khi mua)

1. Google Cloud Console → tạo project → bật **Google Drive API**.
2. Tạo **Service Account** (tài khoản dịch vụ, tức tài khoản máy dùng cho hệ thống), tạo khóa JSON.
3. Chép `client_email` vào `GOOGLE_DRIVE_CLIENT_EMAIL` và `private_key` vào `GOOGLE_DRIVE_PRIVATE_KEY` (giữ nguyên các ký tự `\n`).
4. Tạo một thư mục Drive chứa file bán, **chia sẻ cho email service account với quyền Editor**, rồi chép ID thư mục vào `GOOGLE_DRIVE_FOLDER_ID`.
5. Trong admin, ở skill/tài nguyên/khóa học: dán link Drive hoặc tải file lên. Khách trả tiền xong được cấp quyền **Viewer** theo email tài khoản.

### 5.2 Đăng nhập Google / Apple / GitHub

Đăng ký ứng dụng OAuth (chuẩn ủy quyền đăng nhập qua bên thứ ba) ở từng nhà cung cấp, rồi điền biến tương ứng trong `.env`.

- **Địa chỉ gọi lại (callback):** `https://<tên-miền>/api/auth/oauth/<google|apple|github>/callback`.
- **Biến môi trường:**
  - Google: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
  - GitHub: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`.
  - Apple: `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`.
- **Gộp tài khoản:** đăng nhập mạng xã hội bằng email đã có tài khoản thì vào đúng tài khoản cũ.

### 5.3 Email (Resend)

Tạo tài khoản resend.com, xác minh tên miền gửi, điền `RESEND_API_KEY` và `MAIL_FROM`. Chưa điền thì email chỉ được ghi vào log.

### 5.4 Tác vụ định kỳ

Đặt `CRON_SECRET` (chuỗi ngẫu nhiên dài), rồi lên lịch gọi:

| Đường dẫn | Việc | Nên chạy |
|---|---|---|
| `/api/cron/expire-orders` | Đơn chờ thanh toán quá giờ → hết hạn | 10 phút/lần |
| `/api/cron/retry-drive-grants` | Thử lại cấp quyền Drive bị lỗi | 15 phút/lần |
| `/api/cron/membership-reminders` | Email nhắc gia hạn Pro trước 7 ngày và 1 ngày | Mỗi ngày 1 lần |

- **Vercel:** `vercel.json` đã khai báo sẵn. Gói miễn phí của Vercel chỉ cho chạy tác vụ định kỳ ngày 1 lần. Như vậy vẫn ổn, vì đơn quá hạn tự chuyển "hết hạn" khi khách mở lại trang thanh toán.
- **VPS:** thêm vào `crontab -e`:
  ```
  */10 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<tên-miền>/api/cron/expire-orders
  */15 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<tên-miền>/api/cron/retry-drive-grants
  0 8 * * *    curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<tên-miền>/api/cron/membership-reminders
  ```

---

## 6. Lên server thật

**Vercel (khuyên dùng):**
1. Import repo vào Vercel.
2. Thêm biến môi trường như `.env`. Bắt buộc có:
   - `DATABASE_URL` (libsql://…) và `TURSO_AUTH_TOKEN`;
   - `AUTH_SECRET` (≥ 32 ký tự);
   - `NEXT_PUBLIC_SITE_URL`;
   - nhóm SePay.
3. Chọn **Function Region** gần vùng của database Turso. Ví dụ database ở `aws-ap-northeast-1` (Tokyo) thì chọn `hnd1`. Mỗi truy vấn đi qua mạng, nên để web và database cùng vùng sẽ nhanh hơn rõ rệt.
4. Trước lần deploy đầu, chạy `npm run db:migrate` từ máy bạn với `.env` trỏ vào Turso.

> Vercel không giữ file trên đĩa, nên **không dùng `file:./.data/…` trên Vercel**; bắt buộc dùng Turso.

**VPS:**

```bash
npm ci
npm run db:migrate          # mỗi lần cập nhật code có migration mới
npm run build && npm start  # nên chạy sau Nginx/Cloudflare, quản lý bằng pm2 hoặc systemd
```

Trên VPS, có thể dùng Turso, hoặc dùng file SQLite local nếu chỉ có 1 máy chủ; khi đó phải tự sao lưu file `.data/wyskil.db`.

**Nhớ đổi:** `AUTH_SECRET`, mật khẩu admin, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_COMPANY_NAME` (tên pháp nhân hiển thị ở chân trang).

### Sao lưu và khôi phục

- **Khôi phục theo thời điểm (PITR):** Turso tự giữ lịch sử để khôi phục về một thời điểm trước, tạo thành một database mới. Gói miễn phí giữ 1 ngày, gói trả phí giữ lâu hơn.
- **Bản sao tự giữ:** xuất định kỳ (ví dụ hằng ngày) để không phụ thuộc hoàn toàn vào nhà cung cấp:
  ```bash
  turso db shell wyskil .dump > backup-$(date +%F).sql
  ```
  Lưu file ở nơi khác (Google Drive công ty, S3…). Mỗi tháng thử khôi phục một lần vào database phụ.

---

## 7. Lệnh hay dùng

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy chế độ phát triển |
| `npm run check` | Kiểm tra kiểu + kiến trúc + toàn bộ test (chạy trước khi đẩy code) |
| `npm test` | Test domain và use case (không cần database) |
| `npm run lint:arch` | Kiểm tra quy tắc phụ thuộc giữa các tầng |
| `npx drizzle-kit generate` | Sinh migration sau khi sửa `src/shared/db/schema.ts` |
| `npm run db:migrate` | Áp migration lên database đang trỏ tới (không xóa dữ liệu) |
| `npm run db:seed` | Xóa sạch và nạp dữ liệu mẫu (**chỉ dùng trên máy hoặc database thử**) |
| `npx drizzle-kit studio` | Xem/sửa dữ liệu trên trình duyệt (dùng `.env` hiện tại) |

---

## 8. Kiến trúc

**Modular monolith + Clean Architecture**: chi tiết, sơ đồ và quy tắc xem [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

```
src/
  app/                    TẦNG TRÌNH BÀY: trang, route API, _shell (Header/Footer) – chỉ gọi service
  modules/
    identity/  access/  catalog/  commerce/  payments/  learning/  marketing/  backoffice/
      domain/             quy tắc nghiệp vụ thuần (có test)
      application/        use case + ports (interface)
      infrastructure/     Drizzle repository, cookie, JWT, OAuth, QR…
      ui/                 component của module
      index.ts            composition root (nối service ↔ repo)
      actions.ts          server actions
  shared/
    config/               env (zod)
    db/                   schema SQLite/Turso, kết nối libSQL, migrate, seed
    i18n/ lib/ ui/
    infrastructure/       mailer, google-drive, notifier
scripts/check-architecture.ts   kiểm tra 7 quy tắc phụ thuộc
messages/vi.json, en.json       chữ giao diện
drizzle/                        migration SQL (SQLite)
docs/                           SRS, ARCHITECTURE.md, kịch bản thử e2e
.github/workflows/ci.yml        CI: typecheck → lint:arch → test → build
```
