// Wyskil – mô hình dữ liệu (SRS v2.0, mục 6). Bản dịch lưu ở bảng *_translations riêng.
import {
  pgTable, pgEnum, text, integer, boolean, timestamp, jsonb, primaryKey, uniqueIndex, index,
} from 'drizzle-orm/pg-core';
import { createId } from './id';

const id = () => text('id').primaryKey().$defaultFn(createId);
const now = (name: string) => timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const roleEnum = pgEnum('role', ['MEMBER', 'EDITOR', 'SUPPORT', 'ADMIN']);
export const publishEnum = pgEnum('publish_status', ['DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED']);
export const levelEnum = pgEnum('level', ['BEGINNER', 'INTERMEDIATE', 'ADVANCED']);
export const accessModeEnum = pgEnum('access_mode', ['FREE', 'PREVIEW', 'PAID']);
export const productTypeEnum = pgEnum('product_type', ['SKILL', 'COURSE', 'RESOURCE', 'COMBO', 'MEMBERSHIP']);
export const resourceTypeEnum = pgEnum('resource_type', ['COURSE', 'SKILL', 'RESOURCE', 'PACKAGE', 'MEMBERSHIP']);
export const orderStatusEnum = pgEnum('order_status', ['PENDING', 'PARTIAL', 'PAID', 'EXPIRED', 'CANCELLED', 'REFUNDED']);
export const matchStatusEnum = pgEnum('match_status', ['MATCHED', 'UNMATCHED', 'RESOLVED']);

// ---------- Người dùng ----------
export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash'),
  role: roleEnum('role').notNull().default('MEMBER'),
  preferredLocale: text('preferred_locale').notNull().default('vi'),
  profession: text('profession'),
  createdAt: now('created_at'),
});

export const sessions = pgTable('sessions', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  userAgent: text('user_agent'),
  ip: text('ip'),
  createdAt: now('created_at'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, (t) => [index('sessions_user_idx').on(t.userId)]);

export const consents = pgTable('consents', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').notNull(), // TERMS | PRIVACY | MARKETING
  version: text('version').notNull(),
  acceptedAt: now('accepted_at'),
});

export const subscribers = pgTable('subscribers', {
  id: id(),
  email: text('email').notNull().unique(),
  locale: text('locale').notNull().default('vi'),
  source: text('source'),
  consentAt: now('consent_at'),
});

