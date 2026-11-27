import { requireRole } from '@/modules/identity';
import { API_SCOPE_LIST, DEFAULT_TOKEN_DAYS, MAX_TOKEN_DAYS, apiTokenService } from '@/modules/backoffice';
import { issueApiTokenAction, revokeApiTokenAction } from '@/modules/backoffice/actions';
import { CopyToken } from './_ui/CopyToken';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  FORBIDDEN: 'Chỉ Admin được tạo và thu hồi token.',
  NOT_FOUND: 'Không tìm thấy token (có thể đã bị thu hồi trước đó).',
  TOKEN_NAME_TOO_SHORT: 'Tên token cần ít nhất 3 ký tự.',
  TOKEN_NAME_TOO_LONG: 'Tên token tối đa 60 ký tự.',
  SCOPES_REQUIRED: 'Chọn ít nhất một phạm vi hợp lệ.',
  EXPIRY_INVALID: `Hạn dùng phải từ 1 đến ${MAX_TOKEN_DAYS} ngày.`,
  NOTE_REQUIRED: 'Nhập lý do thu hồi (ít nhất 3 ký tự).',
};

const SCOPE_LABEL: Record<string, string> = {
  'content:read': 'Đọc danh mục và bài viết',
  'content:write': 'Viết bài, skill, khóa học',
  'catalog:write': 'Sửa combo, gói — ĐỔI GIÁ ĐƯỢC',
  'media:write': 'Tải ảnh và file lên',
  'orders:read': 'Xem đơn hàng (không sửa)',
};

const fmt = (d: Date | null) => (d ? d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—');

export default async function AdminApiTokens(
  { searchParams }: { searchParams: Promise<{ token?: string; name?: string; error?: string; revoked?: string }> },
) {
  const actor = await requireRole('ADMIN');
  const q = await searchParams;
  const tokens = await apiTokenService.list(actor);
  const now = Date.now();
  const state = (t: (typeof tokens)[number]) =>
    t.revokedAt ? { label: 'Đã thu hồi', cls: 'text-mute border-white/15 bg-white/[0.04]' }
      : t.expiresAt.getTime() <= now ? { label: 'Hết hạn', cls: 'text-amber border-amber/35 bg-amber/10' }
        : { label: 'Đang dùng', cls: 'text-ok border-ok/35 bg-ok/10' };

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold">Token cho AI &amp; máy gọi vào</h1>
      <p className="mt-1 text-sm text-mute">
        Token để AI hoặc script tự thêm bài, thêm gói, tải ảnh lên production mà không cần đăng nhập.
        Hệ thống <b>không lưu token</b> — chỉ lưu bản băm. Mất thì tạo cái mới, không xem lại được.
      </p>

      {q.error && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{ERRORS[q.error] ?? `Lỗi: ${q.error}`}</p>}
      {q.revoked && !q.error && <p className="mt-4 rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm text-ok">Đã thu hồi. Token đó chết ngay lập tức.</p>}

      {/* Token thô chỉ xuất hiện đúng một lần, ngay sau khi tạo */}
      {q.token && <CopyToken token={q.token} name={q.name ?? ''} />}

      <form action={issueApiTokenAction} className="glass mt-4 space-y-4 p-5">
        <h2 className="text-sm font-semibold">Tạo token mới</h2>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block sm:col-span-2">
            <span className="text-xs text-mute">Tên — đặt để sau này còn biết token nào của việc gì</span>
            <input name="name" required placeholder="Claude viết blog" className="input mt-1 w-full text-sm" />
          </label>
          <label className="block">
            <span className="text-xs text-mute">Hạn dùng (ngày, tối đa {MAX_TOKEN_DAYS})</span>
            <input name="days" defaultValue={DEFAULT_TOKEN_DAYS} inputMode="numeric" className="input mt-1 w-full text-sm" />
          </label>
        </div>

        <fieldset>
          <legend className="text-xs text-mute">Phạm vi — cấp hẹp nhất đủ dùng</legend>
          <div className="mt-2 space-y-2">
            {API_SCOPE_LIST.map((s) => (
              <label key={s} className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="scopes" value={s} defaultChecked={s === 'content:write'} className="mt-1" />
                <span>
                  <span className="font-mono text-xs">{s}</span>
                  <span className={`ml-2 ${s === 'catalog:write' ? 'text-amber' : 'text-mute'}`}>{SCOPE_LABEL[s]}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-mute">
            Token viết bài <b>không</b> đổi được giá. Chỉ tích <span className="font-mono">catalog:write</span> khi thật sự cần AI sửa giá.
          </p>
        </fieldset>

        <button className="btn btn-primary !min-h-9 text-sm">Tạo token</button>
      </form>

      <h2 className="mt-8 text-sm font-semibold">Token đã tạo</h2>
      {tokens.length === 0 ? (
        <div className="glass mt-3 p-6 text-sm text-mute">Chưa có token nào.</div>
      ) : (
        <div className="mt-3 space-y-3">
          {tokens.map((t) => {
            const st = state(t);
            return (
              <div key={t.id} className="glass flex flex-wrap items-start gap-4 p-4">
                <div className="min-w-56 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{t.name}</span>
                    <span className={`badge whitespace-nowrap ${st.cls}`}>{st.label}</span>
                    <code className="text-xs text-mute">{t.prefix}…</code>
                  </p>
                  <p className="mt-1.5 flex flex-wrap gap-1.5">
                    {t.scopes.map((s) => (
                      <span key={s} className={`rounded px-1.5 py-0.5 font-mono text-xs ${s === 'catalog:write' ? 'bg-amber/15 text-amber' : 'bg-white/[0.06] text-mute'}`}>{s}</span>
                    ))}
                  </p>
                  <p className="mt-1.5 text-xs text-mute">
                    Hết hạn {fmt(t.expiresAt)} · dùng {t.useCount} lượt · lần cuối {fmt(t.lastUsedAt)}{t.lastUsedIp ? ` từ ${t.lastUsedIp}` : ''}
                    {t.createdByEmail ? ` · tạo bởi ${t.createdByEmail}` : ''}
                  </p>
                  {t.revokedReason && <p className="mt-1 text-xs text-mute">Lý do thu hồi: {t.revokedReason}</p>}
                </div>
                {!t.revokedAt && (
                  <form action={revokeApiTokenAction} className="flex flex-wrap gap-2">
                    <input type="hidden" name="id" value={t.id} />
                    <input name="reason" required minLength={3} placeholder="Lý do thu hồi" className="input !min-h-9 w-44 text-xs" />
                    <button className="btn btn-ghost !min-h-9 text-xs">Thu hồi</button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
