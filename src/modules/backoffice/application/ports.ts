import type { Role } from '@/modules/identity/domain/user';
import type { OrderStatus } from '@/modules/commerce/domain/order';

export interface Actor { id: string; email: string; role: Role }

export interface DashboardStats { revenue1: number; revenue7: number; revenue30: number; pendingOrders: number; unmatchedPayments: number; users: number; subscribers: number; topSellers: { name: string; n: number }[] }
export interface AdminOrderRow {
  id: string; code: string; email: string; status: OrderStatus; totalVnd: number; paidVnd: number; createdAt: Date; note: string | null;
  driveSummary?: { total: number; granted: number; failed: number; skipped: number };
}
export interface UnmatchedPayment { id: string; amountVnd: number; code: string | null; matchNote: string | null; content: string | null; transactionDate: string | null; matchStatus: string; orderId: string | null }
export interface SkillAdminRow { id: string; titleVi: string | null; locales: string[]; accessMode: string; status: string; copies: number; price: number | null }
export interface SkillTextInput { title: string; slug: string; summary: string; problem: string; audience: string; prerequisites: string; promptBody: string; exampleOutput: string; whenNotToUseAI: string; metaTitle: string | null; metaDesc: string | null }
export interface SkillInput {
  id?: string; categoryId: string | null; level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'; estMinutes: number; accessMode: 'FREE' | 'PREVIEW' | 'PAID';
  isProLibrary: boolean; aiTools: string[]; goals: string[]; status: 'DRAFT' | 'REVIEW' | 'PUBLISHED' | 'ARCHIVED'; videoId: string | null; teaserId: string | null;
  driveUrl: string | null; driveFileId: string | null; driveFileName: string | null;
  priceVnd: number; texts: Partial<Record<'vi' | 'en', SkillTextInput>>;
}

export interface AdminUserEntitlement {
  id: string; resourceType: string; resourceId: string; expiresAt: Date | null; source: string; note: string | null;
}
export interface AdminUserRow {
  id: string; email: string; name: string; role: Role; profession: string | null; createdAt: Date;
  activeEntitlements: AdminUserEntitlement[];
}
export interface GrantEntitlementInput {
  userId: string; resourceType: 'COURSE' | 'SKILL' | 'RESOURCE' | 'MEMBERSHIP'; resourceId: string; expiresAt: Date | null; note: string;
}
export interface AuditLogRow {
  id: string; actorEmail: string | null; action: string; entity: string; entityId: string; data: unknown; at: Date;
}

export interface BackofficeRepository {
  stats(): Promise<DashboardStats>;
  orders(status?: OrderStatus): Promise<AdminOrderRow[]>;
  skills(): Promise<SkillAdminRow[]>;
  skillForEdit(id: string): Promise<(Omit<SkillInput, 'texts'> & { texts: Partial<Record<'vi' | 'en', SkillTextInput>> }) | null>;
  categories(): Promise<{ id: string; name: string }[]>;
  saveSkill(input: SkillInput): Promise<string>;
  users(limit?: number): Promise<AdminUserRow[]>;
  updateUserRole(userId: string, role: Role): Promise<void>;
  grantEntitlement(input: GrantEntitlementInput): Promise<string>;
  revokeEntitlement(entitlementId: string, note: string): Promise<void>;
  auditLogs(limit?: number): Promise<AuditLogRow[]>;
  audit(actorId: string, action: string, entity: string, entityId: string, data?: unknown): Promise<void>;
}

/** Ghi trong một transaction: đơn + cấp quyền + giao dịch */
export interface AdminTxRepos {
  findOrderById(id: string): Promise<{ id: string; code: string; totalVnd: number; paidVnd: number; status: OrderStatus } | null>;
  findOrderByCode(code: string): Promise<{ id: string; code: string; totalVnd: number; paidVnd: number; status: OrderStatus } | null>;
  fulfill(orderId: string, paidVnd: number): Promise<boolean>;
  refundOrder(orderId: string, note: string): Promise<boolean>;
  setPartial(orderId: string, paidVnd: number): Promise<void>;
  setNote(orderId: string, note: string): Promise<void>;
  findPayment(id: string): Promise<UnmatchedPayment | null>;
  resolvePayment(id: string, input: { orderId?: string; note: string }): Promise<void>;
}
export type AdminUow = <T>(fn: (r: AdminTxRepos) => Promise<T>) => Promise<T>;
export interface PaymentQueries { listUnmatched(limit: number): Promise<UnmatchedPayment[]> }

