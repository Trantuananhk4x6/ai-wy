import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isDomainError } from '@/shared/lib/errors';
import { TOKEN_PREFIX } from '../domain/api-token';
import { makeApiTokenService } from './api-token.service';
import type { Actor, ApiTokenAuthState, ApiTokenRecord, ApiTokenRepository } from './ports';

const ADMIN: Actor = { id: 'u-admin', email: 'admin@wyskil.com', role: 'ADMIN' };
const SUPPORT: Actor = { id: 'u-cskh', email: 'cskh@wyskil.com', role: 'SUPPORT' };
const EDITOR: Actor = { id: 'u-bt', email: 'bt@wyskil.com', role: 'EDITOR' };

const NOW = new Date('2026-11-27T10:00:00Z');

function fakes() {
  type Row = ApiTokenAuthState & { name: string; prefix: string; tokenHash: string; uses: { ok: boolean; ip: string | null }[] };
  const OWNER = { id: ADMIN.id, email: ADMIN.email, role: 'ADMIN' as const };
  const rows: Row[] = [];
  const audits: { action: string; data: unknown }[] = [];
  let n = 0;

  const repo: ApiTokenRepository = {
    async list() {
      return rows.map<ApiTokenRecord>((r) => ({
        id: r.id, name: r.name, prefix: r.prefix, scopes: r.scopes, createdByEmail: ADMIN.email,
        lastUsedAt: null, lastUsedIp: null, useCount: r.uses.length,
        expiresAt: r.expiresAt, revokedAt: r.revokedAt, revokedReason: null, createdAt: NOW,
      }));
    },
    async create(i) {
      const id = `t${++n}`;
      rows.push({ id, name: i.name, prefix: i.prefix, tokenHash: i.tokenHash, scopes: i.scopes, expiresAt: i.expiresAt, revokedAt: null, owner: OWNER, uses: [] });
      return id;
    },
    async findByHash(h) {
      const r = rows.find((x) => x.tokenHash === h);
      return r ? { id: r.id, scopes: r.scopes, expiresAt: r.expiresAt, revokedAt: r.revokedAt, owner: r.owner } : null;
    },
    async markUsed(id, _at, ip, ok) { rows.find((r) => r.id === id)?.uses.push({ ok, ip }); },
    async revoke(id, _reason, at) {
      const r = rows.find((x) => x.id === id && !x.revokedAt);
      if (!r) return false;
      r.revokedAt = at;
      return true;
    },
  };

  let seq = 0;
  const service = makeApiTokenService({
    repo,
    crypto: {
      generate: () => `${TOKEN_PREFIX}${String(++seq).padStart(43, 'x')}`,
      // Băm THẬT: fake trả về chuỗi chứa token gốc thì phép kiểm "không lộ bí mật" thành vô nghĩa
      hash: (raw) => createHash('sha256').update(raw).digest('hex'),
    },
    audit: async (_a, action, _e, _id, data) => { audits.push({ action, data }); },
    now: () => NOW,
  });

  return { service, rows, audits };
}

const code = async (fn: () => Promise<unknown>) => {
  try { await fn(); return 'NO_ERROR'; } catch (e) { return isDomainError(e) ? e.code : `THROWN:${String(e)}`; }
};

test('tạo token: trả token thô một lần, database chỉ giữ băm', async () => {
  const f = fakes();
  const t = await f.service.issue(ADMIN, { name: 'Claude viết blog', scopes: ['content:write'], days: 90 });

  assert.ok(t.token.startsWith(TOKEN_PREFIX));
  assert.deepEqual(t.scopes, ['content:read', 'content:write']);
  assert.equal(f.rows[0].tokenHash, createHash('sha256').update(t.token).digest('hex'));
  assert.ok(!JSON.stringify(f.rows[0]).includes(t.token.slice(TOKEN_PREFIX.length)), 'phần bí mật không được nằm trong database');
});

test('danh sách cho quản trị không bao giờ chứa token hay băm', async () => {
  const f = fakes();
  const t = await f.service.issue(ADMIN, { name: 'Claude viết blog', scopes: ['content:write'] });
  const json = JSON.stringify(await f.service.list(ADMIN));
  assert.ok(!json.includes(t.token), 'không lộ token');
  assert.ok(!json.includes(f.rows[0].tokenHash), 'không lộ cả băm');
  assert.ok(json.includes(t.prefix), 'vẫn nhận ra được token nào');
});

test('nhật ký ghi phạm vi và hạn dùng, KHÔNG ghi token', async () => {
  const f = fakes();
  const t = await f.service.issue(ADMIN, { name: 'Claude viết blog', scopes: ['content:write'] });
  assert.deepEqual(f.audits.map((a) => a.action), ['API_TOKEN_ISSUE']);
  assert.ok(!JSON.stringify(f.audits).includes(t.token));
});

