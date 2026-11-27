import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/modules/identity';
import { bundleAdmin } from '@/modules/backoffice';
import { saveBundleConfigAction, setProductTierAction, syncBundleAction } from '@/modules/backoffice/actions';
import { isDomainError } from '@/shared/lib/errors';
import { formatVnd } from '@/shared/lib/format';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  FORBIDDEN: 'Bạn không có quyền sửa giá.',
  NOT_FOUND: 'Không tìm thấy combo.',
  BUNDLE_EMPTY: 'Luật hiện tại không khớp món nào nên không đồng bộ — thành viên cũ giữ nguyên. Nới tiêu chí rồi thử lại.',
  DISCOUNT_INVALID: '% giảm phải từ 0 đến 90.',
  FLOOR_ABOVE_CAP: 'Giá sàn không được cao hơn giá trần.',
  MAX_ITEMS_INVALID: 'Trần số món không được âm.',
  ROUND_INVALID: 'Bước làm tròn không được âm.',
};

const NOTE_LABEL: Record<string, string> = {
  ROUNDED: 'đã làm tròn lên',
  FLOOR_APPLIED: 'đã nâng lên giá sàn',
  CAP_APPLIED: 'đã hạ xuống giá trần',
  CAPPED_TO_SUM: 'kẹp về tổng giá lẻ — combo chưa đủ món để đáng mức sàn đang đặt',
  NO_ITEMS: 'chưa có món nào',
  MANUAL: 'giá đặt tay',
};

const LEVELS = [['BEGINNER', 'Cơ bản'], ['INTERMEDIATE', 'Trung cấp'], ['ADVANCED', 'Nâng cao']] as const;
const ITEM_TYPES = [['SKILL', 'Skill'], ['COURSE', 'Khóa học'], ['RESOURCE', 'Tài nguyên']] as const;

type Search = { error?: string; saved?: string; synced?: string; added?: string; removed?: string; price?: string };

