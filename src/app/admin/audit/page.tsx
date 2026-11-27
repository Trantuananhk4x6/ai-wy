import { requireRole } from '@/modules/identity';
import { backofficeService } from '@/modules/backoffice';

export const dynamic = 'force-dynamic';

function badgeTone(action: string) {
  if (action.includes('REFUND') || action.includes('REVOKE') || action.includes('DELETE')) return 'bg-danger/15 text-danger';
  if (action.includes('GRANT') || action.includes('CONFIRM') || action.includes('CREATE')) return 'bg-ok/15 text-ok';
  if (action.includes('ROLE') || action.includes('ASSIGN')) return 'bg-amber/15 text-amber';
  return 'bg-cyan/15 text-cyan';
}

export default async function AdminAudit() {
  const actor = await requireRole('ADMIN');
  const logs = await backofficeService.auditLogs(actor, 200);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Nhật ký quản trị</h1>
      <div className="glass overflow-x-auto">
        <table className="w-full min-w-[880px] text-sm">
          <thead className="text-left text-xs uppercase text-mute">
            <tr>
              <th className="p-3">Thời gian</th>
              <th className="p-3">Người thực hiện</th>
              <th className="p-3">Hành động</th>
              <th className="p-3">Đối tượng</th>
              <th className="p-3">Dữ liệu</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-sm text-mute">Chưa có bản ghi nhật ký nào.</td>
              </tr>
            ) : logs.map((l) => (
              <tr key={l.id} className="border-t border-white/5 align-top">
                <td className="p-3 whitespace-nowrap text-xs text-mute">
                  {l.at.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                </td>
                <td className="p-3 text-xs">{l.actorEmail ?? 'Hệ thống'}</td>
                <td className="p-3">
                  <span className={`inline-block rounded px-2 py-0.5 font-mono text-xs font-medium ${badgeTone(l.action)}`}>
                    {l.action}
                  </span>
                </td>
                <td className="p-3 text-xs">
                  <span className="text-mute">{l.entity}</span>{' '}
                  <span className="font-mono text-ink">{l.entityId}</span>
                </td>
                <td className="p-3">
                  {l.data != null ? (
                    <pre className="max-w-md overflow-x-auto rounded bg-black/30 p-2 font-mono text-[11px] text-mute">
                      {JSON.stringify(l.data, null, 2)}
                    </pre>
                  ) : (
                    <span className="text-xs text-mute">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
