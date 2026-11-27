// Wyskil – mô hình dữ liệu SQLite / Turso (libSQL). Bản dịch lưu ở bảng *_translations riêng.
import {
  sqliteTable, text, integer, primaryKey, uniqueIndex, index,
} from 'drizzle-orm/sqlite-core';
import { createId } from './id';

const id = () => text('id').primaryKey().$defaultFn(createId);
const now = (name: string) => integer(name, { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date());
const ts = (name: string) => integer(name, { mode: 'timestamp_ms' });
const bool = (name: string) => integer(name, { mode: 'boolean' });

export const ROLES = ['MEMBER', 'EDITOR', 'SUPPORT', 'ADMIN'] as const;
export const PUBLISH_STATUSES = ['DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED'] as const;
export const LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const;
export const ACCESS_MODES = ['FREE', 'PREVIEW', 'PAID'] as const;
export const PRODUCT_TYPES = ['SKILL', 'COURSE', 'RESOURCE', 'COMBO', 'MEMBERSHIP'] as const;
export const RESOURCE_TYPES = ['COURSE', 'SKILL', 'RESOURCE', 'PACKAGE', 'MEMBERSHIP'] as const;
export const ORDER_STATUSES = ['PENDING', 'PARTIAL', 'PAID', 'EXPIRED', 'CANCELLED', 'REFUNDED'] as const;
export const MATCH_STATUSES = ['MATCHED', 'UNMATCHED', 'RESOLVED'] as const;
export const DRIVE_GRANT_STATUSES = ['PENDING', 'GRANTED', 'FAILED', 'SKIPPED'] as const;

// ---------- Giai đoạn 3: đối soát, hoàn tiền, giới thiệu, trò chơi hóa, thử thách, doanh nghiệp ----------
export const RECONCILE_STATUSES = ['RUNNING', 'OK', 'FAILED'] as const;
export const REFUND_STATUSES = ['REQUESTED', 'REVIEWING', 'APPROVED', 'REJECTED', 'REFUNDED'] as const;
export const REFUND_REASONS = ['NOT_AS_DESCRIBED', 'BOUGHT_BY_MISTAKE', 'TECHNICAL_ISSUE', 'DUPLICATE_ORDER', 'OTHER'] as const;
export const REFERRAL_STATUSES = ['PENDING', 'QUALIFIED', 'REWARDED', 'VOID'] as const;
export const REFERRAL_REWARD_KINDS = ['COUPON', 'SKILL_CHOICE', 'CREDIT'] as const;
export const REFERRAL_REWARD_STATUSES = ['PENDING', 'ISSUED', 'CLAIMED', 'VOID'] as const;
export const XP_KINDS = ['LESSON_DONE', 'COURSE_DONE', 'PRACTICE_SUBMIT', 'SKILL_USED', 'CHALLENGE_DAY'] as const;
export const GAM_LEVELS = ['NEWCOMER', 'PROFICIENT', 'EXPERT'] as const;
export const CHALLENGE_ENROLLMENT_STATUSES = ['ENROLLED', 'COMPLETED', 'FAILED', 'WITHDRAWN'] as const;
export const CHALLENGE_SUBMISSION_KINDS = ['TEXT', 'LINK', 'IMAGE'] as const;
export const CHALLENGE_SUBMISSION_STATUSES = ['PENDING', 'ACCEPTED', 'REJECTED', 'LATE'] as const;
export const ORG_STATUSES = ['ACTIVE', 'SUSPENDED', 'CLOSED'] as const;
export const ORG_MEMBER_ROLES = ['OWNER', 'ADMIN', 'MEMBER'] as const;
export const ORG_MEMBER_STATUSES = ['INVITED', 'ACTIVE', 'REVOKED'] as const;
export const ORG_LEAD_STATUSES = ['NEW', 'CONTACTED', 'QUOTED', 'WON', 'LOST'] as const;

// ---------- Đóng gói combo và bậc giá (cấu hình, không hard-code trong code) ----------
export const BUNDLE_MODES = ['MANUAL', 'RULE', 'BOTH'] as const;
export const BUNDLE_SORTS = ['PRICE_DESC', 'PRICE_ASC', 'NAME'] as const;
export const PRICE_STRATEGIES = ['MANUAL', 'DISCOUNT_FROM_SUM', 'FIXED_PER_ITEM'] as const;

/**
 * Phạm vi của token máy gọi vào (AI, script, CI).
 * Cấp hẹp nhất đủ dùng: token viết bài không được phép đổi giá.
 */
export const API_SCOPES = [
  'content:read',    // đọc danh mục, bài viết
  'content:write',   // tạo/sửa bài viết, skill, khóa học
  'catalog:write',   // tạo/sửa combo, gói, ĐỔI GIÁ
  'media:write',     // tải ảnh/file lên
  'orders:read',     // xem đơn (không sửa)
] as const;

// ---------- Người dùng ----------
export const users = sqliteTable('users', {
  id: id(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash'),
  role: text('role', { enum: ROLES }).notNull().default('MEMBER'),
  preferredLocale: text('preferred_locale').notNull().default('vi'),
  profession: text('profession'),
  createdAt: now('created_at'),
});

export const sessions = sqliteTable('sessions', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  userAgent: text('user_agent'),
  ip: text('ip'),
  createdAt: now('created_at'),
  expiresAt: ts('expires_at').notNull(),
}, (t) => [index('sessions_user_idx').on(t.userId)]);

export const consents = sqliteTable('consents', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').notNull(), // TERMS | PRIVACY | MARKETING
  version: text('version').notNull(),
  acceptedAt: now('accepted_at'),
});

