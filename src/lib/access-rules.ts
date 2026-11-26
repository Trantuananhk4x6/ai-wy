// Quy tắc quyền truy cập thuần (không phụ thuộc DB) – SRS mục 6.2. Có test riêng.
export type ResType = 'COURSE' | 'SKILL' | 'RESOURCE' | 'PACKAGE' | 'MEMBERSHIP';

export interface EntitlementLite {
  resourceType: ResType;
  resourceId: string;
  startsAt: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
}

export interface AccessContext {
  entitlements: EntitlementLite[];
  /** combo (productId) → danh sách thành phần */
  packageItems: { productId: string; itemType: ResType; itemId: string }[];
  /** skill thuộc những khóa nào (chỉ khóa bật includeSkills) */
  coursesContainingSkill?: string[];
}

export interface Target {
  type: 'COURSE' | 'SKILL' | 'RESOURCE';
  id: string;
  isFree?: boolean;
  isProLibrary?: boolean;
}

export function isActive(e: EntitlementLite, now = new Date()): boolean {
  return !e.revokedAt && e.startsAt <= now && (!e.expiresAt || e.expiresAt > now);
}

export type AccessReason = 'FREE' | 'DIRECT' | 'PACKAGE' | 'COURSE' | 'MEMBERSHIP' | 'NONE';

export function decideAccess(target: Target, ctx: AccessContext, now = new Date()): AccessReason {
  if (target.isFree) return 'FREE';
  const active = ctx.entitlements.filter((e) => isActive(e, now));
  if (active.some((e) => e.resourceType === target.type && e.resourceId === target.id)) return 'DIRECT';
  const ownedPackages = new Set(active.filter((e) => e.resourceType === 'PACKAGE').map((e) => e.resourceId));
  if (ctx.packageItems.some((p) => ownedPackages.has(p.productId) && p.itemType === target.type && p.itemId === target.id)) return 'PACKAGE';
  if (target.type === 'SKILL' && ctx.coursesContainingSkill?.length) {
    const ownedCourses = new Set(active.filter((e) => e.resourceType === 'COURSE').map((e) => e.resourceId));
    const viaPackage = ctx.packageItems.filter((p) => ownedPackages.has(p.productId) && p.itemType === 'COURSE').map((p) => p.itemId);
    viaPackage.forEach((c) => ownedCourses.add(c));
    if (ctx.coursesContainingSkill.some((c) => ownedCourses.has(c))) return 'COURSE';
  }
  if (target.isProLibrary && active.some((e) => e.resourceType === 'MEMBERSHIP')) return 'MEMBERSHIP';
  return 'NONE';
}
