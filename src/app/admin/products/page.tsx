import Link from 'next/link';
import { requireRole } from '@/modules/identity';
import { contentAdmin } from '@/modules/backoffice';

export const dynamic = 'force-dynamic';

export default async function AdminProducts() {
  const actor = await requireRole('ADMIN');
  const rows = await contentAdmin.products(actor);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Combo & gói Pro</h1>
        <div className="flex gap-2">
          <Link href="/admin/products/new?type=COMBO" className="btn btn-primary">+ Combo</Link>
          <Link href="/admin/products/new?type=MEMBERSHIP" className="btn btn-ghost">+ Gói Pro</Link>
        </div>
      </div>
      <div className="glass mt-6 overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="text-left text-xs uppercase text-mute"><tr><th className="p-3">Loại</th><th className="p-3">Tên</th><th className="p-3">Giá</th><th className="p-3">Giá KM</th><th className="p-3">Thời hạn / thành phần</th><th className="p-3">Bán</th><th className="p-3" /></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-t border-white/5">
                <td className="p-3">{p.type === 'COMBO' ? 'Combo' : 'Pro'}</td>
                <td className="p-3 font-medium">{p.nameVi}</td>
                <td className="p-3 tabular-nums">{p.priceVnd.toLocaleString('vi-VN')}đ</td>
                <td className="p-3 tabular-nums">{p.salePriceVnd != null ? p.salePriceVnd.toLocaleString('vi-VN') + 'đ' : '—'}</td>
                <td className="p-3">{p.type === 'COMBO' ? `${p.items} thành phần` : p.accessDays ? `${p.accessDays} ngày` : 'Trọn đời'}</td>
                <td className={`p-3 ${p.isActive ? 'text-ok' : 'text-mute'}`}>{p.isActive ? 'Đang bán' : 'Tạm ẩn'}</td>
                <td className="p-3 text-right"><Link href={`/admin/products/${p.id}`} className="text-cyan hover:underline">Sửa</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
