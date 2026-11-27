import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackofficeService } from './backoffice.service';
import type { AdminTxRepos, BackofficeRepository, GrantEntitlementInput, SkillInput } from './ports';

function setup() {
  const saved: SkillInput[] = [];
  const audits: string[] = [];
  const roleUpdates: { userId: string; role: string }[] = [];
  const granted: GrantEntitlementInput[] = [];
  const revoked: { id: string; note: string }[] = [];
  const refunded: { orderId: string; note: string }[] = [];

  const repo = {
    async skillForEdit() { return { id: 's1', priceVnd: 29000, texts: {} } as never; },
    async saveSkill(i: SkillInput) { saved.push(i); return i.id ?? 'new'; },
    async updateUserRole(userId: string, role: string) { roleUpdates.push({ userId, role }); },
    async grantEntitlement(i: GrantEntitlementInput) { granted.push(i); return 'ent1'; },
    async revokeEntitlement(id: string, note: string) { revoked.push({ id, note }); },
    async users() { return []; },
    async auditLogs() { return []; },
    async audit(_a: string, action: string) { audits.push(action); },
  } as unknown as BackofficeRepository;

  const tx = {
    async refundOrder(orderId: string, note: string) {
      refunded.push({ orderId, note });
      return orderId === 'ord-paid';
    },
  } as unknown as AdminTxRepos;

  const svc = makeBackofficeService({ repo, uow: (fn) => fn(tx), payments: { listUnmatched: async () => [] } });
  return { svc, saved, audits, roleUpdates, granted, revoked, refunded };
}
const input = (o: Partial<SkillInput> = {}): SkillInput => ({
  id: 's1', categoryId: null, level: 'BEGINNER', estMinutes: 10, accessMode: 'PAID', isProLibrary: true, aiTools: [], goals: [], status: 'PUBLISHED',
  videoId: null, teaserId: null, driveUrl: null, driveFileId: null, driveFileName: null, priceVnd: 999000, texts: { vi: { title: 'A', slug: '', summary: '', problem: '', audience: '', prerequisites: '', promptBody: 'x', exampleOutput: '', whenNotToUseAI: 'y', metaTitle: null, metaDesc: null } }, ...o,
});

test('EDITOR lưu → luôn REVIEW, không đổi được giá; có ghi nhật ký', async () => {
  const { svc, saved, audits } = setup();
  await svc.saveSkill({ id: 'u1', email: 'e@x', role: 'EDITOR' }, input());
  assert.equal(saved[0].status, 'REVIEW');
  assert.equal(saved[0].priceVnd, 29000);
  assert.deepEqual(audits, ['SKILL_UPDATE']);
});
test('ADMIN xuất bản và đổi giá được', async () => {
  const { svc, saved } = setup();
  await svc.saveSkill({ id: 'u2', email: 'a@x', role: 'ADMIN' }, input());
  assert.equal(saved[0].status, 'PUBLISHED');
  assert.equal(saved[0].priceVnd, 999000);
});
test('SUPPORT không được sửa nội dung; thiếu tên tiếng Việt bị từ chối', async () => {
  const { svc } = setup();
  await assert.rejects(svc.saveSkill({ id: 'u3', email: 's@x', role: 'SUPPORT' }, input()), { code: 'FORBIDDEN' });
  await assert.rejects(svc.saveSkill({ id: 'u2', email: 'a@x', role: 'ADMIN' }, input({ texts: {} })), { code: 'VI_TITLE_REQUIRED' });
});

test('ADMIN hoàn tiền đơn PAID thành công và ghi nhật ký; SUPPORT bị chặn; thiếu ghi chú bị từ chối', async () => {
  const { svc, audits, refunded } = setup();
  await assert.rejects(svc.refundOrder({ id: 'u3', email: 's@x', role: 'SUPPORT' }, 'ord-paid', 'khách yêu cầu'), { code: 'FORBIDDEN' });
  await assert.rejects(svc.refundOrder({ id: 'u2', email: 'a@x', role: 'ADMIN' }, 'ord-paid', 'ok'), { code: 'NOTE_REQUIRED' });
  const ok = await svc.refundOrder({ id: 'u2', email: 'a@x', role: 'ADMIN' }, 'ord-paid', '  khách hủy trong 7 ngày  ');
  assert.equal(ok, true);
  assert.deepEqual(refunded, [{ orderId: 'ord-paid', note: 'khách hủy trong 7 ngày' }]);
  assert.deepEqual(audits, ['ORDER_REFUND']);
});

test('ADMIN đổi vai trò người dùng; không được tự hạ quyền chính mình; SUPPORT bị chặn', async () => {
  const { svc, roleUpdates, audits } = setup();
  await assert.rejects(svc.updateUserRole({ id: 'u3', email: 's@x', role: 'SUPPORT' }, 'u9', 'EDITOR'), { code: 'FORBIDDEN' });
  await assert.rejects(svc.updateUserRole({ id: 'u2', email: 'a@x', role: 'ADMIN' }, 'u2', 'SUPPORT'), { code: 'CANNOT_DEMOTE_SELF' });
  await svc.updateUserRole({ id: 'u2', email: 'a@x', role: 'ADMIN' }, 'u9', 'EDITOR');
  assert.deepEqual(roleUpdates, [{ userId: 'u9', role: 'EDITOR' }]);
  assert.deepEqual(audits, ['USER_ROLE_UPDATE']);
});

test('cấp và thu hồi quyền thủ công yêu cầu orders.confirm và ghi nhật ký', async () => {
  const { svc, granted, revoked, audits } = setup();
  const grantInput: GrantEntitlementInput = { userId: 'u9', resourceType: 'MEMBERSHIP', resourceId: 'PRO', expiresAt: null, note: 'Quà đối tác' };
  await assert.rejects(svc.grantEntitlement({ id: 'u1', email: 'e@x', role: 'EDITOR' }, grantInput), { code: 'FORBIDDEN' });
  await assert.rejects(svc.grantEntitlement({ id: 'u2', email: 'a@x', role: 'ADMIN' }, { ...grantInput, note: 'a' }), { code: 'NOTE_REQUIRED' });
  const id = await svc.grantEntitlement({ id: 'u3', email: 's@x', role: 'SUPPORT' }, grantInput);
  assert.equal(id, 'ent1');
  assert.equal(granted.length, 1);

  await assert.rejects(svc.revokeEntitlement({ id: 'u1', email: 'e@x', role: 'EDITOR' }, 'ent1', 'hết hạn'), { code: 'FORBIDDEN' });
  await svc.revokeEntitlement({ id: 'u2', email: 'a@x', role: 'ADMIN' }, 'ent1', '');
  assert.deepEqual(revoked, [{ id: 'ent1', note: 'Thu hồi bởi a@x' }]);
  assert.deepEqual(audits, ['ENTITLEMENT_GRANT', 'ENTITLEMENT_REVOKE']);
});
