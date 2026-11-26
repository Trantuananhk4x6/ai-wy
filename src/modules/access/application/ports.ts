import type { EntitlementLite, ResType } from '../domain/access-rules';

export interface PackageItemRef { productId: string; itemType: ResType; itemId: string }

/** Cổng (port) mà tầng application cần – tầng infrastructure sẽ hiện thực bằng Drizzle */
export interface EntitlementReader {
  listForUser(userId: string): Promise<EntitlementLite[]>;
  packageItems(packageIds: string[]): Promise<PackageItemRef[]>;
  /** Khóa học (đã bật “bao gồm skill”) có chứa skill này */
  coursesContainingSkill(skillId: string): Promise<string[]>;
}
