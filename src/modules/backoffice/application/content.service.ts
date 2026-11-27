import { DomainError } from '@/shared/lib/errors';
import { normalizeCode, validateCouponInput } from '@/modules/commerce/domain/coupon';
import { normalizeDriveAsset } from '@/modules/commerce/domain/drive';
import { can, type Permission } from '../domain/permissions';
import type { Actor, BackofficeRepository, ContentRepository, CouponInput, CourseInput, LessonInput, PostInput, ProductInput, ResourceInput } from './ports';

/** Use case quản trị nội dung & bán hàng: khóa học, bài học, combo, gói Pro, mã giảm giá */
export function makeContentAdminService(d: { content: ContentRepository; audit: BackofficeRepository['audit'] }) {
  const assert = (a: Actor, p: Permission) => { if (!can(a.role, p)) throw new DomainError('FORBIDDEN', `${a.role} thiếu quyền ${p}`); };

  return {
    async courses(a: Actor) { assert(a, 'content.edit'); return d.content.courses(); },
    async courseForEdit(a: Actor, id: string) { assert(a, 'content.edit'); return id === 'new' ? null : d.content.courseForEdit(id); },
    async catalogOptions(a: Actor) { assert(a, 'content.edit'); return d.content.catalogOptions(); },

    async saveCourse(a: Actor, input: CourseInput) {
      assert(a, 'content.edit');
      if (!input.texts.vi?.title) throw new DomainError('VI_TITLE_REQUIRED');
      const current = input.id ? await d.content.courseForEdit(input.id) : null;
      const drive = normalizeDriveAsset({ driveUrl: input.driveUrl, driveFileId: input.driveFileId, driveFileName: input.driveFileName });
      const safe = {
        ...input,
        ...drive,
        status: can(a.role, 'content.publish') ? input.status : 'REVIEW' as const,
        priceVnd: can(a.role, 'pricing.edit') ? input.priceVnd : current?.priceVnd ?? 0,
      };
      const id = await d.content.saveCourse(safe);
      await d.audit(a.id, input.id ? 'COURSE_UPDATE' : 'COURSE_CREATE', 'course', id, { status: safe.status });
      return id;
    },

    async resources(a: Actor) { assert(a, 'content.edit'); return d.content.resources(); },
    async resourceForEdit(a: Actor, id: string) { assert(a, 'content.edit'); return id === 'new' ? null : d.content.resourceForEdit(id); },

    async saveResource(a: Actor, input: ResourceInput) {
      assert(a, 'content.edit');
      if (!input.texts.vi?.title) throw new DomainError('VI_TITLE_REQUIRED');
      const current = input.id ? await d.content.resourceForEdit(input.id) : null;
      const drive = normalizeDriveAsset({ driveUrl: input.driveUrl, driveFileId: input.driveFileId, driveFileName: input.driveFileName });
      const safe: ResourceInput = {
        ...input,
        ...drive,
        status: can(a.role, 'content.publish') ? input.status : 'REVIEW',
        priceVnd: can(a.role, 'pricing.edit') ? input.priceVnd : current?.priceVnd ?? 0,
      };
      const id = await d.content.saveResource(safe);
      await d.audit(a.id, input.id ? 'RESOURCE_UPDATE' : 'RESOURCE_CREATE', 'resource', id, { status: safe.status });
      return id;
    },

    async saveLesson(a: Actor, input: LessonInput) {
      assert(a, 'content.edit');
      if (!input.texts.vi?.title) throw new DomainError('VI_TITLE_REQUIRED');
      if (input.videoId && !/^[\w-]{6,20}$/.test(input.videoId)) throw new DomainError('INVALID_VIDEO_ID');
      const id = await d.content.saveLesson(input);
      await d.audit(a.id, input.id ? 'LESSON_UPDATE' : 'LESSON_CREATE', 'lesson', id);
      return id;
    },

    async deleteLesson(a: Actor, id: string) {
      assert(a, 'content.publish');
      await d.content.deleteLesson(id);
      await d.audit(a.id, 'LESSON_DELETE', 'lesson', id);
    },

    async posts(a: Actor) { assert(a, 'content.edit'); return d.content.posts(); },
    async postForEdit(a: Actor, id: string) { assert(a, 'content.edit'); return id === 'new' ? null : d.content.postForEdit(id); },

    async savePost(a: Actor, input: PostInput) {
      assert(a, 'content.edit');
      if (!input.texts.vi?.title) throw new DomainError('VI_TITLE_REQUIRED');
      const safe: PostInput = {
        ...input,
        authorId: input.id ? input.authorId : a.id,
        status: can(a.role, 'content.publish') ? input.status : 'REVIEW',
      };
      const id = await d.content.savePost(safe);
      await d.audit(a.id, input.id ? 'POST_UPDATE' : 'POST_CREATE', 'post', id, { status: safe.status });
      return id;
    },

    async deletePost(a: Actor, id: string) {
      assert(a, 'content.publish');
      await d.content.deletePost(id);
      await d.audit(a.id, 'POST_DELETE', 'post', id);
    },

    async products(a: Actor) { assert(a, 'pricing.edit'); return d.content.products(); },
    async productForEdit(a: Actor, id: string) { assert(a, 'pricing.edit'); return id === 'new' ? null : d.content.productForEdit(id); },

    async saveProduct(a: Actor, input: ProductInput) {
      assert(a, 'pricing.edit');
      if (!input.texts.vi?.name) throw new DomainError('VI_TITLE_REQUIRED');
      if (input.priceVnd < 0 || (input.salePriceVnd != null && input.salePriceVnd >= input.priceVnd)) throw new DomainError('INVALID_PRICE');
      if (input.type === 'COMBO' && input.items.length < 2) throw new DomainError('COMBO_NEEDS_2_ITEMS');
      if (input.type === 'MEMBERSHIP' && input.accessDays != null && input.accessDays < 1) throw new DomainError('INVALID_DURATION');
      const id = await d.content.saveProduct({ ...input, items: input.type === 'COMBO' ? input.items : [] });
      await d.audit(a.id, input.id ? 'PRODUCT_UPDATE' : 'PRODUCT_CREATE', 'product', id, { price: input.priceVnd, sale: input.salePriceVnd });
      return id;
    },

    async coupons(a: Actor) { assert(a, 'pricing.edit'); return d.content.coupons(); },

    async createCoupon(a: Actor, raw: CouponInput) {
      assert(a, 'pricing.edit');
      const input = { ...raw, code: normalizeCode(raw.code) };
      const invalid = validateCouponInput(input);
      if (invalid) throw new DomainError('INVALID_COUPON', invalid);
      if (await d.content.couponExists(input.code)) throw new DomainError('COUPON_EXISTS');
      const id = await d.content.createCoupon(input);
      await d.audit(a.id, 'COUPON_CREATE', 'coupon', id, { code: input.code, percentOff: input.percentOff, amountOff: input.amountOff });
      return id;
    },

    async setCouponActive(a: Actor, id: string, active: boolean) {
      assert(a, 'pricing.edit');
      await d.content.setCouponActive(id, active);
      await d.audit(a.id, active ? 'COUPON_ENABLE' : 'COUPON_DISABLE', 'coupon', id);
    },
  };
}
export type ContentAdminService = ReturnType<typeof makeContentAdminService>;
