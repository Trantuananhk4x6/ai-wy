import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/modules/identity';
import { backofficeService, contentAdmin } from '@/modules/backoffice';
import { deletePostAction, savePostAction } from '@/modules/backoffice/actions';
import { JOB_GOALS } from '@/modules/catalog/domain/goals';
import { Notice } from '../../_ui/Notice';

export const dynamic = 'force-dynamic';
const L = ['vi', 'en'] as const;

export default async function EditPost({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === 'new';
  const [post, cats, options] = await Promise.all([
    contentAdmin.postForEdit(actor, id),
    backofficeService.categories(actor),
    contentAdmin.catalogOptions(actor),
  ]);
  if (!isNew && !post) notFound();
  const canPublish = backofficeService.can(actor.role, 'content.publish');
  const skills = options.filter((o) => o.type === 'SKILL');

  return (
    <div className="max-w-5xl space-y-6">
      <form action={savePostAction} className="space-y-6">
        <input type="hidden" name="id" value={post?.id ?? ''} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/admin/posts" className="text-sm text-mute hover:text-ink">← Bài viết</Link>
            <h1 className="text-2xl font-bold">{isNew ? 'Viết bài mới' : 'Sửa bài viết'}</h1>
          </div>
          <button className="btn btn-primary">{canPublish ? 'Lưu bài viết' : 'Gửi duyệt'}</button>
        </div>

        <Notice saved={sp.saved} error={sp.error} />

        <div className="glass grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            Danh mục
            <select name="categoryId" defaultValue={post?.categoryId ?? ''} className="input mt-1">
              <option value="">—</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-sm">
            Mục tiêu công việc
            <select name="goal" defaultValue={post?.goal ?? ''} className="input mt-1">
              <option value="">—</option>
              {JOB_GOALS.map((g) => <option key={g.key} value={g.key}>{g.vi}</option>)}
            </select>
          </label>
          <label className="text-sm">
            Skill liên quan
            <select name="relatedSkillId" defaultValue={post?.relatedSkillId ?? ''} className="input mt-1">
              <option value="">—</option>
              {skills.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </label>
          <label className="text-sm">
            Thời gian đọc (phút)
            <input name="readingMin" type="number" min={1} defaultValue={post?.readingMin ?? 5} className="input mt-1" />
          </label>
          <label className="text-sm sm:col-span-2">
            Thẻ tags (phẩy ngăn cách)
            <input name="tags" defaultValue={post?.tags.join(', ') ?? ''} placeholder="ai, prompt, workflow" className="input mt-1" />
          </label>
          <label className="text-sm">
            Trạng thái
            <select name="status" defaultValue={post?.status ?? 'DRAFT'} disabled={!canPublish} className="input mt-1">
              <option>DRAFT</option>
              <option>REVIEW</option>
              <option>PUBLISHED</option>
              <option>ARCHIVED</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isFeatured" defaultChecked={post?.isFeatured ?? false} className="h-4 w-4 accent-cyan" />
            Bài viết nổi bật
          </label>
          <label className="text-sm sm:col-span-2 lg:col-span-4">
            Ảnh bìa (Cover URL)
            <input name="coverUrl" defaultValue={post?.coverUrl ?? ''} placeholder="https://..." className="input mt-1 font-mono text-sm" />
          </label>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {L.map((l) => {
            const t = post?.texts[l];
            return (
              <fieldset key={l} className="glass space-y-3 p-5">
                <legend className="px-2 text-sm font-bold text-cyan">
                  {l === 'vi' ? 'Tiếng Việt (bắt buộc)' : 'English (bỏ trống nếu chưa dịch)'}
                </legend>
                <label className="block text-xs text-mute">
                  Tiêu đề
                  <input name={`${l}.title`} defaultValue={t?.title ?? ''} required={l === 'vi'} className="input mt-1 text-sm" />
                </label>
                <label className="block text-xs text-mute">
                  Slug (bỏ trống để tự tạo)
                  <input name={`${l}.slug`} defaultValue={t?.slug ?? ''} className="input mt-1 font-mono text-sm" />
                </label>
                <label className="block text-xs text-mute">
                  Tóm tắt (Excerpt)
                  <textarea name={`${l}.excerpt`} defaultValue={t?.excerpt ?? ''} rows={3} className="input mt-1 text-sm" />
                </label>
                <label className="block text-xs text-mute">
                  Nội dung (Markdown)
                  <textarea name={`${l}.content`} defaultValue={t?.content ?? ''} rows={16} className="input mt-1 font-mono text-sm" />
                </label>
                <label className="block text-xs text-mute">
                  Meta title (≤ 60 ký tự)
                  <input name={`${l}.metaTitle`} defaultValue={t?.metaTitle ?? ''} className="input mt-1 text-sm" />
                </label>
                <label className="block text-xs text-mute">
                  Meta description (≤ 160 ký tự)
                  <textarea name={`${l}.metaDesc`} defaultValue={t?.metaDesc ?? ''} rows={2} className="input mt-1 text-sm" />
                </label>
              </fieldset>
            );
          })}
        </div>
      </form>

      {!isNew && post && actor.role === 'ADMIN' && (
        <form action={deletePostAction} className="text-right">
          <input type="hidden" name="id" value={post.id} />
          <button className="text-xs text-danger hover:underline">Xóa bài viết này (không khôi phục được)</button>
        </form>
      )}
    </div>
  );
}
