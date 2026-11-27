import { savingsPercent } from '@/modules/commerce/domain/pricing';
import { visiblePrompt } from '../domain/prompt-visibility';
import { groupByKind, rankSearch, type SearchDoc } from '../domain/search';
import type { AccessChecker, CatalogRepository } from './ports';

/** Use case đọc catalog: ghép dữ liệu + quyền của người xem thành “view” cho trang */
/** Bộ nhớ đệm danh mục cho tìm kiếm, theo ngôn ngữ. Sống ngắn để skill mới lên nhanh. */
const SEARCH_CACHE_MS = 60_000;

export function makeCatalogService(repo: CatalogRepository, access: AccessChecker) {
  const owned = async (userId?: string | null) => (userId ? access.ownedKeys(userId) : new Set<string>());

  const searchCache = new Map<string, { at: number; docs: SearchDoc[] }>();

  /** Gom mọi loại nội dung công khai thành một dạng chung để chấm điểm */
  async function docsFor(locale: string): Promise<SearchDoc[]> {
    const cached = searchCache.get(locale);
    if (cached && Date.now() - cached.at < SEARCH_CACHE_MS) return cached.docs;

    const [skills, courses, resources, bundles, posts] = await Promise.all([
      repo.skills(locale), repo.courses(locale), repo.resources(locale), repo.bundles(locale), repo.posts(locale),
    ]);

    const docs: SearchDoc[] = [
      ...skills.map((s) => ({
        kind: 'skill' as const, id: s.id, title: s.title, summary: s.summary,
        keywords: [s.categoryName ?? '', ...s.goals, ...(s.aiTools ?? [])].filter(Boolean),
        url: `/${locale}/${locale === 'vi' ? 'ky-nang' : 'skills'}/${s.slug}`,
        isFree: s.accessMode === 'FREE', priceVnd: s.price?.price ?? null,
      })),
      ...courses.map((c) => ({
        kind: 'course' as const, id: c.id, title: c.title, summary: c.subtitle, keywords: [],
        url: `/${locale}/${locale === 'vi' ? 'khoa-hoc' : 'courses'}/${c.slug}`,
        priceVnd: c.price?.price ?? null,
      })),
      ...resources.map((r) => ({
        kind: 'resource' as const, id: r.id, title: r.title, summary: r.description,
        keywords: [r.kind, r.license ?? ''].filter(Boolean),
        url: `/${locale}/${locale === 'vi' ? 'tai-nguyen' : 'resources'}`,
        priceVnd: r.price?.price ?? null,
      })),
      ...bundles.map((b) => ({
        kind: 'bundle' as const, id: b.id, title: b.name, summary: b.description,
        keywords: b.parts.map((p) => p.title),
        url: `/${locale}/${locale === 'vi' ? 'combo' : 'bundles'}/${b.slug}`,
        priceVnd: b.price,
      })),
      ...posts.map((p) => ({
        kind: 'post' as const, id: p.id, title: p.title, summary: p.excerpt,
        keywords: [p.goal ?? '', ...(p.tags ?? [])].filter(Boolean),
        url: `/${locale}/${locale === 'vi' ? 'bai-viet' : 'blog'}/${p.slug}`,
      })),
    ];

    searchCache.set(locale, { at: Date.now(), docs });
    return docs;
  }

  return {
    categories: repo.categories,
    memberships: repo.memberships,

    async listSkills(locale: string, f: { category?: string; goal?: string; mode?: string; userId?: string | null } = {}) {
      const [all, keys] = await Promise.all([repo.skills(locale), owned(f.userId)]);
      return all
        .filter((s) => !f.category || s.categoryKey === f.category)
        .filter((s) => !f.goal || s.goals.includes(f.goal))
        .filter((s) => !f.mode || (f.mode === 'free' ? s.accessMode === 'FREE' : s.accessMode !== 'FREE'))
        .map((s) => ({ ...s, owned: keys.has(`SKILL:${s.id}`) }));
    },

    async skillPage(locale: string, slug: string, userId?: string | null) {
      const d = await repo.skillBySlug(locale, slug);
      if (!d) return null;
      const isFree = d.skill.accessMode === 'FREE';
      const reason = await access.canAccess(userId, { type: 'SKILL', id: d.skill.id, isFree, isProLibrary: d.skill.isProLibrary });
      const hasAccess = reason !== 'NONE';
      const { promptBody, ...text } = d.tr;
      const { driveUrl: _du, driveFileName: _dfn, driveFileId: _dfi, videoId: _vid, ...safeSkill } = d.skill as typeof d.skill & { driveFileId?: string | null };
      const driveUrl = hasAccess ? d.skill.driveUrl : null;
      const driveFileName = hasAccess ? d.skill.driveFileName : null;
      const videoId = hasAccess ? d.skill.videoId : null;
      return {
        ...d,
        skill: { ...safeSkill, videoId, driveUrl, driveFileName },
        tr: text, isFree, hasAccess,
        owned: hasAccess && !isFree,
        prompt: visiblePrompt(promptBody, d.skill.accessMode, hasAccess),
        // videoId và link Google Drive chỉ trả về khi có quyền (FR-VID-03)
        videoId,
        driveUrl,
        driveFileName,
      };
    },

    async listCourses(locale: string) { return repo.courses(locale); },

    async coursePage(locale: string, slug: string, userId?: string | null) {
      const d = await repo.courseBySlug(locale, slug);
      if (!d) return null;
      const owned = (await access.canAccess(userId, { type: 'COURSE', id: d.course.id, isProLibrary: d.course.isProLibrary })) !== 'NONE';
      const { driveUrl: _du, driveFileName: _dfn, driveFileId: _dfi, ...safeCourse } = d.course as typeof d.course & { driveFileId?: string | null };
      const driveUrl = owned ? d.course.driveUrl : null;
      const driveFileName = owned ? d.course.driveFileName : null;
      return {
        ...d,
        course: { ...safeCourse, driveUrl, driveFileName },
        owned,
        driveUrl,
        driveFileName,
      };
    },

    async listResources(locale: string, userId?: string | null) {
      const rows = await repo.resources(locale);
      return Promise.all(rows.map(async (r) => {
        const owned = (await access.canAccess(userId, { type: 'RESOURCE', id: r.id, isProLibrary: r.isProLibrary })) !== 'NONE';
        // Hướng dẫn cài đặt và link Google Drive là nội dung trả phí → chỉ trả về khi có quyền
        return {
          ...r,
          owned,
          setupGuide: owned ? r.setupGuide : null,
          driveUrl: owned ? r.driveUrl : null,
          driveFileName: owned ? r.driveFileName : null,
        };
      }));
    },

    async listBundles(locale: string) {
      return (await repo.bundles(locale)).map((b) => ({ ...b, savings: savingsPercent(b.price, b.sumPrice) }));
    },

    async bundlePage(locale: string, slug: string, userId?: string | null) {
      const b = await repo.bundleBySlug(locale, slug);
      if (!b) return null;
      return { ...b, savings: savingsPercent(b.price, b.sumPrice), owned: (await owned(userId)).has(`PACKAGE:${b.id}`) };
    },

    async listPosts(locale: string, f: { goal?: string } = {}) {
      const all = await repo.posts(locale);
      return all.filter((p) => !f.goal || p.goal === f.goal);
    },

    async postPage(locale: string, slug: string) {
      return repo.postBySlug(locale, slug);
    },

    /**
     * Tìm kiếm toàn danh mục (FR-CAT-10): skill, khóa học, tài nguyên, combo, bài viết.
     *
     * Dữ liệu đọc một lần rồi giữ trong bộ nhớ tiến trình 60 giây: gõ phím nào cũng
     * đọc lại cả danh mục thì mỗi lượt gõ là vài lượt gọi mạng tới Turso.
     * Xếp hạng do `domain/search.ts` lo, hàm này chỉ gom dữ liệu.
     *
     * Khi danh mục vượt vài nghìn mục: chuyển sang bảng ảo FTS5 của SQLite, thay
     * phần `docsFor` bên dưới và giữ nguyên chữ ký hàm này.
     */
    async search(locale: string, q: string, limit = 20) {
      const docs = await docsFor(locale);
      const hits = rankSearch(docs, q, limit);
      return { hits, groups: groupByKind(hits), total: hits.length };
    },

    titlesByIds: repo.titlesByIds,
    recordCopy: repo.incrementCopies,
  };
}
export type CatalogService = ReturnType<typeof makeCatalogService>;
