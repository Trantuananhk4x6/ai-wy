import { and, asc, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getDb, schema as S } from '@/db';
import { requireRole } from '../../guard';
import { saveSkillAction } from '../../actions';

export const dynamic = 'force-dynamic';

const FIELDS: [string, string, 'input' | 'area'][] = [
  ['title', 'Tên skill', 'input'], ['slug', 'Đường dẫn (slug, bỏ trống để tự tạo)', 'input'], ['summary', 'Mô tả ngắn', 'area'],
  ['problem', 'Giải quyết việc gì', 'area'], ['audience', 'Dành cho ai', 'area'], ['prerequisites', 'Cần chuẩn bị', 'area'],
  ['promptBody', 'Câu lệnh (dùng {{ten_bien}} cho biến)', 'area'], ['exampleOutput', 'Ví dụ kết quả thật', 'area'],
  ['whenNotToUseAI', 'Khi nào KHÔNG nên dùng AI (bắt buộc)', 'area'], ['metaTitle', 'Meta title (≤ 60 ký tự)', 'input'], ['metaDesc', 'Meta description (≤ 160 ký tự)', 'area'],
];

export default async function EditSkill({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole('ADMIN', 'EDITOR');
  const { id } = await params;
  const db = await getDb();
  const isNew = id === 'new';
  const [skill] = isNew ? [null] : await db.select().from(S.skills).where(eq(S.skills.id, id));
  if (!isNew && !skill) notFound();
  const trs = isNew ? [] : await db.select().from(S.skillTranslations).where(eq(S.skillTranslations.skillId, id));
  const [product] = isNew ? [null] : await db.select().from(S.products).where(and(eq(S.products.type, 'SKILL'), eq(S.products.skillId, id)));
  const cats = await db.select({ id: S.categories.id, name: S.categoryTranslations.name }).from(S.categories)
    .innerJoin(S.categoryTranslations, and(eq(S.categoryTranslations.categoryId, S.categories.id), eq(S.categoryTranslations.locale, 'vi'))).orderBy(asc(S.categories.sortOrder));
  const tr = (l: string) => trs.find((t) => t.locale === l) as Record<string, string | null> | undefined;

  return (
    <form action={saveSkillAction} className="max-w-5xl space-y-6">
      <input type="hidden" name="id" value={skill?.id ?? ''} />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{isNew ? 'Tạo skill' : 'Sửa skill'}</h1>
        <button className="btn btn-primary">{user.role === 'ADMIN' ? 'Lưu' : 'Gửi duyệt'}</button>
      </div>
      <div className="glass grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">Danh mục<select name="categoryId" defaultValue={skill?.categoryId ?? ''} className="input mt-1"><option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="text-sm">Độ khó<select name="level" defaultValue={skill?.level ?? 'BEGINNER'} className="input mt-1"><option value="BEGINNER">Cơ bản</option><option value="INTERMEDIATE">Trung cấp</option><option value="ADVANCED">Nâng cao</option></select></label>
        <label className="text-sm">Chế độ<select name="accessMode" defaultValue={skill?.accessMode ?? 'PAID'} className="input mt-1"><option value="FREE">FREE – ai cũng xem</option><option value="PREVIEW">PREVIEW – hiện 30% đầu</option><option value="PAID">PAID – khóa</option></select></label>
        <label className="text-sm">Giá bán lẻ (VNĐ)<input name="priceVnd" type="number" min={0} step={1000} defaultValue={product?.priceVnd ?? 29000} className="input mt-1" /></label>
        <label className="text-sm">Số phút<input name="estMinutes" type="number" min={1} defaultValue={skill?.estMinutes ?? 10} className="input mt-1" /></label>
        <label className="text-sm sm:col-span-2">Công cụ AI (phẩy ngăn cách)<input name="aiTools" defaultValue={skill?.aiTools.join(', ') ?? 'ChatGPT, Claude, Gemini'} className="input mt-1" /></label>
        <label className="text-sm">Trạng thái<select name="status" defaultValue={skill?.status ?? 'DRAFT'} disabled={user.role !== 'ADMIN'} className="input mt-1"><option>DRAFT</option><option>REVIEW</option><option>PUBLISHED</option><option>ARCHIVED</option></select></label>
        <label className="text-sm">YouTube ID video đầy đủ (Không công khai)<input name="videoId" defaultValue={skill?.videoId ?? ''} className="input mt-1 font-mono" /></label>
        <label className="text-sm">YouTube ID video giới thiệu<input name="teaserId" defaultValue={skill?.teaserId ?? ''} className="input mt-1 font-mono" /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isProLibrary" defaultChecked={skill?.isProLibrary ?? true} className="h-4 w-4 accent-cyan" />Thuộc thư viện Pro</label>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {(['vi', 'en'] as const).map((l) => (
          <fieldset key={l} className="glass space-y-3 p-5">
            <legend className="px-2 text-sm font-bold text-cyan">{l === 'vi' ? 'Tiếng Việt (bắt buộc)' : 'English (bỏ trống nếu chưa dịch)'}</legend>
            {FIELDS.map(([k, label, kind]) => (
              <label key={k} className="block text-xs text-mute">{label}
                {kind === 'input'
                  ? <input name={`${l}.${k}`} defaultValue={tr(l)?.[k] ?? ''} required={l === 'vi' && k === 'title'} className="input mt-1 text-sm" />
                  : <textarea name={`${l}.${k}`} defaultValue={tr(l)?.[k] ?? ''} rows={k === 'promptBody' ? 10 : 3} className={`input mt-1 text-sm ${k === 'promptBody' ? 'font-mono' : ''}`} />}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
    </form>
  );
}