// ---------- Khóa học / bài học ----------
export interface CourseTextInput { title: string; slug: string; subtitle: string; description: string; outcomes: string[] }
export interface CourseInput {
  id?: string; categoryId: string | null; level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'; durationMin: number; isProLibrary: boolean; includeSkills: boolean;
  teaserId: string | null; driveUrl: string | null; driveFileId: string | null; driveFileName: string | null;
  status: 'DRAFT' | 'REVIEW' | 'PUBLISHED' | 'ARCHIVED'; priceVnd: number; skillIds: string[];
  texts: Partial<Record<'vi' | 'en', CourseTextInput>>;
}
export interface LessonTextInput { title: string; slug: string; content: string }
export interface LessonInput { id?: string; courseId: string; sortOrder: number; isFreePreview: boolean; videoId: string | null; durationSec: number; texts: Partial<Record<'vi' | 'en', LessonTextInput>> }
export interface CourseAdminRow { id: string; titleVi: string | null; locales: string[]; status: string; lessons: number; price: number | null }

// ---------- Tài nguyên ----------
export interface ResourceTextInput { title: string; slug: string; description: string; setupGuide: string }
export interface ResourceInput {
  id?: string; kind: string; repoUrl: string | null; license: string | null; isProLibrary: boolean;
  status: 'DRAFT' | 'REVIEW' | 'PUBLISHED' | 'ARCHIVED'; priceVnd: number;
  driveUrl: string | null; driveFileId: string | null; driveFileName: string | null;
  texts: Partial<Record<'vi' | 'en', ResourceTextInput>>;
}
export interface ResourceAdminRow { id: string; titleVi: string | null; kind: string; locales: string[]; status: string; hasDrive: boolean; price: number | null }

// ---------- Sản phẩm (combo, Pro) ----------
export interface ProductTextInput { name: string; slug: string; description: string }
export interface ProductInput {
  id?: string; type: 'COMBO' | 'MEMBERSHIP'; priceVnd: number; salePriceVnd: number | null; saleEndsAt: Date | null; accessDays: number | null;
  isActive: boolean; isFeatured: boolean; sortOrder: number; items: { type: 'COURSE' | 'SKILL' | 'RESOURCE'; id: string }[];
  texts: Partial<Record<'vi' | 'en', ProductTextInput>>;
}
export interface ProductAdminRow { id: string; type: string; nameVi: string | null; priceVnd: number; salePriceVnd: number | null; accessDays: number | null; isActive: boolean; items: number }
export interface CatalogOption { type: 'COURSE' | 'SKILL' | 'RESOURCE'; id: string; title: string; priceVnd: number | null }

// ---------- Mã giảm giá ----------
export interface CouponInput { code: string; percentOff: number | null; amountOff: number | null; minSubtotalVnd: number; maxUses: number | null; onePerUser: boolean; validFrom: Date | null; validTo: Date | null; note: string | null }
export interface CouponAdminRow extends CouponInput { id: string; used: number; isActive: boolean }

// ---------- Bài viết / Blog ----------
export interface PostTextInput { title: string; slug: string; excerpt: string; content: string; metaTitle: string | null; metaDesc: string | null }
export interface PostInput {
  id?: string; authorId?: string | null; categoryId: string | null; goal: string | null; coverUrl: string | null; tags: string[];
  readingMin: number; isFeatured: boolean; relatedSkillId: string | null;
  status: 'DRAFT' | 'REVIEW' | 'PUBLISHED' | 'ARCHIVED';
  texts: Partial<Record<'vi' | 'en', PostTextInput>>;
}
export interface PostAdminRow {
  id: string; titleVi: string | null; locales: string[]; status: string; goal: string | null;
  readingMin: number; isFeatured: boolean; publishedAt: Date | null;
}

export interface ContentRepository {
  courses(): Promise<CourseAdminRow[]>;
  courseForEdit(id: string): Promise<(CourseInput & { lessons: (LessonInput & { id: string })[] }) | null>;
  saveCourse(input: CourseInput): Promise<string>;
  saveLesson(input: LessonInput): Promise<string>;
  deleteLesson(id: string): Promise<void>;
  resources(): Promise<ResourceAdminRow[]>;
  resourceForEdit(id: string): Promise<ResourceInput | null>;
  saveResource(input: ResourceInput): Promise<string>;
  posts(): Promise<PostAdminRow[]>;
  postForEdit(id: string): Promise<PostInput | null>;
  savePost(input: PostInput): Promise<string>;
  deletePost(id: string): Promise<void>;
  products(): Promise<ProductAdminRow[]>;
  productForEdit(id: string): Promise<ProductInput | null>;
  saveProduct(input: ProductInput): Promise<string>;
  catalogOptions(): Promise<CatalogOption[]>;
  coupons(): Promise<CouponAdminRow[]>;
  couponExists(code: string): Promise<boolean>;
  createCoupon(input: CouponInput): Promise<string>;
  setCouponActive(id: string, active: boolean): Promise<void>;
}
