import Link from 'next/link';
import { requireRole } from '@/modules/identity';
import { contentAdmin } from '@/modules/backoffice';
import { goalLabel } from '@/modules/catalog/domain/goals';
import { Notice } from '../_ui/Notice';

export const dynamic = 'force-dynamic';

export default async function AdminPosts({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const actor = await requireRole('ADMIN', 'EDITOR');
  const [rows, sp] = await Promise.all([contentAdmin.posts(actor), searchParams]);
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Bài viết</h1>
        <Link href="/admin/posts/new" className="btn btn-primary">+ Viết bài mới</Link>
      </div>
      <div className="mt-4">
        <Notice saved={sp.saved} error={sp.error} />
      </div>
      <div className="glass mt-6 overflow-x-auto">
        <table className="w-full min-w-[740px] text-sm">
          <thead className="text-left text-xs uppercase text-mute">
            <tr>
              <th className="p-3">Tiêu đề (vi)</th>
              <th className="p-3">Bản dịch</th>
              <th className="p-3">Mục tiêu</th>
              <th className="p-3">Đọc</th>
              <th className="p-3">Nổi bật</th>
              <th className="p-3">Trạng thái</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-t border-white/5">
                <td className="p-3 font-medium">{p.titleVi ?? '(chưa có tiêu đề)'}</td>
                <td className="p-3">
                  {['vi', 'en'].map((l) => (
                    <span
                      key={l}
                      className={`mr-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${p.locales.includes(l) ? 'bg-ok/15 text-ok' : 'bg-danger/15 text-danger'}`}
                    >
                      {l.toUpperCase()}
                    </span>
                  ))}
                </td>
                <td className="p-3 text-xs text-mute">{p.goal ? goalLabel(p.goal, 'vi') : '—'}</td>
                <td className="p-3 tabular-nums">{p.readingMin} phút</td>
                <td className="p-3">
                  {p.isFeatured ? (
                    <span className="rounded bg-cyan/15 px-2 py-0.5 text-xs font-medium text-cyan">Nổi bật</span>
                  ) : (
                    <span className="text-xs text-mute">—</span>
                  )}
                </td>
                <td className="p-3">{p.status}</td>
                <td className="p-3 text-right">
                  <Link href={`/admin/posts/${p.id}`} className="text-cyan hover:underline">Sửa</Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-mute">Chưa có bài viết nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
