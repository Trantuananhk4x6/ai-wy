import Link from 'next/link';
import { requireRole } from '@/modules/identity';
import { bundleAdmin } from '@/modules/backoffice';
import { deletePriceTierAction, savePriceTierAction } from '@/modules/backoffice/actions';
import { formatVnd } from '@/shared/lib/format';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  FORBIDDEN: 'Bạn không có quyền sửa giá.',
  NOT_FOUND: 'Không tìm thấy bậc giá.',
  TIER_KEY_INVALID: 'Mã bậc chỉ gồm chữ thường, số và gạch nối (2–31 ký tự).',
  TIER_KEY_EXISTS: 'Mã bậc này đã tồn tại.',
  TIER_RANGE_INVALID: 'Khoảng giá không hợp lệ: giá tối đa phải ≥ giá tối thiểu.',
  TIER_IN_USE: 'Bậc này đang được gán cho sản phẩm. Chuyển các sản phẩm đó sang bậc khác trước khi xoá.',
  TOO_MANY_TIERS: 'Đã đạt giới hạn số bậc giá.',
  VI_TITLE_REQUIRED: 'Cần nhập tên tiếng Việt.',
};

export default async function AdminPriceTiers({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const actor = await requireRole('ADMIN');
  const q = await searchParams;
  const tiers = await bundleAdmin.priceTiers(actor);

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold">Bậc giá</h1>
      <p className="mt-1 text-sm text-mute">
        Khoảng giá cho từng loại sản phẩm. Hệ thống <b>cảnh báo</b> khi bạn đặt giá lệch bậc đã gán — cảnh báo chứ không chặn,
        vì luôn có trường hợp cần bán ngoài bậc. Đây là dữ liệu, sửa không cần deploy.
      </p>

      {q.error && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{ERRORS[q.error] ?? `Lỗi: ${q.error}`}</p>}
      {q.saved && !q.error && <p className="mt-4 rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm text-ok">Đã lưu.</p>}

      {tiers.length === 0 ? (
        <div className="glass mt-6 p-6 text-sm text-mute">Chưa có bậc giá nào. Thêm bậc đầu tiên bằng form bên dưới.</div>
      ) : (
        <div className="glass mt-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/[0.07] text-left text-xs text-mute">
                <th className="px-4 py-3 font-medium">Thứ tự</th>
                <th className="px-4 py-3 font-medium">Mã</th>
                <th className="px-4 py-3 font-medium">Tên</th>
                <th className="px-4 py-3 font-medium">Khoảng giá</th>
                <th className="px-4 py-3 font-medium">Dành cho</th>
                <th className="px-4 py-3 text-right font-medium">Sản phẩm</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {tiers.map((t) => (
                <tr key={t.id} className={`border-b border-white/[0.04] last:border-0 ${t.isActive ? '' : 'opacity-50'}`}>
                  <td className="px-4 py-3 tabular-nums text-mute">{t.sortOrder}</td>
                  <td className="px-4 py-3 font-mono text-xs">{t.key}</td>
                  <td className="px-4 py-3">{t.nameVi}{!t.isActive && <span className="ml-2 text-xs text-mute">(tắt)</span>}</td>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                    {formatVnd(t.minVnd, 'vi')}{t.maxVnd != null ? ` – ${formatVnd(t.maxVnd, 'vi')}` : ' trở lên'}
                  </td>
                  <td className="px-4 py-3 text-xs text-mute">{t.audienceVi || '—'}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{t.productCount}</td>
                  <td className="px-4 py-3 text-right">
                    {t.productCount === 0 ? (
                      <form action={deletePriceTierAction}>
                        <input type="hidden" name="id" value={t.id} />
                        <button className="btn btn-ghost !min-h-8 text-xs">Xoá</button>
                      </form>
                    ) : <span className="text-xs text-mute">đang dùng</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form action={savePriceTierAction} className="glass mt-4 space-y-4 p-5">
        <h2 className="text-sm font-semibold">Thêm / sửa bậc giá</h2>
        <p className="-mt-2 text-xs text-mute">Nhập đúng mã của một bậc đang có để sửa bậc đó; mã mới thì tạo bậc mới.</p>

        <div className="grid gap-4 sm:grid-cols-4">
          <label className="block">
            <span className="text-xs text-mute">Mã bậc</span>
            <input name="key" required placeholder="basic" className="input mt-1 w-full font-mono text-xs" />
          </label>
          <label className="block">
            <span className="text-xs text-mute">Thứ tự</span>
            <input name="sortOrder" defaultValue={tiers.length + 1} inputMode="numeric" className="input mt-1 w-full text-sm" />
          </label>
          <label className="block">
            <span className="text-xs text-mute">Giá tối thiểu (VND)</span>
            <input name="minVnd" defaultValue="0" inputMode="numeric" className="input mt-1 w-full text-sm" />
          </label>
          <label className="block">
            <span className="text-xs text-mute">Giá tối đa (trống = không trần)</span>
            <input name="maxVnd" inputMode="numeric" className="input mt-1 w-full text-sm" />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs text-mute">Tên (vi)</span>
            <input name="nameVi" required placeholder="Skill lẻ cơ bản" className="input mt-1 w-full text-sm" />
          </label>
          <label className="block">
            <span className="text-xs text-mute">Tên (en)</span>
            <input name="nameEn" placeholder="Basic skill" className="input mt-1 w-full text-sm" />
          </label>
          <label className="block">
            <span className="text-xs text-mute">Dành cho (vi)</span>
            <input name="audienceVi" placeholder="Sinh viên, việc đơn giản" className="input mt-1 w-full text-sm" />
          </label>
          <label className="block">
            <span className="text-xs text-mute">Dành cho (en)</span>
            <input name="audienceEn" className="input mt-1 w-full text-sm" />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked />Đang dùng</label>
        <button className="btn btn-primary !min-h-9 text-sm">Lưu bậc giá</button>
      </form>

      <p className="mt-6 text-xs text-mute">
        Gán bậc cho từng combo ở <Link href="/admin/bundles" className="text-cyan hover:underline">Gói &amp; combo</Link>.
      </p>
    </div>
  );
}
