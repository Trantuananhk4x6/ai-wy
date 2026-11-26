import Link from 'next/link';
import { requireRole } from '@/modules/identity';
import { backofficeService } from '@/modules/backoffice';

export const dynamic = 'force-dynamic';

export default async function AdminSkills() {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const skills = await backofficeService.skills(actor);
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Skill</h1>
        <Link href="/admin/skills/new" className="btn btn-primary">+ Tạo skill</Link>
      </div>
      <div className="glass mt-6 overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs uppercase text-mute"><tr><th className="p-3">Tên (vi)</th><th className="p-3">Bản dịch</th><th className="p-3">Chế độ</th><th className="p-3">Giá</th><th className="p-3">Trạng thái</th><th className="p-3">Lượt copy</th><th className="p-3" /></tr></thead>
          <tbody>
            {skills.map((s) => (
              <tr key={s.id} className="border-t border-white/5">
                <td className="p-3 font-medium">{s.titleVi}</td>
                <td className="p-3">{['vi', 'en'].map((l) => <span key={l} className={`mr-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${s.locales.includes(l) ? 'bg-ok/15 text-ok' : 'bg-danger/15 text-danger'}`}>{l.toUpperCase()}</span>)}</td>
                <td className="p-3">{s.accessMode}</td>
                <td className="p-3 tabular-nums">{s.price != null ? s.price.toLocaleString('vi-VN') + 'đ' : '—'}</td>
                <td className="p-3">{s.status}</td>
                <td className="p-3 tabular-nums">{s.copies}</td>
                <td className="p-3 text-right"><Link href={`/admin/skills/${s.id}`} className="text-cyan hover:underline">Sửa</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
