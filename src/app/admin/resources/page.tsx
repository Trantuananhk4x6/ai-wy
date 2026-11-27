import Link from 'next/link';
import { requireRole } from '@/modules/identity';
import { contentAdmin } from '@/modules/backoffice';

export const dynamic = 'force-dynamic';

export default async function AdminResources() {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const rows = await contentAdmin.resources(actor);
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Tài nguyên</h1>
        <Link href="/admin/resources/new" className="btn btn-primary">+ Tạo tài nguyên</Link>
      </div>
      <div className="glass mt-6 overflow-x-auto">
        <table className="w-full min-w-[700px] text-sm">
          <thead className="text-left text-xs uppercase text-mute">
            <tr>
              <th className="p-3">Tên (vi)</th>
              <th className="p-3">Loại</th>
              <th className="p-3">Bản dịch</th>
              <th className="p-3">Google Drive</th>
              <th className="p-3">Giá</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-white/5">
                <td className="p-3 font-medium">{r.titleVi}</td>
                <td className="p-3 font-mono text-xs">{r.kind}</td>
                <td className="p-3">
                  {['vi', 'en'].map((l) => (
                    <span
                      key={l}
                      className={`mr-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${r.locales.includes(l) ? 'bg-ok/15 text-ok' : 'bg-danger/15 text-danger'}`}
                    >
                      {l.toUpperCase()}
                    </span>
                  ))}
                </td>
                <td className="p-3">
                  {r.hasDrive ? (
                    <span className="rounded bg-ok/15 px-2 py-0.5 text-xs font-medium text-ok">Có file ✓</span>
                  ) : (
                    <span className="text-xs text-mute">Chưa gắn</span>
                  )}
                </td>
                <td className="p-3 tabular-nums">{r.price != null ? r.price.toLocaleString('vi-VN') + 'đ' : '—'}</td>
                <td className="p-3">{r.status}</td>
                <td className="p-3 text-right">
                  <Link href={`/admin/resources/${r.id}`} className="text-cyan hover:underline">Sửa</Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-mute">Chưa có tài nguyên nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
