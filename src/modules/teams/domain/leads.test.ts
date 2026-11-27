import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTransitionLead, isClosedLead, LeadInput, nextLeadStatuses } from './leads';

const ok = { companyName: '  Công ty ABC ', contactName: 'Trần An', email: '  An@ABC.VN ', phone: '0909 123 456', seats: '25', note: ' 30 nhân viên ', locale: 'vi' };

test('FR-B2B-05: zod chuẩn hóa dữ liệu form doanh nghiệp', () => {
  const p = LeadInput.parse(ok);
  assert.equal(p.companyName, 'Công ty ABC');
  assert.equal(p.email, 'an@abc.vn');
  assert.equal(p.seats, 25);
  assert.equal(p.note, '30 nhân viên');
  assert.equal(p.locale, 'vi');
});

test('thiếu/sai dữ liệu bắt buộc thì từ chối', () => {
  assert.equal(LeadInput.safeParse({ ...ok, companyName: 'A' }).success, false);
  assert.equal(LeadInput.safeParse({ ...ok, email: 'khong-phai-email' }).success, false);
  assert.equal(LeadInput.safeParse({ ...ok, contactName: '' }).success, false);
});

test('trường không bắt buộc sai định dạng thì về null, không làm hỏng form', () => {
  const p = LeadInput.parse({ ...ok, phone: 'gọi cho tôi', seats: 'nhiều', note: undefined, locale: 'fr' });
  assert.equal(p.phone, null);
  assert.equal(p.seats, null);
  assert.equal(p.note, null);
  assert.equal(p.locale, 'vi');
});

test('locale en được giữ; số ghế vượt trần về null', () => {
  assert.equal(LeadInput.parse({ ...ok, locale: 'en' }).locale, 'en');
  assert.equal(LeadInput.parse({ ...ok, seats: 999999 }).seats, null);
  assert.equal(LeadInput.parse({ ...ok, seats: 0 }).seats, null);
});

test('vòng đời khách doanh nghiệp: NEW → CONTACTED → QUOTED → WON/LOST', () => {
  assert.equal(canTransitionLead('NEW', 'CONTACTED'), true);
  assert.equal(canTransitionLead('NEW', 'QUOTED'), false);
  assert.equal(canTransitionLead('NEW', 'WON'), false);
  assert.equal(canTransitionLead('CONTACTED', 'QUOTED'), true);
  assert.equal(canTransitionLead('QUOTED', 'WON'), true);
  assert.equal(canTransitionLead('QUOTED', 'CONTACTED'), false);
  assert.equal(canTransitionLead('WON', 'LOST'), false);
  assert.equal(canTransitionLead('LOST', 'CONTACTED'), true);
  assert.deepEqual(nextLeadStatuses('NEW'), ['CONTACTED', 'LOST']);
  assert.deepEqual(nextLeadStatuses('WON'), []);
  assert.equal(isClosedLead('WON'), true);
  assert.equal(isClosedLead('QUOTED'), false);
});
