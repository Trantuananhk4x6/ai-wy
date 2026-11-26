import Link from 'next/link';
import { requireRole } from '@/modules/identity';
import { contentAdmin } from '@/modules/backoffice';

export const dynamic = 'force-dynamic';

export default async function AdminCourses() {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const rows = await contentAdmin.courses(actor);
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Khóa học</h1>
        <Link href="/admin/courses/new" className="btn btn-primary">+ Tạo khóa học</Link>
      </div>
      <div className="glass mt-6 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs uppercase text-mute"><tr><th className="p-3">Tên (vi)</th><th className="p-3">Bản dịch</th><th className="p-3">Số bài</th><th className="p-3">Giá</th><th className="p-3">Trạng thái</th><th className="p-3" /></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-t border-white/5">
                <td className="p-3 font-medium">{c.titleVi}</td>
                <td className="p-3">{['vi', 'en'].map((l) => <span key={l} className={`mr-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${c.locales.includes(l) ? 'bg-ok/15 text-ok' : 'bg-danger/15 text-danger'}`}>{l.toUpperCase()}</span>)}</td>
                <td className="p-3 tabular-nums">{c.lessons}</td>
                <td className="p-3 tabular-nums">{c.price != null ? c.price.toLocaleString('vi-VN') + 'đ' : '—'}</td>
                <td className="p-3">{c.status}</td>
                <td className="p-3 text-right"><Link href={`/admin/courses/${c.id}`} className="text-cyan hover:underline">Sửa</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
