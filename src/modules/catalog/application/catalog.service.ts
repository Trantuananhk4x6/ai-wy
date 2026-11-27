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

    /** Tìm có dấu/không dấu (FR-CAT-10). >5.000 mục → chuyển sang Meilisearch/Typesense, giữ nguyên chữ ký hàm. */
    async search(locale: string, q: string) {
      const needle = stripDiacritics(q).trim().slice(0, 80);
      const [skills, courses] = await Promise.all([repo.skills(locale), repo.courses(locale)]);
      const match = (s: string) => !needle || needle.split(/\s+/).every((w) => stripDiacritics(s).includes(w));
      return {
        courses: courses.filter((c) => match(`${c.title} ${c.subtitle}`)),
        skills: skills.filter((s) => match(`${s.title} ${s.summary} ${s.categoryName ?? ''} ${s.goals.join(' ')}`)),
      };
    },

    titlesByIds: repo.titlesByIds,
    recordCopy: repo.incrementCopies,
  };
}
export type CatalogService = ReturnType<typeof makeCatalogService>;
