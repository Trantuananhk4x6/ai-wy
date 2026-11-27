import { stripDiacritics } from '@/shared/lib/format';

/**
 * Chấm điểm và xếp hạng kết quả tìm kiếm – thuần, không IO.
 *
 * Hai điều quan trọng với tiếng Việt:
 * - Bỏ dấu cả hai phía, nên gõ "ke toan" vẫn ra "kế toán".
 * - Khớp theo ĐẦU TỪ chứ không phải chuỗi con. Khớp chuỗi con làm gõ "ke" ra cả
 *   "marketing" – nhiễu đến mức người dùng không tin kết quả nữa.
 */

export type SearchKind = 'skill' | 'course' | 'resource' | 'bundle' | 'post';

export interface SearchDoc {
  kind: SearchKind;
  id: string;
  title: string;
  summary: string;
  /** Nhóm, nghề, mục tiêu, công cụ… – khớp ở đây đáng điểm thấp hơn tiêu đề */
  keywords: string[];
  url: string;
  isFree?: boolean;
  priceVnd?: number | null;
}

export interface SearchHit extends SearchDoc {
  score: number;
}

/** Trần độ dài để một truy vấn dài bất thường không làm chậm cả vòng lặp */
export const MAX_QUERY_LEN = 80;
const MAX_TERMS = 8;

const norm = (s: string) => stripDiacritics(s).toLowerCase();

/** Tách truy vấn thành các từ đã chuẩn hoá, bỏ trùng */
export function queryTerms(q: string): string[] {
  const cleaned = norm(q).slice(0, MAX_QUERY_LEN).replace(/[^\p{L}\p{N}\s]+/gu, ' ');
  return [...new Set(cleaned.split(/\s+/).filter(Boolean))].slice(0, MAX_TERMS);
}

/**
 * Một từ có trong chuỗi hay không – tính theo ĐẦU TỪ.
 * "ke" khớp "ke toan" và "ketoan" ở đầu, nhưng KHÔNG khớp "marketing".
 */
export function hasTerm(haystackNorm: string, term: string): boolean {
  if (!term) return false;
  let from = 0;
  for (;;) {
    const i = haystackNorm.indexOf(term, from);
    if (i < 0) return false;
    // đầu chuỗi hoặc ngay sau ký tự không phải chữ/số = đầu một từ
    if (i === 0 || !/[\p{L}\p{N}]/u.test(haystackNorm[i - 1])) return true;
    from = i + 1;
  }
}

const W_TITLE_EXACT = 100;   // tiêu đề đúng y nguyên truy vấn
const W_TITLE_START = 40;    // tiêu đề bắt đầu bằng truy vấn
const W_TITLE_TERM = 12;     // mỗi từ khớp trong tiêu đề
const W_KEYWORD_TERM = 5;    // khớp trong nhóm/nghề/mục tiêu
const W_SUMMARY_TERM = 3;    // khớp trong mô tả
const W_FREE = 2;            // nhẹ nhàng ưu tiên món miễn phí khi điểm bằng nhau

/**
 * Điểm của một tài liệu với bộ từ khoá.
 *
 * Trả 0 khi KHÔNG khớp đủ mọi từ: người gõ hai từ là đang thu hẹp, trả về thứ chỉ
 * khớp một từ sẽ làm họ phải tự lọc lại bằng mắt.
 */
export function scoreDoc(doc: SearchDoc, terms: readonly string[]): number {
  if (terms.length === 0) return 1; // không có truy vấn = mọi thứ ngang nhau

  const title = norm(doc.title);
  const summary = norm(doc.summary);
  const keywords = norm(doc.keywords.join(' '));
  const joined = terms.join(' ');

  let score = 0;
  for (const t of terms) {
    const inTitle = hasTerm(title, t);
    const inKeywords = hasTerm(keywords, t);
    const inSummary = hasTerm(summary, t);
    if (!inTitle && !inKeywords && !inSummary) return 0; // thiếu một từ là loại

    if (inTitle) score += W_TITLE_TERM;
    if (inKeywords) score += W_KEYWORD_TERM;
    if (inSummary) score += W_SUMMARY_TERM;
  }

  if (title === joined) score += W_TITLE_EXACT;
  else if (title.startsWith(joined)) score += W_TITLE_START;
  if (doc.isFree) score += W_FREE;

  return score;
}

/** Xếp hạng: điểm cao trước, bằng điểm thì theo tên để kết quả ổn định giữa hai lần gọi */
export function rankSearch(docs: readonly SearchDoc[], q: string, limit = 20): SearchHit[] {
  const terms = queryTerms(q);
  const hits: SearchHit[] = [];
  for (const d of docs) {
    const score = scoreDoc(d, terms);
    if (score > 0) hits.push({ ...d, score });
  }
  hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'vi'));
  return hits.slice(0, Math.max(0, limit));
}

/** Gom theo loại để trang kết quả hiện thành từng mục */
export function groupByKind(hits: readonly SearchHit[]): Record<SearchKind, SearchHit[]> {
  const out: Record<SearchKind, SearchHit[]> = { skill: [], course: [], resource: [], bundle: [], post: [] };
  for (const h of hits) out[h.kind].push(h);
  return out;
}
