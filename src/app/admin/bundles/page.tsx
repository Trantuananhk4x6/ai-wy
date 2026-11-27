import Link from 'next/link';
import { requireRole } from '@/modules/identity';
import { bundleAdmin } from '@/modules/backoffice';
import { syncAllBundlesAction } from '@/modules/backoffice/actions';
import { formatVnd } from '@/shared/lib/format';

export const dynamic = 'force-dynamic';

const MODE_LABEL = { MANUAL: 'Chọn tay', RULE: 'Theo luật', BOTH: 'Tay + luật' } as const;
const STRATEGY_LABEL = { MANUAL: 'Đặt tay', DISCOUNT_FROM_SUM: 'Giảm % theo tổng', FIXED_PER_ITEM: 'Giá/món' } as const;

const fmtDate = (d: Date | null) => (d ? d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'chưa đồng bộ');

export default async function AdminBundles({ searchParams }: { searchParams: Promise<{ syncedAll?: string; failed?: string }> }) {
  const actor = await requireRole('ADMIN');
  const q = await searchParams;
  const rows = await bundleAdmin.bundles(actor);
  const ruleDriven = rows.filter((r) => r.rule.mode !== 'MANUAL').length;

  return (
    <div>
      <h1 className="text-2xl font-bold">Gói &amp; combo</h1>
      <p className="mt-1 text-sm text-mute">
        Thành viên combo mô tả bằng <b>luật</b> (nhóm, nghề, mục tiêu, cấp độ) thay vì liệt kê từng món, nên thêm skill mới là combo tự đủ.
        Giá suy ra từ giá thành phần. Luật chỉ đổi quyền người đã mua khi bạn bấm <b>đồng bộ</b>.
      </p>

      {q.syncedAll && (
        <p className={`mt-4 rounded-lg border p-3 text-sm ${Number(q.failed) > 0 ? 'border-amber/40 bg-amber/10 text-amber' : 'border-ok/30 bg-ok/10 text-ok'}`}>
          Đã đồng bộ {q.syncedAll} combo{Number(q.failed) > 0 ? `, ${q.failed} combo lỗi (mở từng combo để xem lý do)` : ''}.
        </p>
      )}

      {rows.length === 0 ? (
        <div className="glass mt-6 p-6 text-sm text-mute">
          Chưa có combo nào. Tạo combo ở <Link href="/admin/products" className="text-cyan hover:underline">Combo &amp; gói Pro</Link> rồi quay lại đây cấu hình luật.
        </div>
      ) : (
        <>
          {ruleDriven > 0 && (
            <form action={syncAllBundlesAction} className="glass mt-5 flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-56 flex-1">
                <p className="text-sm font-semibold">Đồng bộ tất cả ({ruleDriven} combo theo luật)</p>
                <p className="mt-0.5 text-xs text-mute">Dùng sau khi thêm skill mới hoặc đổi % giảm. Combo “Chọn tay” không bị ảnh hưởng.</p>
              </div>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="applyPrice" />Đặt luôn giá đề xuất</label>
              <button className="btn btn-primary !min-h-9 text-xs">Đồng bộ tất cả</button>
            </form>
          )}

          <div className="mt-4 space-y-3">
            {rows.map((b) => (
              <div key={b.productId} className="glass flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-56 flex-1">
                  <p className="font-semibold">{b.nameVi ?? b.productId}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-mute">
                    <span className="badge border-white/15 bg-white/[0.04]">{MODE_LABEL[b.rule.mode]}</span>
                    <span className="badge border-white/15 bg-white/[0.04]">{STRATEGY_LABEL[b.pricing.strategy]}</span>
                    {b.pricing.strategy === 'DISCOUNT_FROM_SUM' && <span>giảm {b.pricing.discountPercent}%</span>}
                    <span>· {b.lastSyncedCount} món · {fmtDate(b.lastSyncedAt)}</span>
                  </p>
                </div>
                <p className="text-lg font-bold tabular-nums">{formatVnd(b.priceVnd, 'vi')}</p>
                <Link href={`/admin/bundles/${b.productId}`} className="btn btn-primary !min-h-9 text-xs">Cấu hình</Link>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="mt-6 text-xs text-mute">
        Khoảng giá từng bậc đặt ở <Link href="/admin/price-tiers" className="text-cyan hover:underline">Bậc giá</Link>.
      </p>
    </div>
  );
}