export const subscribers = sqliteTable('subscribers', {
  id: id(),
  email: text('email').notNull().unique(),
  locale: text('locale').notNull().default('vi'),
  source: text('source'),
  consentAt: now('consent_at'),
});

// ---------- Danh mục ----------
export const categories = sqliteTable('categories', {
  id: id(),
  key: text('key').notNull().unique(),
  sortOrder: integer('sort_order').notNull().default(0),
});
export const categoryTranslations = sqliteTable('category_translations', {
  id: id(),
  categoryId: text('category_id').notNull().references(() => categories.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
}, (t) => [uniqueIndex('cat_tr_unique').on(t.categoryId, t.locale), uniqueIndex('cat_tr_slug').on(t.locale, t.slug)]);

// ---------- Skill ----------
export const skills = sqliteTable('skills', {
  id: id(),
  categoryId: text('category_id').references(() => categories.id),
  level: text('level', { enum: LEVELS }).notNull().default('BEGINNER'),
  estMinutes: integer('est_minutes').notNull().default(10),
  accessMode: text('access_mode', { enum: ACCESS_MODES }).notNull().default('PAID'),
  isProLibrary: bool('is_pro_library').notNull().default(true),
  aiTools: text('ai_tools', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  professions: text('professions', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  goals: text('goals', { mode: 'json' }).$type<string[]>().notNull().default([]),
  version: integer('version').notNull().default(1),
  status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('DRAFT'),
  videoId: text('video_id'),
  teaserId: text('teaser_id'),
  driveFileId: text('drive_file_id'),
  driveUrl: text('drive_url'),
  driveFileName: text('drive_file_name'),
  copies: integer('copies').notNull().default(0),
  createdAt: now('created_at'),
  updatedAt: now('updated_at'),
});
export const skillTranslations = sqliteTable('skill_translations', {
  id: id(),
  skillId: text('skill_id').notNull().references(() => skills.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  summary: text('summary').notNull(),
  problem: text('problem').notNull(),
  audience: text('audience').notNull(),
  prerequisites: text('prerequisites').notNull(),
  promptBody: text('prompt_body').notNull(), // chỉ đọc sau khi kiểm tra quyền
  exampleOutput: text('example_output').notNull(),
  whenNotToUseAI: text('when_not_to_use_ai').notNull(),
  metaTitle: text('meta_title'),
  metaDesc: text('meta_desc'),
}, (t) => [uniqueIndex('skill_tr_unique').on(t.skillId, t.locale), uniqueIndex('skill_tr_slug').on(t.locale, t.slug)]);

// ---------- Khóa học ----------
export const courses = sqliteTable('courses', {
  id: id(),
  categoryId: text('category_id').references(() => categories.id),
  level: text('level', { enum: LEVELS }).notNull().default('BEGINNER'),
  durationMin: integer('duration_min').notNull().default(60),
  isProLibrary: bool('is_pro_library').notNull().default(true),
  includeSkills: bool('include_skills').notNull().default(true),
  teaserId: text('teaser_id'),
  driveFileId: text('drive_file_id'),
  driveUrl: text('drive_url'),
  driveFileName: text('drive_file_name'),
  status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('DRAFT'),
  createdAt: now('created_at'),
});
export const courseTranslations = sqliteTable('course_translations', {
  id: id(),
  courseId: text('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  subtitle: text('subtitle').notNull(),
  description: text('description').notNull(),
  outcomes: text('outcomes', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
}, (t) => [uniqueIndex('course_tr_unique').on(t.courseId, t.locale), uniqueIndex('course_tr_slug').on(t.locale, t.slug)]);

export const lessons = sqliteTable('lessons', {
  id: id(),
  courseId: text('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull(),
  isFreePreview: bool('is_free_preview').notNull().default(false),
  videoId: text('video_id'),
  durationSec: integer('duration_sec').notNull().default(600),
}, (t) => [index('lessons_course_idx').on(t.courseId, t.sortOrder)]);
export const lessonTranslations = sqliteTable('lesson_translations', {
  id: id(),
  lessonId: text('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  content: text('content').notNull(),
}, (t) => [uniqueIndex('lesson_tr_unique').on(t.lessonId, t.locale)]);

export const courseSkills = sqliteTable('course_skills', {
  courseId: text('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  skillId: text('skill_id').notNull().references(() => skills.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.courseId, t.skillId] })]);

export const lessonProgress = sqliteTable('lesson_progress', {
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  lessonId: text('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  completedAt: ts('completed_at'),
  updatedAt: now('updated_at'),
}, (t) => [primaryKey({ columns: [t.userId, t.lessonId] })]);

// ---------- Tài nguyên vibe coding ----------
export const resources = sqliteTable('resources', {
  id: id(),
  kind: text('kind').notNull().default('REPO'),
  repoUrl: text('repo_url'),
  license: text('license'),
  driveFileId: text('drive_file_id'),
  driveUrl: text('drive_url'),
  driveFileName: text('drive_file_name'),
  isProLibrary: bool('is_pro_library').notNull().default(true),
  status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('DRAFT'),
});
export const resourceTranslations = sqliteTable('resource_translations', {
  id: id(),
  resourceId: text('resource_id').notNull().references(() => resources.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  description: text('description').notNull(),
  setupGuide: text('setup_guide').notNull(),
}, (t) => [uniqueIndex('res_tr_unique').on(t.resourceId, t.locale), uniqueIndex('res_tr_slug').on(t.locale, t.slug)]);

// ---------- Bán hàng ----------
export const products = sqliteTable('products', {
  id: id(),
  type: text('type', { enum: PRODUCT_TYPES }).notNull(),
  skillId: text('skill_id').references(() => skills.id),
  courseId: text('course_id').references(() => courses.id),
  resourceId: text('resource_id').references(() => resources.id),
  priceVnd: integer('price_vnd').notNull(),
  /** Bậc giá đã gán – hệ thống cảnh báo khi đặt giá lệch khoảng của bậc (không chặn) */
  priceTierId: text('price_tier_id').references(() => priceTiers.id, { onDelete: 'set null' }),
  salePriceVnd: integer('sale_price_vnd'),
  saleEndsAt: ts('sale_ends_at'),
  accessDays: integer('access_days'), // null = trọn đời
  isActive: bool('is_active').notNull().default(true),
  isFeatured: bool('is_featured').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
});
export const productTranslations = sqliteTable('product_translations', {
  id: id(),
  productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  description: text('description').notNull(),
}, (t) => [uniqueIndex('prod_tr_unique').on(t.productId, t.locale), uniqueIndex('prod_tr_slug').on(t.locale, t.slug)]);

// Thành phần combo: Product(COMBO) ↔ Course/Skill/Resource (nhiều-nhiều)
export const packageItems = sqliteTable('package_items', {
  id: id(),
  productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  itemType: text('item_type', { enum: RESOURCE_TYPES }).notNull(),
  itemId: text('item_id').notNull(),
}, (t) => [uniqueIndex('pkg_item_unique').on(t.productId, t.itemType, t.itemId), index('pkg_item_lookup').on(t.itemType, t.itemId)]);

// Mã giảm giá (FR-COM-08)
export const coupons = sqliteTable('coupons', {
  id: id(),
  code: text('code').notNull().unique(), // luôn lưu IN HOA
  percentOff: integer('percent_off'), // 1–100
  amountOff: integer('amount_off'), // VND
  minSubtotalVnd: integer('min_subtotal_vnd').notNull().default(0),
  maxUses: integer('max_uses'), // null = không giới hạn
  used: integer('used').notNull().default(0),
  onePerUser: bool('one_per_user').notNull().default(true),
  // Mã riêng của một người (thưởng giới thiệu, đổi XP). null = mã dùng chung.
  assignedUserId: text('assigned_user_id').references(() => users.id, { onDelete: 'cascade' }),
  validFrom: ts('valid_from'),
  validTo: ts('valid_to'),
  isActive: bool('is_active').notNull().default(true),
  note: text('note'),
  createdAt: now('created_at'),
});

export const couponRedemptions = sqliteTable('coupon_redemptions', {
  id: id(),
  couponId: text('coupon_id').notNull().references(() => coupons.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  orderId: text('order_id').notNull(),
  createdAt: now('created_at'),
}, (t) => [index('coupon_red_lookup').on(t.couponId, t.userId)]);

// Nhật ký thông báo đã gửi – khóa duy nhất để tác vụ định kỳ không gửi trùng
export const sentNotifications = sqliteTable('sent_notifications', {
  key: text('key').primaryKey(),
  sentAt: now('sent_at'),
});

export const orders = sqliteTable('orders', {
  id: id(),
  code: text('code').notNull().unique(),
  userId: text('user_id').notNull().references(() => users.id),
  // Đơn mua ghế của doanh nghiệp (FR-B2B-06). null = đơn cá nhân.
  organizationId: text('organization_id').references(() => organizations.id, { onDelete: 'set null' }),
  status: text('status', { enum: ORDER_STATUSES }).notNull().default('PENDING'),
  subtotalVnd: integer('subtotal_vnd').notNull(),
  discountVnd: integer('discount_vnd').notNull().default(0),
  couponCode: text('coupon_code'),
  totalVnd: integer('total_vnd').notNull(),
  paidVnd: integer('paid_vnd').notNull().default(0),
  locale: text('locale').notNull().default('vi'),
  invoiceInfo: text('invoice_info', { mode: 'json' }).$type<Record<string, unknown> | null>(),
  note: text('note'),
  expiresAt: ts('expires_at').notNull(),
  paidAt: ts('paid_at'),
  createdAt: now('created_at'),
}, (t) => [index('orders_status_idx').on(t.status, t.createdAt)]);

export const orderItems = sqliteTable('order_items', {
  id: id(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  productId: text('product_id').notNull().references(() => products.id),
  productType: text('product_type', { enum: PRODUCT_TYPES }).notNull(),
  nameSnapshot: text('name_snapshot').notNull(),
  unitPriceVnd: integer('unit_price_vnd').notNull(),
});

export const payments = sqliteTable('payments', {
  id: id(),
  orderId: text('order_id').references(() => orders.id),
  provider: text('provider').notNull().default('SEPAY'),
  providerTxnId: text('provider_txn_id').notNull().unique(),
  amountVnd: integer('amount_vnd').notNull(),
  code: text('code'),
  accountNumber: text('account_number'),
  referenceCode: text('reference_code'),
  content: text('content'),
  transactionDate: text('transaction_date'),
  matchStatus: text('match_status', { enum: MATCH_STATUSES }).notNull().default('UNMATCHED'),
  matchNote: text('match_note'),
  createdAt: now('created_at'),
});

export const webhookEvents = sqliteTable('webhook_events', {
  id: id(),
  provider: text('provider').notNull(),
  externalId: text('external_id').notNull(),
  verdict: bool('verdict').notNull(),
  receivedAt: now('received_at'),
}, (t) => [uniqueIndex('webhook_unique').on(t.provider, t.externalId)]);

export const entitlements = sqliteTable('entitlements', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  resourceType: text('resource_type', { enum: RESOURCE_TYPES }).notNull(),
  resourceId: text('resource_id').notNull(),
  source: text('source').notNull().default('ORDER'), // ORDER | GRANT | B2B | GIFT | REFERRAL
  orderItemId: text('order_item_id').references(() => orderItems.id),
  // Ghế do doanh nghiệp cấp (UC-18). Thu hồi ghế = đặt revokedAt, ghế trống cấp lại cho người khác.
  organizationId: text('organization_id').references(() => organizations.id, { onDelete: 'set null' }),
  startsAt: now('starts_at'),
  expiresAt: ts('expires_at'),
  revokedAt: ts('revoked_at'),
  note: text('note'),
}, (t) => [
  index('ent_lookup').on(t.userId, t.resourceType, t.resourceId),
  index('ent_org_idx').on(t.organizationId, t.revokedAt),
]);

export const auditLogs = sqliteTable('audit_logs', {
  id: id(),
  actorId: text('actor_id').references(() => users.id),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id').notNull(),
  data: text('data', { mode: 'json' }).$type<unknown>(),
  at: now('at'),
});

export const toolUsages = sqliteTable('tool_usages', {
  id: id(),
  toolId: text('tool_id').notNull(),
  result: text('result').notNull(),
  createdAt: now('created_at'),
});

// Tự động cấp quyền Google Drive sau khi thanh toán (idempotent theo userId + driveFileId)
export const driveGrants = sqliteTable('drive_grants', {
  id: id(),
  orderId: text('order_id').references(() => orders.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  resourceType: text('resource_type', { enum: RESOURCE_TYPES }).notNull(),
  resourceId: text('resource_id').notNull(),
  resourceTitle: text('resource_title').notNull(),
  driveFileId: text('drive_file_id').notNull(),
  driveUrl: text('drive_url').notNull(),
  driveFileName: text('drive_file_name'),
  permissionId: text('permission_id'),
  status: text('status', { enum: DRIVE_GRANT_STATUSES }).notNull().default('PENDING'),
  error: text('error'),
  attempts: integer('attempts').notNull().default(0),
  grantedAt: ts('granted_at'),
  createdAt: now('created_at'),
  updatedAt: now('updated_at'),
}, (t) => [
  uniqueIndex('drive_grant_user_file_unique').on(t.userId, t.driveFileId),
  index('drive_grant_order_idx').on(t.orderId),
  index('drive_grant_status_idx').on(t.status),
]);

// ---------- Bài viết / Blog ----------
export const posts = sqliteTable('posts', {
  id: id(),
  authorId: text('author_id').references(() => users.id),
  categoryId: text('category_id').references(() => categories.id),
  goal: text('goal'),
  coverUrl: text('cover_url'),
  tags: text('tags', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  readingMin: integer('reading_min').notNull().default(5),
  isFeatured: bool('is_featured').notNull().default(false),
  relatedSkillId: text('related_skill_id').references(() => skills.id, { onDelete: 'set null' }),
  status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('DRAFT'),
  publishedAt: ts('published_at'),
  createdAt: now('created_at'),
  updatedAt: now('updated_at'),
}, (t) => [index('posts_status_idx').on(t.status, t.publishedAt)]);

export const postTranslations = sqliteTable('post_translations', {
  id: id(),
  postId: text('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  excerpt: text('excerpt').notNull(),
  content: text('content').notNull(),
  metaTitle: text('meta_title'),
  metaDesc: text('meta_desc'),
}, (t) => [uniqueIndex('post_tr_unique').on(t.postId, t.locale), uniqueIndex('post_tr_slug').on(t.locale, t.slug)]);

// ======================= GIAI ĐOẠN 3 =======================

// ---------- Đối soát định kỳ qua API SePay (FR-COM-14) ----------
// Mỗi lần cron chạy ghi một dòng, để quản trị thấy được lần đối soát nào bắt
// được khoản webhook bị lỡ. Giao dịch mới vẫn ghi vào bảng `payments` cũ và
// idempotent theo `provider_txn_id` (đã unique), nên chạy lại không nhân đôi.
export const reconciliationRuns = sqliteTable('reconciliation_runs', {
  id: id(),
  status: text('status', { enum: RECONCILE_STATUSES }).notNull().default('RUNNING'),
  fromCursor: text('from_cursor'), // id giao dịch SePay cuối của lần chạy trước
  toCursor: text('to_cursor'),
  fetched: integer('fetched').notNull().default(0),
  inserted: integer('inserted').notNull().default(0),
  matched: integer('matched').notNull().default(0),
  unmatched: integer('unmatched').notNull().default(0),
  error: text('error'),
  startedAt: now('started_at'),
  finishedAt: ts('finished_at'),
}, (t) => [index('recon_started_idx').on(t.startedAt)]);

// ---------- Hoàn tiền (FR-COM-15, UC-16) ----------
// Chuyển tiền trả lại do kế toán làm ngoài hệ thống; hệ thống chỉ ghi nhận,
// duyệt, thu hồi entitlement và lưu lịch sử.
export const refundRequests = sqliteTable('refund_requests', {
  id: id(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: text('status', { enum: REFUND_STATUSES }).notNull().default('REQUESTED'),
  reason: text('reason', { enum: REFUND_REASONS }).notNull(),
  reasonDetail: text('reason_detail'),
  requestedVnd: integer('requested_vnd').notNull(),
  approvedVnd: integer('approved_vnd'), // hoàn một phần khi combo đã dùng dở
  // Số tài khoản nhận lại: lưu mã hóa, xóa sau khi hoàn xong (UC-16 điều kiện sau)
  bankAccountEnc: text('bank_account_enc'),
  bankAccountLast4: text('bank_account_last4'),
  bankName: text('bank_name'),
  // Ảnh chụp kết quả kiểm tra điều kiện tự động lúc gửi yêu cầu
  eligibility: text('eligibility', { mode: 'json' }).$type<{
    withinWindow: boolean;
    daysSincePaid: number;
    lessonsDone: number;
    lessonsTotal: number;
    watchedRatio: number;
    hasDownloaded: boolean;
    autoVerdict: 'ELIGIBLE' | 'NEEDS_REVIEW' | 'INELIGIBLE';
    failedRules: string[];
  } | null>(),
  reviewedBy: text('reviewed_by').references(() => users.id),
  reviewedAt: ts('reviewed_at'),
  reviewNote: text('review_note'),
  refundedAt: ts('refunded_at'),
  refundTxnRef: text('refund_txn_ref'), // mã giao dịch kế toán nhập sau khi chuyển trả
  createdAt: now('created_at'),
  updatedAt: now('updated_at'),
}, (t) => [
  index('refund_order_idx').on(t.orderId),
  index('refund_status_idx').on(t.status, t.createdAt),
  index('refund_user_idx').on(t.userId),
]);

// ---------- Giới thiệu bạn bè (FR-GRW-01) ----------
export const referralCodes = sqliteTable('referral_codes', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  code: text('code').notNull(), // luôn lưu IN HOA
  createdAt: now('created_at'),
}, (t) => [
  uniqueIndex('referral_code_user_unique').on(t.userId),
  uniqueIndex('referral_code_unique').on(t.code),
]);

// Một người mới chỉ được ghi nhận cho đúng một người giới thiệu.
export const referrals = sqliteTable('referrals', {
  id: id(),
  referrerUserId: text('referrer_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  invitedUserId: text('invited_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  status: text('status', { enum: REFERRAL_STATUSES }).notNull().default('PENDING'),
  firstOrderId: text('first_order_id').references(() => orders.id, { onDelete: 'set null' }),
  qualifiedAt: ts('qualified_at'), // khi đơn đầu của bạn mới được thanh toán
  rewardedAt: ts('rewarded_at'),
  voidReason: text('void_reason'), // vd: đơn bị hoàn tiền → hủy thưởng
  createdAt: now('created_at'),
}, (t) => [
  uniqueIndex('referral_invited_unique').on(t.invitedUserId),
  index('referral_referrer_idx').on(t.referrerUserId, t.status),
]);

// Thưởng cho người giới thiệu: 1 skill tự chọn ≤ 49k, hoặc credit/mã giảm giá.
export const referralRewards = sqliteTable('referral_rewards', {
  id: id(),
  referralId: text('referral_id').notNull().references(() => referrals.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: REFERRAL_REWARD_KINDS }).notNull(),
  status: text('status', { enum: REFERRAL_REWARD_STATUSES }).notNull().default('PENDING'),
  maxValueVnd: integer('max_value_vnd'), // trần giá skill được chọn (49_000)
  couponId: text('coupon_id').references(() => coupons.id, { onDelete: 'set null' }),
  skillId: text('skill_id').references(() => skills.id, { onDelete: 'set null' }), // skill đã chọn
  entitlementId: text('entitlement_id').references(() => entitlements.id, { onDelete: 'set null' }),
  creditVnd: integer('credit_vnd'),
  claimedAt: ts('claimed_at'),
  createdAt: now('created_at'),
}, (t) => [
  uniqueIndex('referral_reward_unique').on(t.referralId),
  index('referral_reward_user_idx').on(t.userId, t.status),
]);

// ---------- Trò chơi hóa (FR-GAM-01…06) ----------
export const gamificationProfiles = sqliteTable('gamification_profiles', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  xp: integer('xp').notNull().default(0),
  xpSpent: integer('xp_spent').notNull().default(0),
  level: text('level', { enum: GAM_LEVELS }).notNull().default('NEWCOMER'),
  streakDays: integer('streak_days').notNull().default(0),
  longestStreak: integer('longest_streak').notNull().default(0),
  lastActiveDay: text('last_active_day'), // 'YYYY-MM-DD' theo giờ Việt Nam
  publicProfile: bool('public_profile').notNull().default(false),
  publicSlug: text('public_slug'), // /u/<slug>; null = chưa bật
  updatedAt: now('updated_at'),
}, (t) => [
  uniqueIndex('gam_public_slug_unique').on(t.publicSlug),
  index('gam_xp_idx').on(t.xp),
]);

// Khóa duy nhất (userId, kind, refId) để hoàn thành lại một bài không cộng XP hai lần.
export const xpEvents = sqliteTable('xp_events', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: XP_KINDS }).notNull(),
  amount: integer('amount').notNull(),
  refId: text('ref_id').notNull(),
  day: text('day').notNull(), // 'YYYY-MM-DD' – tính chuỗi ngày và bảng xếp hạng tuần
  createdAt: now('created_at'),
}, (t) => [
  uniqueIndex('xp_once_unique').on(t.userId, t.kind, t.refId),
  index('xp_user_day_idx').on(t.userId, t.day),
  index('xp_day_idx').on(t.day),
]);

// Định nghĩa huy hiệu là hằng số thuần trong domain/badges.ts; đây chỉ lưu ai đã nhận.
export const userBadges = sqliteTable('user_badges', {
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  badgeCode: text('badge_code').notNull(),
  awardedAt: now('awarded_at'),
}, (t) => [primaryKey({ columns: [t.userId, t.badgeCode] })]);

// Đổi XP lấy mã giảm giá (FR-GAM-06): 1.000 XP = mã giảm 20% một skill pack.
export const xpRedemptions = sqliteTable('xp_redemptions', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  xpSpent: integer('xp_spent').notNull(),
  couponId: text('coupon_id').references(() => coupons.id, { onDelete: 'set null' }),
  createdAt: now('created_at'),
}, (t) => [index('xp_redeem_user_idx').on(t.userId, t.createdAt)]);

// ---------- Thử thách 21 ngày (mục 3.12 – P2, chỉ bật sau khi pháp lý xác nhận) ----------
// Schema dựng sẵn để không phải đập đi. Hệ thống KHÔNG tự chuyển tiền cọc:
// ngày 22 chỉ xuất danh sách người đủ điều kiện hoàn cọc cho kế toán.
export const challenges = sqliteTable('challenges', {
  id: id(),
  slug: text('slug').notNull().unique(),
  depositVnd: integer('deposit_vnd').notNull().default(0),
  days: integer('days').notNull().default(21),
  deferralsAllowed: integer('deferrals_allowed').notNull().default(1), // 1 lần xin lùi có lý do
  isActive: bool('is_active').notNull().default(false),
  createdAt: now('created_at'),
});

export const challengeTranslations = sqliteTable('challenge_translations', {
  id: id(),
  challengeId: text('challenge_id').notNull().references(() => challenges.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  rules: text('rules').notNull(), // quy chế người học phải tích đồng ý trước khi trả cọc
}, (t) => [uniqueIndex('challenge_tr_unique').on(t.challengeId, t.locale)]);

export const challengeCohorts = sqliteTable('challenge_cohorts', {
  id: id(),
  challengeId: text('challenge_id').notNull().references(() => challenges.id, { onDelete: 'cascade' }),
  startDate: text('start_date').notNull(), // 'YYYY-MM-DD'
  endDate: text('end_date').notNull(),
  rulesVersion: text('rules_version').notNull().default('v1'),
  isActive: bool('is_active').notNull().default(false),
  createdAt: now('created_at'),
}, (t) => [uniqueIndex('cohort_unique').on(t.challengeId, t.startDate)]);

export const challengeDays = sqliteTable('challenge_days', {
  id: id(),
  cohortId: text('cohort_id').notNull().references(() => challengeCohorts.id, { onDelete: 'cascade' }),
  dayIndex: integer('day_index').notNull(), // 1…21
  lessonId: text('lesson_id').references(() => lessons.id, { onDelete: 'set null' }), // bài 10–15 phút
  opensAt: ts('opens_at').notNull(),
  dueAt: ts('due_at').notNull(), // 23:59 giờ Việt Nam
}, (t) => [uniqueIndex('challenge_day_unique').on(t.cohortId, t.dayIndex)]);

export const challengeEnrollments = sqliteTable('challenge_enrollments', {
  id: id(),
  cohortId: text('cohort_id').notNull().references(() => challengeCohorts.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  orderId: text('order_id').references(() => orders.id, { onDelete: 'set null' }),
  depositVnd: integer('deposit_vnd').notNull().default(0),
  agreedRulesAt: ts('agreed_rules_at').notNull(),
  agreedRulesVersion: text('agreed_rules_version').notNull(),
  status: text('status', { enum: CHALLENGE_ENROLLMENT_STATUSES }).notNull().default('ENROLLED'),
  completedDays: integer('completed_days').notNull().default(0),
  deferralsUsed: integer('deferrals_used').notNull().default(0),
  refundListedAt: ts('refund_listed_at'), // ngày 22: đã xuất cho kế toán
  createdAt: now('created_at'),
}, (t) => [
  uniqueIndex('enrollment_unique').on(t.cohortId, t.userId),
  index('enrollment_user_idx').on(t.userId),
]);

export const challengeSubmissions = sqliteTable('challenge_submissions', {
  id: id(),
  enrollmentId: text('enrollment_id').notNull().references(() => challengeEnrollments.id, { onDelete: 'cascade' }),
  dayIndex: integer('day_index').notNull(),
  kind: text('kind', { enum: CHALLENGE_SUBMISSION_KINDS }).notNull(),
  content: text('content').notNull(), // văn bản, link hoặc URL ảnh
  status: text('status', { enum: CHALLENGE_SUBMISSION_STATUSES }).notNull().default('PENDING'),
  deferred: bool('deferred').notNull().default(false),
  deferReason: text('defer_reason'),
  reviewedBy: text('reviewed_by').references(() => users.id),
  reviewedAt: ts('reviewed_at'),
  reviewNote: text('review_note'),
  submittedAt: now('submitted_at'),
}, (t) => [
  uniqueIndex('submission_unique').on(t.enrollmentId, t.dayIndex),
  index('submission_status_idx').on(t.status),
]);

// ---------- Doanh nghiệp / Nhóm (FR-B2B-01…06, UC-18) ----------
export const organizations = sqliteTable('organizations', {
  id: id(),
  name: text('name').notNull(),
  taxCode: text('tax_code'),
  address: text('address'),
  invoiceEmail: text('invoice_email'),
  contactPhone: text('contact_phone'),
  ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
  seatsTotal: integer('seats_total').notNull().default(0), // ghế đã mua; ghế đã dùng đếm từ entitlements
  /**
   * Gói mà mỗi ghế mở ra. Khai báo thẳng ở đây vì suy từ "đơn B2B đã trả gần nhất"
   * sẽ sai khi một tổ chức mua nhiều gói khác nhau. Bỏ trống → quay về cách suy cũ.
   */
  seatProductId: text('seat_product_id').references(() => products.id, { onDelete: 'set null' }),
  status: text('status', { enum: ORG_STATUSES }).notNull().default('ACTIVE'),
  note: text('note'),
  createdAt: now('created_at'),
  updatedAt: now('updated_at'),
}, (t) => [index('org_status_idx').on(t.status)]);

export const organizationMembers = sqliteTable('organization_members', {
  id: id(),
  organizationId: text('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId: text('user_id').references(() => users.id, { onDelete: 'set null' }), // null khi còn là lời mời
  email: text('email').notNull(),
  role: text('role', { enum: ORG_MEMBER_ROLES }).notNull().default('MEMBER'),
  status: text('status', { enum: ORG_MEMBER_STATUSES }).notNull().default('INVITED'),
  inviteTokenHash: text('invite_token_hash'), // chỉ lưu băm, link mời chứa token gốc
  inviteExpiresAt: ts('invite_expires_at'),
  invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
  invitedAt: now('invited_at'),
  acceptedAt: ts('accepted_at'),
  revokedAt: ts('revoked_at'),
}, (t) => [
  uniqueIndex('org_member_email_unique').on(t.organizationId, t.email),
  uniqueIndex('org_invite_token_unique').on(t.inviteTokenHash),
  index('org_member_status_idx').on(t.organizationId, t.status),
  index('org_member_user_idx').on(t.userId),
]);

/**
 * Token cho máy gọi vào API (AI tự thêm bài, thêm gói, tải ảnh).
 *
 * KHÔNG lưu token thô – chỉ lưu băm SHA-256. Token gốc hiện đúng MỘT LẦN lúc tạo;
 * mất thì tạo cái mới chứ không xem lại được. `prefix` là 8 ký tự đầu, chỉ để
 * người quản trị nhận ra token nào trong danh sách.
 *
 * `expiresAt` bắt buộc: token vĩnh viễn mà lộ thì lộ mãi mãi.
 */
export const apiTokens = sqliteTable('api_tokens', {
  id: id(),
  name: text('name').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  prefix: text('prefix').notNull(),
  scopes: text('scopes', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  lastUsedAt: ts('last_used_at'),
  lastUsedIp: text('last_used_ip'),
  useCount: integer('use_count').notNull().default(0),
  expiresAt: ts('expires_at').notNull(),
  revokedAt: ts('revoked_at'),
  revokedReason: text('revoked_reason'),
  createdAt: now('created_at'),
}, (t) => [index('api_token_active_idx').on(t.revokedAt, t.expiresAt)]);

// ---------- Bậc giá (bảng so sánh của SRS mục giá) ----------
// Là DỮ LIỆU, không phải hằng số trong code: đổi chiến lược giá không cần deploy.
export const priceTiers = sqliteTable('price_tiers', {
  id: id(),
  key: text('key').notNull().unique(), // free | basic | deep | combo | pro | repo | enterprise
  minVnd: integer('min_vnd').notNull().default(0),
  maxVnd: integer('max_vnd'), // null = bậc cao nhất, không trần
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: bool('is_active').notNull().default(true),
}, (t) => [index('price_tier_order_idx').on(t.sortOrder)]);

export const priceTierTranslations = sqliteTable('price_tier_translations', {
  id: id(),
  tierId: text('tier_id').notNull().references(() => priceTiers.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  name: text('name').notNull(),
  audience: text('audience').notNull().default(''), // "Dành cho" trong bảng bậc giá
}, (t) => [uniqueIndex('price_tier_tr_unique').on(t.tierId, t.locale)]);

/**
 * Cấu hình một combo: thành viên mô tả bằng LUẬT, giá suy ra từ giá thành phần.
 *
 * Luật KHÔNG áp lúc kiểm tra quyền. Nó được kết tinh xuống `package_items` qua một
 * lần đồng bộ có người bấm (`lastSyncedAt`), nên quyền của người đã mua không tự
 * thay đổi sau lưng họ và module `access` giữ nguyên cách đọc cũ.
 */
export const bundleConfigs = sqliteTable('bundle_configs', {
  id: id(),
  productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  mode: text('mode', { enum: BUNDLE_MODES }).notNull().default('MANUAL'),

  // Tiêu chí chọn thành viên. Rỗng = không lọc theo tiêu chí đó.
  categoryKeys: text('category_keys', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  professions: text('professions', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  goals: text('goals', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  levels: text('levels', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  itemTypes: text('item_types', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  includeFree: bool('include_free').notNull().default(false),
  /** Loại trừ đích danh – chỗ diễn đạt "cả nhóm TRỪ bộ mẫu thương hiệu" */
  excludeProductIds: text('exclude_product_ids', { mode: 'json' }).$type<string[]>().notNull().$defaultFn(() => []),
  maxItems: integer('max_items'),
  sortBy: text('sort_by', { enum: BUNDLE_SORTS }).notNull().default('PRICE_DESC'),

  // Quy tắc giá
  strategy: text('strategy', { enum: PRICE_STRATEGIES }).notNull().default('MANUAL'),
  discountPercent: integer('discount_percent').notNull().default(40),
  perItemVnd: integer('per_item_vnd').notNull().default(0),
  roundToVnd: integer('round_to_vnd').notNull().default(10_000),
  floorVnd: integer('floor_vnd'),
  capVnd: integer('cap_vnd'),

  lastSyncedAt: ts('last_synced_at'),
  lastSyncedCount: integer('last_synced_count').notNull().default(0),
  updatedAt: now('updated_at'),
}, (t) => [uniqueIndex('bundle_config_product_unique').on(t.productId)]);

// Form "Wyskil cho doanh nghiệp" (FR-B2B-05) → đội kinh doanh báo giá.
export const organizationLeads = sqliteTable('organization_leads', {
  id: id(),
  companyName: text('company_name').notNull(),
  contactName: text('contact_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  seats: integer('seats'),
  note: text('note'),
  locale: text('locale').notNull().default('vi'),
  status: text('status', { enum: ORG_LEAD_STATUSES }).notNull().default('NEW'),
  createdAt: now('created_at'),
}, (t) => [index('org_lead_status_idx').on(t.status, t.createdAt)]);
