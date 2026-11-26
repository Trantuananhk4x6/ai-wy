import Link from 'next/link';
import { desc, eq } from 'drizzle-orm';
import { getDb, schema as S } from '@/db';
import { requireRole } from '../guard';

export const dynamic = 'force-dynamic';

export default async function AdminSkills() {
  await requireRole('ADMIN', 'EDITOR');
  const db = await getDb();
  const skills = await db.select().from(S.skills).orderBy(desc(S.skills.updatedAt));
  const trs = await db.select({ skillId: S.skillTranslations.skillId, locale: S.skillTranslations.locale, title: S.skillTranslations.title }).from(S.skillTranslations);
  const products = await db.select().from(S.products).where(eq(S.products.type, 'SKILL'));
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
            {skills.map((s) => {
              const tr = trs.filter((t) => t.skillId === s.id);
              const vi = tr.find((t) => t.locale === 'vi');
              const p = products.find((x) => x.skillId === s.id && x.isActive);
              return (
                <tr key={s.id} className="border-t border-white/5">
                  <td className="p-3 font-medium">{vi?.title ?? tr[0]?.title}</td>
                  <td className="p-3">{['vi', 'en'].map((l) => <span key={l} className={`mr-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${tr.some((t) => t.locale === l) ? 'bg-ok/15 text-ok' : 'bg-danger/15 text-danger'}`}>{l.toUpperCase()}</span>)}</td>
                  <td className="p-3">{s.accessMode}</td>
                  <td className="p-3 tabular-nums">{p ? p.priceVnd.toLocaleString('vi-VN') + 'đ' : '—'}</td>
                  <td className="p-3">{s.status}</td>
                  <td className="p-3 tabular-nums">{s.copies}</td>
                  <td className="p-3 text-right"><Link href={`/admin/skills/${s.id}`} className="text-cyan hover:underline">Sửa</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
