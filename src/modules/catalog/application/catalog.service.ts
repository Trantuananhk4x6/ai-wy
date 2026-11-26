import { stripDiacritics } from '@/shared/lib/format';
import { savingsPercent } from '@/modules/commerce/domain/pricing';
import { visiblePrompt } from '../domain/prompt-visibility';
import type { AccessChecker, CatalogRepository } from './ports';

/** Use case đọc catalog: ghép dữ liệu + quyền của người xem thành “view” cho trang */
export function makeCatalogService(repo: CatalogRepository, access: AccessChecker) {
  const owned = async (userId?: string | null) => (userId ? access.ownedKeys(userId) : new Set<string>());

  return {
    categories: repo.categories,
    memberships: repo.memberships,

    async listSkills(locale: string, f: { category?: string; mode?: string; userId?: string | null } = {}) {
      const [all, keys] = await Promise.all([repo.skills(locale), owned(f.userId)]);
      return all
        .filter((s) => !f.category || s.categoryKey === f.category)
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
      return {
        ...d, tr: text, isFree, hasAccess,
        owned: hasAccess && !isFree,
        prompt: visiblePrompt(promptBody, d.skill.accessMode, hasAccess),
        // videoId chỉ trả về khi có quyền (FR-VID-03)
        videoId: hasAccess ? d.skill.videoId : null,
      };
    },

    async listCourses(locale: string) { return repo.courses(locale); },

    async coursePage(locale: string, slug: string, userId?: string | null) {
      const d = await repo.courseBySlug(locale, slug);
      if (!d) return null;
      const owned = (await access.canAccess(userId, { type: 'COURSE', id: d.course.id, isProLibrary: d.course.isProLibrary })) !== 'NONE';
      return { ...d, owned };
    },

    async listResources(locale: string, userId?: string | null) {
      const rows = await repo.resources(locale);
      return Promise.all(rows.map(async (r) => {
        const owned = (await access.canAccess(userId, { type: 'RESOURCE', id: r.id, isProLibrary: r.isProLibrary })) !== 'NONE';
        // Hướng dẫn cài đặt là nội dung trả phí → chỉ trả về khi có quyền
        return { ...r, owned, setupGuide: owned ? r.setupGuide : null };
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

    /** Tìm có dấu/không dấu (FR-CAT-10). >5.000 mục → chuyển sang Meilisearch/Typesense, giữ nguyên chữ ký hàm. */
    async search(locale: string, q: string) {
      const needle = stripDiacritics(q).trim().slice(0, 80);
      const [skills, courses] = await Promise.all([repo.skills(locale), repo.courses(locale)]);
      const match = (s: string) => !needle || needle.split(/\s+/).every((w) => stripDiacritics(s).includes(w));
      return {
        courses: courses.filter((c) => match(`${c.title} ${c.subtitle}`)),
        skills: skills.filter((s) => match(`${s.title} ${s.summary}`)),
      };
    },

    titlesByIds: repo.titlesByIds,
    recordCopy: repo.incrementCopies,
  };
}
export type CatalogService = ReturnType<typeof makeCatalogService>;