// ---------- Danh mục ----------
export const categories = pgTable('categories', {
  id: id(),
  key: text('key').notNull().unique(),
  sortOrder: integer('sort_order').notNull().default(0),
});
export const categoryTranslations = pgTable('category_translations', {
  id: id(),
  categoryId: text('category_id').notNull().references(() => categories.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
}, (t) => [uniqueIndex('cat_tr_unique').on(t.categoryId, t.locale), uniqueIndex('cat_tr_slug').on(t.locale, t.slug)]);

// ---------- Skill ----------
export const skills = pgTable('skills', {
  id: id(),
  categoryId: text('category_id').references(() => categories.id),
  level: levelEnum('level').notNull().default('BEGINNER'),
  estMinutes: integer('est_minutes').notNull().default(10),
  accessMode: accessModeEnum('access_mode').notNull().default('PAID'),
  isProLibrary: boolean('is_pro_library').notNull().default(true),
  aiTools: text('ai_tools').array().notNull().default([]),
  professions: text('professions').array().notNull().default([]),
  version: integer('version').notNull().default(1),
  status: publishEnum('status').notNull().default('DRAFT'),
  videoId: text('video_id'),
  teaserId: text('teaser_id'),
  copies: integer('copies').notNull().default(0),
  createdAt: now('created_at'),
  updatedAt: now('updated_at'),
});
export const skillTranslations = pgTable('skill_translations', {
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
export const courses = pgTable('courses', {
  id: id(),
  categoryId: text('category_id').references(() => categories.id),
  level: levelEnum('level').notNull().default('BEGINNER'),
  durationMin: integer('duration_min').notNull().default(60),
  isProLibrary: boolean('is_pro_library').notNull().default(true),
  includeSkills: boolean('include_skills').notNull().default(true),
  teaserId: text('teaser_id'),
  status: publishEnum('status').notNull().default('DRAFT'),
  createdAt: now('created_at'),
});
export const courseTranslations = pgTable('course_translations', {
  id: id(),
  courseId: text('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  subtitle: text('subtitle').notNull(),
  description: text('description').notNull(),
  outcomes: text('outcomes').array().notNull().default([]),
}, (t) => [uniqueIndex('course_tr_unique').on(t.courseId, t.locale), uniqueIndex('course_tr_slug').on(t.locale, t.slug)]);

export const lessons = pgTable('lessons', {
  id: id(),
  courseId: text('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull(),
  isFreePreview: boolean('is_free_preview').notNull().default(false),
  videoId: text('video_id'),
  durationSec: integer('duration_sec').notNull().default(600),
}, (t) => [index('lessons_course_idx').on(t.courseId, t.sortOrder)]);
export const lessonTranslations = pgTable('lesson_translations', {
  id: id(),
  lessonId: text('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  content: text('content').notNull(),
}, (t) => [uniqueIndex('lesson_tr_unique').on(t.lessonId, t.locale)]);

export const courseSkills = pgTable('course_skills', {
  courseId: text('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  skillId: text('skill_id').notNull().references(() => skills.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.courseId, t.skillId] })]);

export const lessonProgress = pgTable('lesson_progress', {
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  lessonId: text('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  updatedAt: now('updated_at'),
}, (t) => [primaryKey({ columns: [t.userId, t.lessonId] })]);

// ---------- Tài nguyên vibe coding ----------
export const resources = pgTable('resources', {
  id: id(),
  kind: text('kind').notNull().default('REPO'),
  repoUrl: text('repo_url'),
  license: text('license'),
  isProLibrary: boolean('is_pro_library').notNull().default(true),
  status: publishEnum('status').notNull().default('DRAFT'),
});
export const resourceTranslations = pgTable('resource_translations', {
  id: id(),
  resourceId: text('resource_id').notNull().references(() => resources.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  description: text('description').notNull(),
  setupGuide: text('setup_guide').notNull(),
}, (t) => [uniqueIndex('res_tr_unique').on(t.resourceId, t.locale), uniqueIndex('res_tr_slug').on(t.locale, t.slug)]);

// ---------- Bán hàng ----------
export const products = pgTable('products', {
  id: id(),
  type: productTypeEnum('type').notNull(),
  skillId: text('skill_id').references(() => skills.id),
  courseId: text('course_id').references(() => courses.id),
  resourceId: text('resource_id').references(() => resources.id),
  priceVnd: integer('price_vnd').notNull(),
  salePriceVnd: integer('sale_price_vnd'),
  saleEndsAt: timestamp('sale_ends_at', { withTimezone: true }),
  accessDays: integer('access_days'), // null = trọn đời
  isActive: boolean('is_active').notNull().default(true),
  isFeatured: boolean('is_featured').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
});
export const productTranslations = pgTable('product_translations', {
  id: id(),
  productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  description: text('description').notNull(),
}, (t) => [uniqueIndex('prod_tr_unique').on(t.productId, t.locale), uniqueIndex('prod_tr_slug').on(t.locale, t.slug)]);

// Thành phần combo: Product(COMBO) ↔ Course/Skill/Resource (nhiều-nhiều)
export const packageItems = pgTable('package_items', {
  id: id(),
  productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  itemType: resourceTypeEnum('item_type').notNull(),
  itemId: text('item_id').notNull(),
}, (t) => [uniqueIndex('pkg_item_unique').on(t.productId, t.itemType, t.itemId), index('pkg_item_lookup').on(t.itemType, t.itemId)]);

// Mã giảm giá (FR-COM-08)
export const coupons = pgTable('coupons', {
  id: id(),
  code: text('code').notNull().unique(), // luôn lưu IN HOA
  percentOff: integer('percent_off'), // 1–100
  amountOff: integer('amount_off'), // VND
  minSubtotalVnd: integer('min_subtotal_vnd').notNull().default(0),
  maxUses: integer('max_uses'), // null = không giới hạn
  used: integer('used').notNull().default(0),
  onePerUser: boolean('one_per_user').notNull().default(true),
  validFrom: timestamp('valid_from', { withTimezone: true }),
  validTo: timestamp('valid_to', { withTimezone: true }),
  isActive: boolean('is_active').notNull().default(true),
  note: text('note'),
  createdAt: now('created_at'),
});

export const couponRedemptions = pgTable('coupon_redemptions', {
  id: id(),
  couponId: text('coupon_id').notNull().references(() => coupons.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  orderId: text('order_id').notNull(),
  createdAt: now('created_at'),
}, (t) => [index('coupon_red_lookup').on(t.couponId, t.userId)]);

// Nhật ký thông báo đã gửi – khóa duy nhất để tác vụ định kỳ không gửi trùng
export const sentNotifications = pgTable('sent_notifications', {
  key: text('key').primaryKey(),
  sentAt: now('sent_at'),
});

export const orders = pgTable('orders', {
  id: id(),
  code: text('code').notNull().unique(),
  userId: text('user_id').notNull().references(() => users.id),
  status: orderStatusEnum('status').notNull().default('PENDING'),
  subtotalVnd: integer('subtotal_vnd').notNull(),
  discountVnd: integer('discount_vnd').notNull().default(0),
  couponCode: text('coupon_code'),
  totalVnd: integer('total_vnd').notNull(),
  paidVnd: integer('paid_vnd').notNull().default(0),
  locale: text('locale').notNull().default('vi'),
  invoiceInfo: jsonb('invoice_info'),
  note: text('note'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: now('created_at'),
}, (t) => [index('orders_status_idx').on(t.status, t.createdAt)]);

export const orderItems = pgTable('order_items', {
  id: id(),
  orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  productId: text('product_id').notNull().references(() => products.id),
  productType: productTypeEnum('product_type').notNull(),
  nameSnapshot: text('name_snapshot').notNull(),
  unitPriceVnd: integer('unit_price_vnd').notNull(),
});

export const payments = pgTable('payments', {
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
  matchStatus: matchStatusEnum('match_status').notNull().default('UNMATCHED'),
  matchNote: text('match_note'),
  createdAt: now('created_at'),
});

export const webhookEvents = pgTable('webhook_events', {
  id: id(),
  provider: text('provider').notNull(),
  externalId: text('external_id').notNull(),
  verdict: boolean('verdict').notNull(),
  receivedAt: now('received_at'),
}, (t) => [uniqueIndex('webhook_unique').on(t.provider, t.externalId)]);

export const entitlements = pgTable('entitlements', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  resourceType: resourceTypeEnum('resource_type').notNull(),
  resourceId: text('resource_id').notNull(),
  source: text('source').notNull().default('ORDER'), // ORDER | GRANT | B2B | GIFT
  orderItemId: text('order_item_id').references(() => orderItems.id),
  startsAt: now('starts_at'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  note: text('note'),
}, (t) => [index('ent_lookup').on(t.userId, t.resourceType, t.resourceId)]);

export const auditLogs = pgTable('audit_logs', {
  id: id(),
  actorId: text('actor_id').references(() => users.id),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id').notNull(),
  data: jsonb('data'),
  at: now('at'),
});

export const toolUsages = pgTable('tool_usages', {
  id: id(),
  toolId: text('tool_id').notNull(),
  result: text('result').notNull(),
  createdAt: now('created_at'),
});