test('chỉ ADMIN được tạo và thu hồi token', async () => {
  const f = fakes();
  for (const actor of [SUPPORT, EDITOR]) {
    assert.equal(await code(() => f.service.issue(actor, { name: 'abc', scopes: ['content:write'] })), 'FORBIDDEN');
    assert.equal(await code(() => f.service.list(actor)), 'FORBIDDEN');
  }
});

test('chặn dữ liệu sai: tên, phạm vi rỗng, hạn dùng', async () => {
  const f = fakes();
  const base = { name: 'Claude viết blog', scopes: ['content:write'] };
  assert.equal(await code(() => f.service.issue(ADMIN, { ...base, name: 'ab' })), 'TOKEN_NAME_TOO_SHORT');
  assert.equal(await code(() => f.service.issue(ADMIN, { ...base, scopes: [] })), 'SCOPES_REQUIRED');
  assert.equal(await code(() => f.service.issue(ADMIN, { ...base, scopes: ['admin:all'] })), 'SCOPES_REQUIRED', 'phạm vi bịa không tính');
  assert.equal(await code(() => f.service.issue(ADMIN, { ...base, days: 0 })), 'EXPIRY_INVALID');
  assert.equal(await code(() => f.service.issue(ADMIN, { ...base, days: 9999 })), 'EXPIRY_INVALID');
});

test('xác thực: đúng phạm vi thì qua, sai phạm vi thì không', async () => {
  const f = fakes();
  const t = await f.service.issue(ADMIN, { name: 'Claude viết blog', scopes: ['content:write'] });

  assert.ok(await f.service.authenticate(t.token, 'content:write', '1.2.3.4'));
  assert.equal(await f.service.authenticate(t.token, 'catalog:write'), null, 'token viết bài không được đổi giá');
});

test('token sai hình dạng bị chặn trước khi đụng database', async () => {
  const f = fakes();
  await f.service.issue(ADMIN, { name: 'Claude viết blog', scopes: ['content:write'] });
  assert.equal(await f.service.authenticate('khong-phai-token', 'content:write'), null);
  assert.equal(await f.service.authenticate('', 'content:write'), null);
  assert.equal(f.rows[0].uses.length, 0, 'không ghi lượt dùng cho token rác');
});

test('thu hồi xong thì token chết ngay', async () => {
  const f = fakes();
  const t = await f.service.issue(ADMIN, { name: 'Claude viết blog', scopes: ['content:write'] });
  assert.ok(await f.service.authenticate(t.token, 'content:write'));

  await f.service.revoke(ADMIN, t.id, 'Lộ do dán nhầm vào chat');
  assert.equal(await f.service.authenticate(t.token, 'content:write'), null);
  assert.equal(await code(() => f.service.revoke(ADMIN, t.id, 'thu hồi lần hai')), 'NOT_FOUND');
  assert.equal(await code(() => f.service.revoke(ADMIN, t.id, 'x')), 'NOTE_REQUIRED');
});

// Lượt gọi bị từ chối vẫn phải ghi lại, nếu không thì không phát hiện được ai đang dò token
test('lượt gọi bị từ chối vẫn được ghi để dò lạm dụng', async () => {
  const f = fakes();
  const t = await f.service.issue(ADMIN, { name: 'Claude viết blog', scopes: ['content:write'] });
  await f.service.authenticate(t.token, 'catalog:write', '9.9.9.9');
  assert.deepEqual(f.rows[0].uses, [{ ok: false, ip: '9.9.9.9' }]);
});

// Token không được sống lâu hơn quyền của người tạo ra nó
test('chủ token bị hạ quyền hoặc xoá thì token chết theo', async () => {
  const f = fakes();
  const t = await f.service.issue(ADMIN, { name: 'Claude viết blog', scopes: ['content:write'] });
  assert.ok(await f.service.authenticate(t.token, 'content:write'));

  f.rows[0].owner = { id: 'u-admin', email: 'admin@wyskil.com', role: 'SUPPORT' };
  assert.equal(await f.service.authenticate(t.token, 'content:write'), null, 'hạ quyền → token mất hiệu lực');

  f.rows[0].owner = null;
  assert.equal(await f.service.authenticate(t.token, 'content:write'), null, 'xoá tài khoản → token mất hiệu lực');
});

test('xác thực thành công trả về người chịu trách nhiệm', async () => {
  const f = fakes();
  const t = await f.service.issue(ADMIN, { name: 'Claude viết blog', scopes: ['content:write'] });
  const r = await f.service.authenticate(t.token, 'content:write');
  assert.equal(r?.actor.email, ADMIN.email, 'nhật ký sẽ ghi tên người tạo token');
  assert.equal(r?.tokenId, t.id);
});
