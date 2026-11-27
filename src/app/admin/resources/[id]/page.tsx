import { notFound } from 'next/navigation';
import { requireRole } from '@/modules/identity';
import { backofficeService, contentAdmin } from '@/modules/backoffice';
import { saveResourceAction } from '@/modules/backoffice/actions';
import { DriveUploadField } from '@/modules/backoffice/ui/DriveUploadField';
import { Notice } from '../../_ui/Notice';

export const dynamic = 'force-dynamic';
const L = ['vi', 'en'] as const;

export default async function EditResource({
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
  const resource = await contentAdmin.resourceForEdit(actor, id);
  if (!isNew && !resource) notFound();
  const canPublish = backofficeService.can(actor.role, 'content.publish');
  const canPrice = backofficeService.can(actor.role, 'pricing.edit');

  return (
    <form action={saveResourceAction} className="max-w-5xl space-y-6">
      <input type="hidden" name="id" value={resource?.id ?? ''} />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{isNew ? 'Tạo tài nguyên' : 'Sửa tài nguyên'}</h1>
        <button className="btn btn-primary">{canPublish ? 'Lưu tài nguyên' : 'Gửi duyệt'}</button>
      </div>
      <Notice saved={sp.saved} error={sp.error} />
      <div className="glass grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm">
          Loại tài nguyên
          <select name="kind" defaultValue={resource?.kind ?? 'REPO'} className="input mt-1">
            <option value="REPO">REPO (Kho mã nguồn)</option>
            <option value="TEMPLATE">TEMPLATE (Mẫu giao diện / dự án)</option>
            <option value="RULES">RULES (Cursor / Claude rules)</option>
            <option value="KIT">KIT (Bộ công cụ / tài liệu)</option>
            <option value="WORKFLOW">WORKFLOW (n8n / Automation)</option>
          </select>
        </label>
        <label className="text-sm">
          Giá bán lẻ (VNĐ, 0 = không bán lẻ)
          <input name="priceVnd" type="number" min={0} step={1000} defaultValue={resource?.priceVnd ?? 99000} readOnly={!canPrice} className="input mt-1" />
        </label>
        <label className="text-sm">
          Trạng thái
          <select name="status" defaultValue={resource?.status ?? 'DRAFT'} disabled={!canPublish} className="input mt-1">
            <option>DRAFT</option>
            <option>REVIEW</option>
            <option>PUBLISHED</option>
            <option>ARCHIVED</option>
          </select>
        </label>
        <label className="text-sm">
          Repo URL (nếu có)
          <input name="repoUrl" defaultValue={resource?.repoUrl ?? ''} placeholder="https://github.com/..." className="input mt-1 font-mono" />
        </label>
        <label className="text-sm">
          Giấy phép (License)
          <input name="license" defaultValue={resource?.license ?? 'MIT'} placeholder="MIT / Commercial" className="input mt-1" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isProLibrary" defaultChecked={resource?.isProLibrary ?? true} className="h-4 w-4 accent-cyan" />
          Thuộc thư viện Pro
        </label>
      </div>

      <DriveUploadField defaultUrl={resource?.driveUrl} defaultFileId={resource?.driveFileId} defaultFileName={resource?.driveFileName} />

      <div className="grid gap-6 lg:grid-cols-2">
        {L.map((l) => {
          const t = resource?.texts[l];
          return (
            <fieldset key={l} className="glass space-y-3 p-5">
              <legend className="px-2 text-sm font-bold text-cyan">
                {l === 'vi' ? 'Tiếng Việt (bắt buộc)' : 'English (bỏ trống nếu chưa dịch)'}
              </legend>
              <label className="block text-xs text-mute">
                Tên tài nguyên
                <input name={`${l}.title`} defaultValue={t?.title ?? ''} required={l === 'vi'} className="input mt-1 text-sm" />
              </label>
              <label className="block text-xs text-mute">
                Slug (bỏ trống để tự tạo)
                <input name={`${l}.slug`} defaultValue={t?.slug ?? ''} className="input mt-1 font-mono text-sm" />
              </label>
              <label className="block text-xs text-mute">
                Mô tả
                <textarea name={`${l}.description`} defaultValue={t?.description ?? ''} rows={4} className="input mt-1 text-sm" />
              </label>
              <label className="block text-xs text-mute">
                Hướng dẫn cài đặt / sử dụng
                <textarea name={`${l}.setupGuide`} defaultValue={t?.setupGuide ?? ''} rows={6} className="input mt-1 font-mono text-sm" />
              </label>
            </fieldset>
          );
        })}
      </div>
    </form>
  );
}
