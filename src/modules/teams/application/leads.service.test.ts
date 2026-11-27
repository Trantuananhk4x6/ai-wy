import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLeadsService } from './leads.service';
import type { AuditWriter, LeadRecord, LeadRepository, StaffActor } from './ports';
import type { LeadStatus } from '../domain/leads';

const ADMIN: StaffActor = { id: 'u-admin', email: 'admin@wyskil.com', role: 'ADMIN' };
const SUPPORT: StaffActor = { id: 'u-sup', email: 'sup@wyskil.com', role: 'SUPPORT' };
const EDITOR: StaffActor = { id: 'u-ed', email: 'ed@wyskil.com', role: 'EDITOR' };
const MEMBER: StaffActor = { id: 'u-m', email: 'm@x.vn', role: 'MEMBER' };

const FORM = {
  companyName: ' Công ty ABC ', contactName: 'Trần An', email: ' An@ABC.VN ',
  phone: '0909123456', seats: '25', note: 'Cần đào tạo 25 người', locale: 'vi',
};

function setup(seed: LeadRecord[] = []) {
  const rows = [...seed];
  const audits: { action: string; data: unknown }[] = [];
  let n = 0;
  const leads: LeadRepository = {
    async create(input) { const id = `lead-${++n}`; rows.push({ ...input, id, status: 'NEW', createdAt: new Date() }); return id; },
    // đọc trả BẢN SAO như DB thật
    async findById(id) { const r = rows.find((x) => x.id === id); return r ? { ...r } : null; },
    async list(status) { return (status ? rows.filter((r) => r.status === status) : rows).map((r) => ({ ...r })); },
    async setStatusIf(id, from, to) {
      const r = rows.find((x) => x.id === id && x.status === from);
      if (!r) return false;
      r.status = to;
      return true;
    },
  };
  const audit: AuditWriter = { async write(_a, action, _e, _id, data) { audits.push({ action, data }); } };
  return { svc: makeLeadsService({ leads, audit }), rows, audits };
}

const lead = (p: Partial<LeadRecord> = {}): LeadRecord => ({
  id: 'lead-1', companyName: 'Công ty ABC', contactName: 'Trần An', email: 'an@abc.vn',
  phone: null, seats: 25, note: null, locale: 'vi', status: 'NEW', createdAt: new Date('2026-02-01T00:00:00Z'), ...p,
});

test('FR-B2B-05: khách gửi form → lưu organization_leads với dữ liệu đã chuẩn hóa, trạng thái NEW', async () => {
  const { svc, rows } = setup();
  const id = await svc.submit(FORM);
  assert.equal(id, 'lead-1');
  assert.deepEqual(
    { ...rows[0], createdAt: null },
    { id: 'lead-1', companyName: 'Công ty ABC', contactName: 'Trần An', email: 'an@abc.vn', phone: '0909123456', seats: 25, note: 'Cần đào tạo 25 người', locale: 'vi', status: 'NEW', createdAt: null },
  );
});

test('dữ liệu không hợp lệ bị từ chối bằng DomainError, không ghi DB', async () => {
  const { svc, rows } = setup();
  await assert.rejects(svc.submit({ ...FORM, email: 'sai' }), { code: 'INVALID_INPUT' });
  await assert.rejects(svc.submit({ ...FORM, companyName: '' }), { code: 'INVALID_INPUT' });
  await assert.rejects(svc.submit(null), { code: 'INVALID_INPUT' });
  assert.equal(rows.length, 0);
});

test('xem danh sách khách doanh nghiệp cần quyền orders.view', async () => {
  const { svc } = setup([lead(), lead({ id: 'lead-2', status: 'QUOTED' })]);
  await assert.rejects(svc.list(EDITOR), { code: 'FORBIDDEN' });
  await assert.rejects(svc.list(MEMBER), { code: 'FORBIDDEN' });
  assert.equal((await svc.list(SUPPORT)).length, 2);
  assert.equal((await svc.list(ADMIN, 'QUOTED')).length, 1);
  const { lead: l, nextStatuses } = await svc.detail(ADMIN, 'lead-1');
  assert.equal(l.id, 'lead-1');
  assert.deepEqual(nextStatuses, ['CONTACTED', 'LOST']);
  await assert.rejects(svc.detail(ADMIN, 'khong-co'), { code: 'NOT_FOUND' });
});

test('đổi trạng thái đúng vòng đời, ghi audit; nhảy bậc bị từ chối', async () => {
  const { svc, rows, audits } = setup([lead()]);
  await assert.rejects(svc.setStatus(EDITOR, 'lead-1', 'CONTACTED'), { code: 'FORBIDDEN' });
  await assert.rejects(svc.setStatus(ADMIN, 'lead-1', 'WON'), { code: 'INVALID_LEAD_TRANSITION' });
  await assert.rejects(svc.setStatus(ADMIN, 'khong-co', 'CONTACTED'), { code: 'NOT_FOUND' });

  for (const to of ['CONTACTED', 'QUOTED', 'WON'] as LeadStatus[]) {
    assert.equal(await svc.setStatus(SUPPORT, 'lead-1', to), true);
  }
  assert.equal(rows[0].status, 'WON');
  assert.deepEqual(audits.map((a) => a.action), ['ORG_LEAD_STATUS', 'ORG_LEAD_STATUS', 'ORG_LEAD_STATUS']);
  assert.deepEqual(audits[0].data, { from: 'NEW', to: 'CONTACTED' });

  // đặt lại đúng trạng thái hiện tại thì không làm gì, không ghi audit thêm
  assert.equal(await svc.setStatus(ADMIN, 'lead-1', 'WON'), false);
  assert.equal(audits.length, 3);
});

test('hai admin đổi cùng lúc: cập nhật có điều kiện nên chỉ một người thắng', async () => {
  const { svc, rows, audits } = setup([lead()]);
  const [a, b] = await Promise.allSettled([
    svc.setStatus(ADMIN, 'lead-1', 'CONTACTED'),
    svc.setStatus(SUPPORT, 'lead-1', 'LOST'),
  ]);
  const settled = [a, b];
  assert.equal(settled.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(settled.filter((r) => r.status === 'rejected').length, 1);
  const rejected = settled.find((r) => r.status === 'rejected')!;
  assert.equal((rejected.reason as { code: string }).code, 'LEAD_CHANGED_ELSEWHERE');
  assert.equal(audits.length, 1);
  assert.ok(['CONTACTED', 'LOST'].includes(rows[0].status));
});
