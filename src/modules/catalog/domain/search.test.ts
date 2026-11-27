import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupByKind, hasTerm, queryTerms, rankSearch, scoreDoc, type SearchDoc } from './search';

const doc = (over: Partial<SearchDoc> & { title: string }): SearchDoc => ({
  kind: 'skill', id: over.title, summary: '', keywords: [], url: '/x', ...over,
});

test('tách truy vấn: bỏ dấu, bỏ ký tự lạ, bỏ trùng', () => {
  assert.deepEqual(queryTerms('Kế toán'), ['ke', 'toan']);
  assert.deepEqual(queryTerms('  slide   slide  '), ['slide'], 'từ trùng chỉ tính một lần');
  assert.deepEqual(queryTerms('video!!! @#$ tiktok'), ['video', 'tiktok']);
  assert.deepEqual(queryTerms('   '), []);
});

// Đây là lý do không dùng khớp chuỗi con
test('khớp theo đầu từ, không khớp giữa từ', () => {
  assert.equal(hasTerm('ke toan tong hop', 'ke'), true);
  assert.equal(hasTerm('marketing', 'ke'), false, '"ke" không được khớp "marKEting"');
  assert.equal(hasTerm('lam slide bao cao', 'slide'), true);
  assert.equal(hasTerm('slidedeck', 'slide'), true, 'đầu chuỗi vẫn là đầu từ');
  assert.equal(hasTerm('bat ky', ''), false);
});

test('gõ không dấu vẫn ra kết quả có dấu', () => {
  const d = doc({ title: 'Kế toán cho hộ kinh doanh' });
  assert.ok(scoreDoc(d, queryTerms('ke toan')) > 0);
  assert.ok(scoreDoc(d, queryTerms('KẾ TOÁN')) > 0);
});

test('thiếu một từ là loại — gõ hai từ nghĩa là đang thu hẹp', () => {
  const d = doc({ title: 'Viết bài blog SEO', summary: 'chuẩn E-E-A-T' });
  assert.ok(scoreDoc(d, queryTerms('blog seo')) > 0);
  assert.equal(scoreDoc(d, queryTerms('blog tiktok')), 0, 'không khớp "tiktok" thì loại hẳn');
});

test('khớp tiêu đề ăn điểm hơn khớp mô tả', () => {
  const inTitle = doc({ title: 'Kịch bản TikTok 30 giây' });
  const inSummary = doc({ title: 'Viết email bán hàng', summary: 'có thể dùng cho TikTok' });
  assert.ok(scoreDoc(inTitle, queryTerms('tiktok')) > scoreDoc(inSummary, queryTerms('tiktok')));
});

test('tiêu đề trùng khít truy vấn lên đầu', () => {
  const docs = [
    doc({ title: 'Cách dùng pitch deck cho nhà đầu tư' }),
    doc({ title: 'Pitch deck' }),
    doc({ title: 'Pitch deck gọi vốn chuẩn VC' }),
  ];
  assert.deepEqual(rankSearch(docs, 'pitch deck').map((h) => h.title), [
    'Pitch deck',                      // trùng khít
    'Pitch deck gọi vốn chuẩn VC',     // bắt đầu bằng truy vấn
    'Cách dùng pitch deck cho nhà đầu tư',
  ]);
});

test('khớp nhóm/nghề cũng tính điểm', () => {
  const d = doc({ title: 'Dọn dữ liệu Excel', keywords: ['ke toan', 'telesales'] });
  assert.ok(scoreDoc(d, queryTerms('ke toan')) > 0, 'tìm theo nghề ra được skill');
});

test('truy vấn rỗng trả về mọi thứ, không phải không gì', () => {
  const docs = [doc({ title: 'A' }), doc({ title: 'B' })];
  assert.equal(rankSearch(docs, '').length, 2);
  assert.equal(rankSearch(docs, '   ').length, 2);
});

test('xếp hạng ổn định: hai lần gọi cùng dữ liệu ra cùng thứ tự', () => {
  const docs = [doc({ title: 'Slide B' }), doc({ title: 'Slide A' }), doc({ title: 'Slide C' })];
  const once = rankSearch(docs, 'slide').map((h) => h.title);
  const twice = rankSearch([...docs].reverse(), 'slide').map((h) => h.title);
  assert.deepEqual(once, twice);
  assert.deepEqual(once, ['Slide A', 'Slide B', 'Slide C'], 'bằng điểm thì theo tên');
});

test('giới hạn số kết quả', () => {
  const docs = Array.from({ length: 50 }, (_, i) => doc({ title: `Slide ${i}` }));
  assert.equal(rankSearch(docs, 'slide', 5).length, 5);
  assert.equal(rankSearch(docs, 'slide', 0).length, 0);
});

test('truy vấn dài bất thường bị cắt, không làm chậm vòng lặp', () => {
  const terms = queryTerms('a '.repeat(500));
  assert.ok(terms.length <= 8);
});

test('gom theo loại cho trang kết quả', () => {
  const docs = [
    doc({ kind: 'skill', title: 'Slide skill' }),
    doc({ kind: 'course', title: 'Slide course' }),
    doc({ kind: 'post', title: 'Slide post' }),
  ];
  const g = groupByKind(rankSearch(docs, 'slide'));
  assert.equal(g.skill.length, 1);
  assert.equal(g.course.length, 1);
  assert.equal(g.post.length, 1);
  assert.deepEqual(g.bundle, [], 'loại không có kết quả vẫn là mảng rỗng, không undefined');
});
