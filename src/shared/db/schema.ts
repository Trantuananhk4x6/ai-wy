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
  source: text('source').notNull().default('ORDER'), // ORDER | GRANT | B2B | GIFT
  orderItemId: text('order_item_id').references(() => orderItems.id),
  startsAt: now('starts_at'),
  expiresAt: ts('expires_at'),
  revokedAt: ts('revoked_at'),
  note: text('note'),
}, (t) => [index('ent_lookup').on(t.userId, t.resourceType, t.resourceId)]);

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
