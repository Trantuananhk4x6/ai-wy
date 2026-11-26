import { notFound } from 'next/navigation';
import { requireRole } from '@/modules/identity';
import { contentAdmin } from '@/modules/backoffice';
import { saveProductAction } from '@/modules/backoffice/actions';
import { Notice } from '../../_ui/Notice';

export const dynamic = 'force-dynamic';
const TYPE_LABEL = { COURSE: 'Khóa học', SKILL: 'Skill', RESOURCE: 'Tài nguyên' } as const;
const toLocalInput = (d: Date | null) => (d ? new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 16) : '');

export default async function EditProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string; saved?: string; error?: string }> }) {
  const actor = await requireRole('ADMIN');
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === 'new';
  const [p, options] = await Promise.all([contentAdmin.productForEdit(actor, id), contentAdmin.catalogOptions(actor)]);
  if (!isNew && !p) notFound();
  const type = p?.type ?? (sp.type === 'MEMBERSHIP' ? 'MEMBERSHIP' : 'COMBO');
  const chosen = new Set(p?.items.map((i) => `${i.type}:${i.id}`));
  const retail = options.filter((o) => chosen.has(`${o.type}:${o.id}`)).reduce((a, o) => a + (o.priceVnd ?? 0), 0);

  return (
    <form action={saveProductAction} className="max-w-5xl space-y-6">
      <input type="hidden" name="id" value={p?.id ?? ''} />
      <input type="hidden" name="type" value={type} />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{isNew ? 'Tạo' : 'Sửa'} {type === 'COMBO' ? 'combo' : 'gói Pro'}</h1>
        <button className="btn btn-primary">Lưu</button>
      </div>
      <Notice saved={sp.saved} error={sp.error} />
      <div className="glass grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm">Giá (VNĐ)<input name="priceVnd" type="number" min={0} step={1000} required defaultValue={p?.priceVnd ?? (type === 'COMBO' ? 499000 : 790000)} className="input mt-1" /></label>
        <label className="text-sm">Giá khuyến mãi (bỏ trống nếu không)<input name="salePriceVnd" type="number" min={0} step={1000} defaultValue={p?.salePriceVnd ?? ''} className="input mt-1" /></label>
        <label className="text-sm">Khuyến mãi kết thúc lúc (giờ VN)<input name="saleEndsAt" type="datetime-local" defaultValue={toLocalInput(p?.saleEndsAt ?? null)} className="input mt-1" /></label>
        <label className="text-sm">{type === 'COMBO' ? 'Thời hạn quyền (ngày, trống = trọn đời)' : 'Thời hạn gói (ngày, trống = trọn đời)'}<input name="accessDays" type="number" min={1} defaultValue={p?.accessDays ?? (type === 'MEMBERSHIP' && isNew ? 365 : '')} className="input mt-1" /></label>
        <label className="text-sm">Thứ tự hiển thị<input name="sortOrder" type="number" defaultValue={p?.sortOrder ?? 0} className="input mt-1" /></label>
        <div className="flex flex-col justify-end gap-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="isActive" defaultChecked={p?.isActive ?? true} className="h-4 w-4 accent-cyan" />Đang bán</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="isFeatured" defaultChecked={p?.isFeatured ?? false} className="h-4 w-4 accent-cyan" />Nổi bật ("Phổ biến nhất")</label>
        </div>
      </div>
      <p className="text-xs text-amber">Giá gạch ngang chỉ dùng khi có đợt khuyến mãi thật, có ngày kết thúc thật (tránh vi phạm quy định quảng cáo).</p>

      {type === 'COMBO' && (
        <fieldset className="glass p-5">
          <legend className="px-2 text-sm font-bold text-cyan">Thành phần combo (chọn ≥ 2){retail > 0 && ` – tổng giá lẻ hiện tại: ${retail.toLocaleString('vi-VN')}đ`}</legend>
          <p className="mb-3 text-xs text-mute">Người đã mua combo tự được dùng thành phần mới thêm vào.</p>
          {(['COURSE', 'SKILL', 'RESOURCE'] as const).map((t) => (
            <div key={t} className="mb-4">
              <p className="mb-2 text-xs uppercase tracking-wider text-mute">{TYPE_LABEL[t]}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {options.filter((o) => o.type === t).map((o) => (
                  <label key={o.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="items" value={`${o.type}:${o.id}`} defaultChecked={chosen.has(`${o.type}:${o.id}`)} className="h-4 w-4 accent-cyan" />
                    <span className="flex-1">{o.title}</span><span className="text-xs text-mute">{o.priceVnd != null ? o.priceVnd.toLocaleString('vi-VN') + 'đ' : 'miễn phí'}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {(['vi', 'en'] as const).map((l) => (
          <fieldset key={l} className="glass space-y-3 p-5">
            <legend className="px-2 text-sm font-bold text-cyan">{l === 'vi' ? 'Tiếng Việt (bắt buộc)' : 'English (bỏ trống nếu chưa dịch)'}</legend>
            <label className="block text-xs text-mute">Tên<input name={`${l}.name`} defaultValue={p?.texts[l]?.name ?? ''} required={l === 'vi'} className="input mt-1 text-sm" /></label>
            <label className="block text-xs text-mute">Slug (bỏ trống để tự tạo)<input name={`${l}.slug`} defaultValue={p?.texts[l]?.slug ?? ''} className="input mt-1 text-sm font-mono" /></label>
            <label className="block text-xs text-mute">Mô tả<textarea name={`${l}.description`} defaultValue={p?.texts[l]?.description ?? ''} rows={3} className="input mt-1 text-sm" /></label>
          </fieldset>
        ))}
      </div>
    </form>
  );
}