export default async function BundleConfigPage(
  { params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> },
) {
  const actor = await requireRole('ADMIN');
  const { id } = await params;
  const q = await searchParams;

  let p;
  try {
    p = await bundleAdmin.preview(actor, id);
  } catch (e) {
    if (isDomainError(e)) notFound();
    throw e;
  }
  const [facets, tiers] = await Promise.all([bundleAdmin.facets(actor), bundleAdmin.priceTiers(actor)]);
  const { rule, pricing, price, diff } = p;
  const checked = (arr: readonly string[], v: string) => arr.includes(v);

  return (
    <div className="max-w-4xl">
      <Link href="/admin/bundles" className="text-xs text-mute hover:text-ink">← Gói &amp; combo</Link>
      <h1 className="mt-3 text-2xl font-bold">{p.nameVi ?? id}</h1>

      {q.error && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{ERRORS[q.error] ?? `Lỗi: ${q.error}`}</p>}
      {q.saved && !q.error && <p className="mt-4 rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm text-ok">Đã lưu cấu hình. Bấm “Đồng bộ” để áp vào thành viên combo.</p>}
      {q.synced && (
        <p className="mt-4 rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm text-ok">
          Đã đồng bộ {q.synced} món (thêm {q.added ?? 0}, bớt {q.removed ?? 0}){q.price ? `, giá đặt thành ${formatVnd(Number(q.price), 'vi')}` : ''}.
        </p>
      )}

      {/* Xem trước: luật sinh ra những món nào, lệch gì so với đang lưu, giá bao nhiêu */}
      <section className="glass mt-5 p-5">
        <h2 className="text-sm font-semibold">Xem trước (chưa ghi gì)</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-4">
          <div><p className="text-xs text-mute">Số món theo luật</p><p className="text-xl font-bold tabular-nums">{p.members.length}</p></div>
          <div><p className="text-xs text-mute">Tổng giá lẻ</p><p className="text-xl font-bold tabular-nums">{formatVnd(price.sumOfPartsVnd, 'vi')}</p></div>
          <div>
            <p className="text-xs text-mute">Giá đề xuất</p>
            <p className="text-xl font-bold tabular-nums text-cyan">{formatVnd(price.suggestedVnd, 'vi')}</p>
            <p className="text-xs text-mute">đang bán {formatVnd(p.currentPriceVnd, 'vi')}</p>
          </div>
          <div><p className="text-xs text-mute">Khách tiết kiệm</p><p className="text-xl font-bold tabular-nums text-ok">{price.savePercent}%</p></div>
        </div>

        {price.notes.length > 0 && (
          <p className="mt-3 text-xs text-mute">Quy tắc đã can thiệp: {price.notes.map((n) => NOTE_LABEL[n] ?? n).join('; ')}.</p>
        )}
        {p.tierWarning && (
          <p className="mt-2 text-xs text-amber">
            {p.tierWarning.code === 'NO_TIER' && 'Combo chưa gán bậc giá — gán để hệ thống cảnh báo khi giá lệch khoảng.'}
            {p.tierWarning.code === 'BELOW_TIER' && `Giá đề xuất thấp hơn bậc “${p.tierWarning.tierKey}” (tối thiểu ${formatVnd(p.tierWarning.minVnd, 'vi')}).`}
            {p.tierWarning.code === 'ABOVE_TIER' && `Giá đề xuất cao hơn bậc “${p.tierWarning.tierKey}” (tối đa ${formatVnd(p.tierWarning.maxVnd, 'vi')}).`}
          </p>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <p className="text-xs font-semibold text-ok">Sẽ thêm ({diff.added.length})</p>
            <ul className="mt-1 space-y-0.5 text-xs text-mute">{diff.added.map((m) => <li key={m.productId}>+ {m.name}</li>)}</ul>
          </div>
          <div>
            <p className="text-xs font-semibold text-danger">Sẽ bớt ({diff.removed.length})</p>
            <ul className="mt-1 space-y-0.5 text-xs text-mute">{diff.removed.map((m) => <li key={`${m.itemType}:${m.itemId}`}>− {m.itemId}</li>)}</ul>
          </div>
          <div><p className="text-xs font-semibold">Giữ nguyên</p><p className="mt-1 text-xs text-mute">{diff.unchanged} món</p></div>
        </div>

        <form action={syncBundleAction} className="mt-4 flex flex-wrap items-center gap-3 border-t border-white/[0.07] pt-4">
          <input type="hidden" name="productId" value={id} />
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="applyPrice" defaultChecked={pricing.strategy !== 'MANUAL'} />Đặt luôn giá đề xuất</label>
          <button className="btn btn-primary !min-h-9 text-xs">Đồng bộ vào combo</button>
          <span className="text-xs text-mute">Đây là chỗ duy nhất quyền của người đã mua thay đổi.</span>
        </form>
      </section>

      {/* Cấu hình luật + giá */}
      <form action={saveBundleConfigAction} className="glass mt-4 space-y-5 p-5">
        <input type="hidden" name="productId" value={id} />
        <h2 className="text-sm font-semibold">Luật chọn thành viên</h2>
        <p className="-mt-3 text-xs text-mute">Để trống một tiêu chí = không lọc theo tiêu chí đó. Trong cùng tiêu chí là <b>hoặc</b>, giữa các tiêu chí là <b>và</b>.</p>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs text-mute">Cách chọn</span>
            <select name="mode" defaultValue={rule.mode} className="input mt-1 w-full text-sm">
              <option value="MANUAL">Chọn tay (giữ danh sách đang có)</option>
              <option value="RULE">Theo luật</option>
              <option value="BOTH">Chọn tay + thêm theo luật</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-mute">Thứ tự khi có trần số món</span>
            <select name="sortBy" defaultValue={rule.sortBy} className="input mt-1 w-full text-sm">
              <option value="PRICE_DESC">Giá cao trước</option>
              <option value="PRICE_ASC">Giá thấp trước</option>
              <option value="NAME">Theo tên</option>
            </select>
          </label>
        </div>

        <fieldset>
          <legend className="text-xs text-mute">Nhóm</legend>
          <div className="mt-1 flex flex-wrap gap-3">
            {facets.categoryKeys.map((c) => (
              <label key={c.key} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" name="categoryKeys" value={c.key} defaultChecked={checked(rule.categoryKeys, c.key)} />{c.name}
              </label>
            ))}
            {facets.categoryKeys.length === 0 && <span className="text-xs text-mute">Chưa có nhóm nào trong danh mục.</span>}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-xs text-mute">Nghề</legend>
          <div className="mt-1 flex flex-wrap gap-3">
            {facets.professions.map((v) => (
              <label key={v} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="professions" value={v} defaultChecked={checked(rule.professions, v)} />{v}</label>
            ))}
            {facets.professions.length === 0 && <span className="text-xs text-mute">Chưa có nghề nào được gán cho skill.</span>}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-xs text-mute">Mục tiêu công việc</legend>
          <div className="mt-1 flex flex-wrap gap-3">
            {facets.goals.map((v) => (
              <label key={v} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="goals" value={v} defaultChecked={checked(rule.goals, v)} />{v}</label>
            ))}
            {facets.goals.length === 0 && <span className="text-xs text-mute">Chưa có mục tiêu nào được gán.</span>}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset>
            <legend className="text-xs text-mute">Cấp độ</legend>
            <div className="mt-1 flex flex-wrap gap-3">
              {LEVELS.map(([v, label]) => (
                <label key={v} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="levels" value={v} defaultChecked={checked(rule.levels, v)} />{label}</label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-xs text-mute">Loại món</legend>
            <div className="mt-1 flex flex-wrap gap-3">
              {ITEM_TYPES.map(([v, label]) => (
                <label key={v} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="itemTypes" value={v} defaultChecked={checked(rule.itemTypes, v)} />{label}</label>
              ))}
            </div>
          </fieldset>
        </div>

        <label className="block">
          <span className="text-xs text-mute">Loại trừ đích danh (id sản phẩm, phân cách bằng dấu phẩy)</span>
          <input name="excludeProductIds" defaultValue={rule.excludeProductIds.join(', ')} className="input mt-1 w-full font-mono text-xs" />
          <span className="mt-1 block text-xs text-mute">Chỗ diễn đạt “cả nhóm trừ bộ mẫu thương hiệu”.</span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs text-mute">Trần số món (trống = không giới hạn)</span>
            <input name="maxItems" defaultValue={rule.maxItems ?? ''} inputMode="numeric" className="input mt-1 w-full text-sm" />
          </label>
          <label className="flex items-end gap-2 text-sm">
            <input type="checkbox" name="includeFree" defaultChecked={rule.includeFree} />
            <span>Cho cả skill miễn phí vào combo<span className="block text-xs text-mute">Mặc định không: skill miễn phí là để kéo khách.</span></span>
          </label>
        </div>

        <h2 className="border-t border-white/[0.07] pt-5 text-sm font-semibold">Quy tắc giá</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs text-mute">Chiến lược</span>
            <select name="strategy" defaultValue={pricing.strategy} className="input mt-1 w-full text-sm">
              <option value="MANUAL">Đặt tay</option>
              <option value="DISCOUNT_FROM_SUM">Giảm % theo tổng giá lẻ</option>
              <option value="FIXED_PER_ITEM">Giá cố định mỗi món</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-mute">% giảm so với mua lẻ</span>
            <input name="discountPercent" defaultValue={pricing.discountPercent} inputMode="numeric" className="input mt-1 w-full text-sm" />
          </label>
          <label className="block">
            <span className="text-xs text-mute">Giá mỗi món (VND)</span>
            <input name="perItemVnd" defaultValue={pricing.perItemVnd} inputMode="numeric" className="input mt-1 w-full text-sm" />
          </label>
          <label className="block">
            <span className="text-xs text-mute">Làm tròn lên bội số</span>
            <select name="roundToVnd" defaultValue={pricing.roundToVnd} className="input mt-1 w-full text-sm">
              <option value="0">Không làm tròn</option>
              <option value="1000">1.000</option>
              <option value="10000">10.000</option>
              <option value="50000">50.000</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-mute">Giá sàn (trống = không có)</span>
            <input name="floorVnd" defaultValue={pricing.floorVnd ?? ''} inputMode="numeric" className="input mt-1 w-full text-sm" />
          </label>
          <label className="block">
            <span className="text-xs text-mute">Giá trần (trống = không có)</span>
            <input name="capVnd" defaultValue={pricing.capVnd ?? ''} inputMode="numeric" className="input mt-1 w-full text-sm" />
          </label>
        </div>

        <button className="btn btn-primary !min-h-9 text-sm">Lưu cấu hình</button>
      </form>

      {/* Bậc giá của combo này */}
      <form action={setProductTierAction} className="glass mt-4 flex flex-wrap items-end gap-3 p-5">
        <input type="hidden" name="productId" value={id} />
        <label className="block min-w-48 flex-1">
          <span className="text-xs text-mute">Bậc giá của combo</span>
          <select name="tierId" className="input mt-1 w-full text-sm">
            <option value="">— chưa gán —</option>
            {tiers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nameVi} ({formatVnd(t.minVnd, 'vi')}{t.maxVnd != null ? ` – ${formatVnd(t.maxVnd, 'vi')}` : '+'})
              </option>
            ))}
          </select>
        </label>
        <button className="btn btn-ghost !min-h-9 text-xs">Gán bậc</button>
      </form>
    </div>
  );
}
