import { notFound } from 'next/navigation';
import { requireRole } from '@/modules/identity';
import { backofficeService, contentAdmin } from '@/modules/backoffice';
import { deleteLessonAction, saveCourseAction, saveLessonAction } from '@/modules/backoffice/actions';
import { DriveUploadField } from '@/modules/backoffice/ui/DriveUploadField';
import { Notice } from '../../_ui/Notice';

export const dynamic = 'force-dynamic';
const L = ['vi', 'en'] as const;

export default async function EditCourse({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === 'new';
  const [course, cats, options] = await Promise.all([contentAdmin.courseForEdit(actor, id), backofficeService.categories(actor), contentAdmin.catalogOptions(actor)]);
  if (!isNew && !course) notFound();
  const canPublish = backofficeService.can(actor.role, 'content.publish');
  const canPrice = backofficeService.can(actor.role, 'pricing.edit');
  const skills = options.filter((o) => o.type === 'SKILL');
  const nextOrder = (course?.lessons.at(-1)?.sortOrder ?? 0) + 1;

  return (
    <div className="max-w-5xl space-y-8">
      <form action={saveCourseAction} className="space-y-6">
        <input type="hidden" name="id" value={course?.id ?? ''} />
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{isNew ? 'Tạo khóa học' : 'Sửa khóa học'}</h1>
          <button className="btn btn-primary">{canPublish ? 'Lưu khóa học' : 'Gửi duyệt'}</button>
        </div>
        <Notice saved={sp.saved} error={sp.error} />
        <div className="glass grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">Danh mục<select name="categoryId" defaultValue={course?.categoryId ?? ''} className="input mt-1"><option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="text-sm">Độ khó<select name="level" defaultValue={course?.level ?? 'BEGINNER'} className="input mt-1"><option value="BEGINNER">Cơ bản</option><option value="INTERMEDIATE">Trung cấp</option><option value="ADVANCED">Nâng cao</option></select></label>
          <label className="text-sm">Tổng thời lượng (phút)<input name="durationMin" type="number" min={1} defaultValue={course?.durationMin ?? 60} className="input mt-1" /></label>
          <label className="text-sm">Giá bán lẻ (VNĐ, 0 = không bán lẻ)<input name="priceVnd" type="number" min={0} step={1000} defaultValue={course?.priceVnd ?? 299000} readOnly={!canPrice} className="input mt-1" /></label>
          <label className="text-sm">Trạng thái<select name="status" defaultValue={course?.status ?? 'DRAFT'} disabled={!canPublish} className="input mt-1"><option>DRAFT</option><option>REVIEW</option><option>PUBLISHED</option><option>ARCHIVED</option></select></label>
          <label className="text-sm">YouTube ID video giới thiệu<input name="teaserId" defaultValue={course?.teaserId ?? ''} className="input mt-1 font-mono" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isProLibrary" defaultChecked={course?.isProLibrary ?? true} className="h-4 w-4 accent-cyan" />Thuộc thư viện Pro</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="includeSkills" defaultChecked={course?.includeSkills ?? true} className="h-4 w-4 accent-cyan" />Mua khóa được dùng skill đi kèm</label>
        </div>
        <fieldset className="glass p-5">
          <legend className="px-2 text-sm font-bold text-cyan">Skill đi kèm khóa</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {skills.map((s) => <label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="skillIds" value={s.id} defaultChecked={course?.skillIds.includes(s.id)} className="h-4 w-4 accent-cyan" />{s.title}</label>)}
          </div>
        </fieldset>
        <DriveUploadField defaultUrl={course?.driveUrl} defaultFileId={course?.driveFileId} defaultFileName={course?.driveFileName} />
        <div className="grid gap-6 lg:grid-cols-2">
          {L.map((l) => {
            const t = course?.texts[l];
            return (
              <fieldset key={l} className="glass space-y-3 p-5">
                <legend className="px-2 text-sm font-bold text-cyan">{l === 'vi' ? 'Tiếng Việt (bắt buộc)' : 'English (bỏ trống nếu chưa dịch)'}</legend>
                <label className="block text-xs text-mute">Tên khóa<input name={`${l}.title`} defaultValue={t?.title ?? ''} required={l === 'vi'} className="input mt-1 text-sm" /></label>
                <label className="block text-xs text-mute">Slug (bỏ trống để tự tạo)<input name={`${l}.slug`} defaultValue={t?.slug ?? ''} className="input mt-1 text-sm font-mono" /></label>
                <label className="block text-xs text-mute">Tiêu đề phụ<input name={`${l}.subtitle`} defaultValue={t?.subtitle ?? ''} className="input mt-1 text-sm" /></label>
                <label className="block text-xs text-mute">Mô tả<textarea name={`${l}.description`} defaultValue={t?.description ?? ''} rows={4} className="input mt-1 text-sm" /></label>
                <label className="block text-xs text-mute">Bạn sẽ học được (mỗi dòng một ý)<textarea name={`${l}.outcomes`} defaultValue={t?.outcomes.join('\n') ?? ''} rows={4} className="input mt-1 text-sm" /></label>
              </fieldset>
            );
          })}
        </div>
      </form>

      {!isNew && course && (
        <section id="lessons" className="space-y-4">
          <h2 className="text-xl font-bold">Bài học ({course.lessons.length})</h2>
          {[...course.lessons, null].map((lesson, i) => (
            <details key={lesson?.id ?? 'new'} className="glass p-4" open={!lesson && course.lessons.length === 0}>
              <summary className="cursor-pointer font-semibold">
                {lesson ? `${lesson.sortOrder}. ${lesson.texts.vi?.title ?? '(chưa có tên)'}` : '+ Thêm bài học'}
                {lesson?.isFreePreview && <span className="ml-2 text-xs text-ok">học thử</span>}
                {lesson && !lesson.texts.en && <span className="ml-2 text-xs text-danger">thiếu EN</span>}
              </summary>
              <form action={saveLessonAction} className="mt-4 space-y-4">
                <input type="hidden" name="id" value={lesson?.id ?? ''} />
                <input type="hidden" name="courseId" value={course.id ?? ''} />
                <div className="grid gap-3 sm:grid-cols-4">
                  <label className="text-sm">Thứ tự<input name="sortOrder" type="number" min={1} defaultValue={lesson?.sortOrder ?? nextOrder} className="input mt-1" /></label>
                  <label className="text-sm">Thời lượng (phút)<input name="durationMin" type="number" min={1} defaultValue={lesson ? Math.round(lesson.durationSec / 60) : 10} className="input mt-1" /></label>
                  <label className="text-sm">YouTube ID (Không công khai)<input name="videoId" defaultValue={lesson?.videoId ?? ''} className="input mt-1 font-mono" /></label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isFreePreview" defaultChecked={lesson?.isFreePreview ?? i < 2} className="h-4 w-4 accent-cyan" />Cho học thử</label>
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  {L.map((l) => (
                    <div key={l} className="space-y-2">
                      <p className="text-xs font-bold text-cyan">{l.toUpperCase()}</p>
                      <input name={`${l}.title`} placeholder="Tên bài" defaultValue={lesson?.texts[l]?.title ?? ''} required={l === 'vi'} className="input text-sm" />
                      <input name={`${l}.slug`} placeholder="slug (tự tạo nếu trống)" defaultValue={lesson?.texts[l]?.slug ?? ''} className="input text-sm font-mono" />
                      <textarea name={`${l}.content`} placeholder="Nội dung bài (mỗi đoạn một dòng)" defaultValue={lesson?.texts[l]?.content ?? ''} rows={5} className="input text-sm" />
                    </div>
                  ))}
                </div>
                <div className="flex gap-2"><button className="btn btn-primary !min-h-9 text-sm">{lesson ? 'Lưu bài' : 'Thêm bài'}</button></div>
              </form>
              {lesson && actor.role === 'ADMIN' && (
                <form action={deleteLessonAction} className="mt-2 text-right">
                  <input type="hidden" name="id" value={lesson.id} /><input type="hidden" name="courseId" value={course.id ?? ''} />
                  <button className="text-xs text-danger hover:underline">Xóa bài này (không khôi phục được)</button>
                </form>
              )}
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
