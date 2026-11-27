/**
 * Quy tắc thành viên của một combo – thuần, không IO.
 *
 * Vì sao mô tả combo bằng LUẬT chứ không liệt kê id: danh mục skill còn phình ra
 * liên tục. Nếu "Combo Văn phòng AI" là một danh sách id, mỗi lần thêm skill văn
 * phòng mới lại phải nhớ sửa từng combo – chắc chắn có lúc quên. Mô tả bằng luật
 * ("thuộc nhóm văn phòng, trừ bộ mẫu thương hiệu") thì thêm skill là combo tự đủ.
 *
 * Luật KHÔNG được áp trực tiếp lúc kiểm tra quyền. Nó được kết tinh (materialize)
 * xuống `package_items` qua một lần đồng bộ có người bấm: quyền của người đã mua
 * không được tự thay đổi sau lưng họ, và `access` giữ nguyên cách đọc cũ.
 */

export type BundleItemType = 'SKILL' | 'COURSE' | 'RESOURCE';
export type BundleLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export type BundleSort = 'PRICE_DESC' | 'PRICE_ASC' | 'NAME';

/** Một món có thể vào combo, đã chuẩn hóa từ skill/khóa học/tài nguyên */
export interface BundleCandidate {
  productId: string;
  itemType: BundleItemType;
  itemId: string;
  name: string;
  categoryKey: string | null;
  level: BundleLevel | null;
  professions: string[];
  goals: string[];
  /** Giá hiệu lực (đã tính khuyến mãi nếu đang giảm) */
  priceVnd: number;
  isActive: boolean;
  /** Skill miễn phí kéo khách – mặc định KHÔNG tính vào combo */
  isFree: boolean;
}

export interface BundleRule {
  /**
   * MANUAL  – chỉ những món admin chọn tay (giữ cách cũ)
   * RULE    – chỉ những món khớp luật
   * BOTH    – món chọn tay cộng thêm món khớp luật
   */
  mode: 'MANUAL' | 'RULE' | 'BOTH';
  categoryKeys: string[];
  professions: string[];
  goals: string[];
  levels: BundleLevel[];
  itemTypes: BundleItemType[];
  /** Cho skill miễn phí vào combo hay không (mặc định không) */
  includeFree: boolean;
  /** Loại trừ đích danh – chỗ diễn đạt "cả nhóm TRỪ bộ mẫu thương hiệu" */
  excludeProductIds: string[];
  /** Trần số món; null = không giới hạn */
  maxItems: number | null;
  /** Thứ tự khi có trần số món – phải xác định để hai lần đồng bộ ra cùng kết quả */
  sortBy: BundleSort;
}

export const EMPTY_BUNDLE_RULE: BundleRule = {
  mode: 'MANUAL',
  categoryKeys: [], professions: [], goals: [], levels: [], itemTypes: [],
  includeFree: false, excludeProductIds: [], maxItems: null, sortBy: 'PRICE_DESC',
};

/** Tiêu chí rỗng = không lọc theo tiêu chí đó (chứ không phải "không khớp gì") */
const facetOk = (filter: readonly string[], value: string | null): boolean =>
  filter.length === 0 || (value !== null && filter.includes(value));

const facetOkAny = (filter: readonly string[], values: readonly string[]): boolean =>
  filter.length === 0 || values.some((v) => filter.includes(v));

/**
 * Khớp luật hay không. Trong cùng một tiêu chí là HOẶC (nghề kế toán hoặc nghề nhân sự),
 * giữa các tiêu chí là VÀ (nhóm văn phòng VÀ cấp độ cơ bản) – cách đọc tự nhiên nhất
 * khi admin tích chọn trên giao diện.
 */
export function matchesBundleRule(c: BundleCandidate, r: BundleRule): boolean {
  if (!c.isActive) return false;
  if (r.excludeProductIds.includes(c.productId)) return false;
  if (c.isFree && !r.includeFree) return false;
  if (!facetOk(r.itemTypes, c.itemType)) return false;
  if (!facetOk(r.categoryKeys, c.categoryKey)) return false;
  if (!facetOk(r.levels, c.level)) return false;
  if (!facetOkAny(r.professions, c.professions)) return false;
  if (!facetOkAny(r.goals, c.goals)) return false;
  return true;
}

const byRule = (sortBy: BundleSort) => (a: BundleCandidate, b: BundleCandidate) => {
  if (sortBy === 'PRICE_ASC') return a.priceVnd - b.priceVnd || a.name.localeCompare(b.name);
  if (sortBy === 'NAME') return a.name.localeCompare(b.name);
  return b.priceVnd - a.priceVnd || a.name.localeCompare(b.name);
};

/**
 * Danh sách thành viên cuối cùng của combo.
 *
 * `manualProductIds` luôn được tôn trọng (trừ khi bị loại đích danh): admin chọn tay
 * là có chủ ý, luật không được gạt đi. Món trùng chỉ xuất hiện một lần.
 * `maxItems` cắt theo `sortBy` nên hai lần đồng bộ cùng dữ liệu ra cùng kết quả.
 */
export function resolveBundleMembers(
  candidates: readonly BundleCandidate[],
  rule: BundleRule,
  manualProductIds: readonly string[] = [],
): BundleCandidate[] {
  const excluded = new Set(rule.excludeProductIds);
  const byId = new Map(candidates.map((c) => [c.productId, c]));

  const manual = rule.mode === 'RULE'
    ? []
    : manualProductIds
      .filter((id) => !excluded.has(id))
      .map((id) => byId.get(id))
      .filter((c): c is BundleCandidate => !!c && c.isActive);

  const matched = rule.mode === 'MANUAL'
    ? []
    : candidates.filter((c) => matchesBundleRule(c, rule));

  const picked = new Map<string, BundleCandidate>();
  for (const c of manual) picked.set(c.productId, c);
  for (const c of matched) if (!picked.has(c.productId)) picked.set(c.productId, c);

  const out = [...picked.values()].sort(byRule(rule.sortBy));
  return rule.maxItems != null && rule.maxItems >= 0 ? out.slice(0, rule.maxItems) : out;
}

/** Chênh lệch giữa danh sách đang lưu và danh sách luật sinh ra – để admin xem trước khi đồng bộ */
export function diffBundleMembers(
  current: readonly { itemType: BundleItemType; itemId: string }[],
  next: readonly BundleCandidate[],
): { added: BundleCandidate[]; removed: { itemType: BundleItemType; itemId: string }[]; unchanged: number } {
  const key = (t: string, i: string) => `${t}:${i}`;
  const currentKeys = new Set(current.map((c) => key(c.itemType, c.itemId)));
  const nextKeys = new Set(next.map((c) => key(c.itemType, c.itemId)));
  return {
    added: next.filter((c) => !currentKeys.has(key(c.itemType, c.itemId))),
    removed: current.filter((c) => !nextKeys.has(key(c.itemType, c.itemId))),
    unchanged: next.filter((c) => currentKeys.has(key(c.itemType, c.itemId))).length,
  };
}
