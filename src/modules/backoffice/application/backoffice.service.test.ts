import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackofficeService } from './backoffice.service';
import type { BackofficeRepository, SkillInput } from './ports';

function setup() {
  const saved: SkillInput[] = [];
  const audits: string[] = [];
  const repo = {
    async skillForEdit() { return { id: 's1', priceVnd: 29000, texts: {} } as never; },
    async saveSkill(i: SkillInput) { saved.push(i); return i.id ?? 'new'; },
    async audit(_a: string, action: string) { audits.push(action); },
  } as unknown as BackofficeRepository;
  const svc = makeBackofficeService({ repo, uow: (fn) => fn({} as never), payments: { listUnmatched: async () => [] } });
  return { svc, saved, audits };
}
const input = (o: Partial<SkillInput> = {}): SkillInput => ({
  id: 's1', categoryId: null, level: 'BEGINNER', estMinutes: 10, accessMode: 'PAID', isProLibrary: true, aiTools: [], status: 'PUBLISHED',
  videoId: null, teaserId: null, priceVnd: 999000, texts: { vi: { title: 'A', slug: '', summary: '', problem: '', audience: '', prerequisites: '', promptBody: 'x', exampleOutput: '', whenNotToUseAI: 'y', metaTitle: null, metaDesc: null } }, ...o,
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
