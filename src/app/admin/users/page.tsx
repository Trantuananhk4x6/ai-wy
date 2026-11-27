import { requireRole } from '@/modules/identity';
import type { Role } from '@/modules/identity/domain/user';
import { backofficeService, contentAdmin } from '@/modules/backoffice';
import { grantEntitlementAction, revokeEntitlementAction, updateUserRoleAction } from '@/modules/backoffice/actions';
import { Notice } from '../_ui/Notice';

export const dynamic = 'force-dynamic';

const ROLES: Role[] = ['MEMBER', 'EDITOR', 'SUPPORT', 'ADMIN'];
const fmt = (d: Date | null) => (d ? d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }) : 'Trọn đời');

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const actor = await requireRole('ADMIN');
  const sp = await searchParams;
  const [users, catalog] = await Promise.all([
    backofficeService.users(actor),
    contentAdmin.catalogOptions(actor),
  ]);

  const titleByKey = new Map<string, string>(catalog.map((c) => [`${c.type}:${c.id}`, c.title]));
  const courses = catalog.filter((c) => c.type === 'COURSE');
  const skills = catalog.filter((c) => c.type === 'SKILL');
  const resources = catalog.filter((c) => c.type === 'RESOURCE');

  const labelFor = (type: string, id: string) => {
    if (type === 'MEMBERSHIP') return 'Pro Membership';
    return titleByKey.get(`${type}:${id}`) ?? `${type}:${id.slice(0, 8)}`;
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Người dùng &amp; Quyền truy cập</h1>
      <Notice saved={sp.saved} error={sp.error} />

      <section className="glass p-5">
        <h2 className="text-base font-semibold">Cấp quyền thủ công</h2>
        <form action={grantEntitlementAction} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm lg:col-span-2">
            Người dùng
            <select name="userId" required className="input mt-1">
              <option value="">— Chọn người dùng —</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.email} ({u.name})
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm lg:col-span-2">
            Nội dung / Gói
            <select name="target" required className="input mt-1">
              <option value="MEMBERSHIP:PRO">Gói Pro Membership (toàn thư viện)</option>
              {courses.length > 0 && (
                <optgroup label="Khóa học">
                  {courses.map((c) => <option key={c.id} value={`COURSE:${c.id}`}>{c.title}</option>)}
                </optgroup>
              )}
              {skills.length > 0 && (
                <optgroup label="Skill">
                  {skills.map((s) => <option key={s.id} value={`SKILL:${s.id}`}>{s.title}</option>)}
                </optgroup>
              )}
              {resources.length > 0 && (
                <optgroup label="Tài nguyên">
                  {resources.map((r) => <option key={r.id} value={`RESOURCE:${r.id}`}>{r.title}</option>)}
                </optgroup>
              )}
            </select>
          </label>

          <label className="text-sm">
            Số ngày (trống = trọn đời)
            <input name="days" type="number" min={1} placeholder="VD: 30, 365" className="input mt-1" />
          </label>

          <label className="text-sm sm:col-span-2 lg:col-span-4">
            Ghi chú / lý do cấp quyền
            <input name="note" required minLength={2} placeholder="VD: Quà tặng đối tác / Hỗ trợ chuyển tài khoản" className="input mt-1" />
          </label>

          <div className="flex items-end">
            <button className="btn btn-primary w-full">Cấp quyền</button>
          </div>
        </form>
      </section>

      <div className="glass overflow-x-auto">
        <table className="w-full min-w-[920px] text-sm">
          <thead className="text-left text-xs uppercase text-mute">
            <tr>
              <th className="p-3">Người dùng</th>
              <th className="p-3">Vai trò</th>
              <th className="p-3">Quyền đang hoạt động</th>
              <th className="p-3">Ngày tạo</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-white/5 align-top">
                <td className="p-3">
                  <div className="font-medium">{u.name}</div>
                  <div className="text-xs text-mute">{u.email}</div>
                  {u.profession && <div className="mt-0.5 text-xs text-mute/80">{u.profession}</div>}
                </td>
                <td className="p-3">
                  <form action={updateUserRoleAction} className="flex items-center gap-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <select name="role" defaultValue={u.role} className="input !min-h-8 !w-auto text-xs">
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <button className="btn btn-ghost !min-h-8 !px-2.5 text-xs">Lưu</button>
                  </form>
                </td>
                <td className="p-3">
                  {u.activeEntitlements.length === 0 ? (
                    <span className="text-xs text-mute">Chưa có quyền</span>
                  ) : (
                    <div className="space-y-1.5">
                      {u.activeEntitlements.map((e) => (
                        <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-xs">
                          <div className="space-y-0.5">
                            <div>
                              <span className="mr-1.5 rounded bg-cyan/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan">{e.resourceType}</span>
                              <span className="font-medium">{labelFor(e.resourceType, e.resourceId)}</span>
                            </div>
                            <div className="text-[11px] text-mute">
                              Nguồn: {e.source} · Hạn: {fmt(e.expiresAt)}
                              {e.note ? ` · ${e.note}` : ''}
                            </div>
                          </div>
                          <form action={revokeEntitlementAction}>
                            <input type="hidden" name="entitlementId" value={e.id} />
                            <input type="hidden" name="note" value="Thu hồi từ trang quản trị" />
                            <button className="btn btn-ghost !min-h-7 !px-2 border-danger/40 text-[11px] text-danger hover:bg-danger/10">Thu hồi</button>
                          </form>
                        </div>
                      ))}
                    </div>
                  )}
                </td>
                <td className="p-3 text-xs text-mute">
                  {u.createdAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
