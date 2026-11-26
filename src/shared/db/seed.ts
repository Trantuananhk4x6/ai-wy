/* Dữ liệu mẫu để chạy thử. Chạy: npm run setup (tạo bảng + nạp dữ liệu) */
import bcrypt from 'bcryptjs';
import { sql } from 'drizzle-orm';
import { connect } from './connect';
import * as s from './schema';

type L = { vi: string; en: string };

const CATEGORIES: { key: string; vi: [string, string]; en: [string, string] }[] = [
  { key: 'student', vi: ['Sinh viên', 'sinh-vien'], en: ['Students', 'students'] },
  { key: 'marketing', vi: ['Marketing & bán hàng', 'marketing-ban-hang'], en: ['Marketing & sales', 'marketing-sales'] },
  { key: 'office', vi: ['Văn phòng', 'van-phong'], en: ['Office work', 'office-work'] },
  { key: 'sme', vi: ['Chủ doanh nghiệp nhỏ', 'chu-doanh-nghiep'], en: ['Small business owners', 'small-business'] },
  { key: 'interior', vi: ['Nội thất & xây dựng', 'noi-that'], en: ['Interior & construction', 'interior'] },
  { key: 'vibe', vi: ['Vibe coding', 'vibe-coding'], en: ['Vibe coding', 'vibe-coding'] },
];

type SkillSeed = {
  cat: string; level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'; mins: number; mode: 'FREE' | 'PREVIEW' | 'PAID';
  price: number; tools: string[];
  title: L; slug: L; summary: L; problem: L; audience: L; prereq: L; prompt: L; example: L; notAI: L;
};

const SKILLS: SkillSeed[] = [
  {
    cat: 'student', level: 'BEGINNER', mins: 10, mode: 'FREE', price: 0, tools: ['ChatGPT', 'Claude', 'Gemini'],
    title: { vi: 'Viết CV xin thực tập', en: 'Internship CV writer' },
    slug: { vi: 'viet-cv-thuc-tap', en: 'internship-cv-writer' },
    summary: { vi: 'Biến kinh nghiệm học tập, hoạt động thành CV một trang rõ ràng, đúng vị trí ứng tuyển.', en: 'Turn coursework and activities into a clear one-page CV tailored to the role.' },
    problem: { vi: 'Sinh viên ít kinh nghiệm không biết viết gì vào CV.', en: 'Students with little experience do not know what to put in a CV.' },
    audience: { vi: 'Sinh viên năm 2–4 xin thực tập lần đầu.', en: 'Students applying for their first internship.' },
    prereq: { vi: 'Mô tả công việc (JD) và danh sách hoạt động, môn học nổi bật của bạn.', en: 'The job description and a list of your activities and key courses.' },
    prompt: {
      vi: 'Bạn là chuyên viên tuyển dụng có 10 năm kinh nghiệm.\nĐây là mô tả công việc: {{jd}}\nĐây là thông tin của tôi: {{thong_tin}}\nHãy:\n1. Chọn 3–5 kinh nghiệm phù hợp nhất với JD.\n2. Viết mỗi kinh nghiệm thành 1–2 gạch đầu dòng theo công thức: động từ mạnh + việc đã làm + kết quả (có số liệu nếu có).\n3. Viết phần tóm tắt 2 câu.\n4. Liệt kê những gì tôi KHÔNG nên ghi vì không liên quan.\nKhông bịa thông tin tôi không cung cấp. Nếu thiếu số liệu, hỏi lại tôi.',
      en: 'You are a recruiter with 10 years of experience.\nJob description: {{jd}}\nMy information: {{my_info}}\nPlease:\n1. Pick the 3–5 experiences most relevant to the JD.\n2. Write each as 1–2 bullet points: strong verb + what I did + result (with numbers if available).\n3. Write a 2-sentence summary.\n4. List what I should NOT include because it is irrelevant.\nDo not invent anything I did not provide. If numbers are missing, ask me.',
    },
    example: { vi: '• Tổ chức hội thảo hướng nghiệp cho 120 sinh viên, tăng 35% lượt đăng ký so với năm trước.', en: '• Organised a career workshop for 120 students, increasing sign-ups by 35% year over year.' },
    notAI: { vi: 'Không dùng AI để bịa kinh nghiệm hay số liệu: nhà tuyển dụng hỏi sâu khi phỏng vấn sẽ lộ ngay. Thư xin việc cho công ty bạn thật sự yêu thích nên tự viết đoạn “vì sao tôi muốn vào đây”.', en: 'Never use AI to invent experience or numbers — interviewers will dig in. For a company you truly want, write the “why I want to join” part yourself.' },
  },
  {
    cat: 'student', level: 'BEGINNER', mins: 15, mode: 'PAID', price: 19000, tools: ['ChatGPT', 'Claude'],
    title: { vi: 'Tóm tắt giáo trình thành sơ đồ ý', en: 'Textbook to mind map' },
    slug: { vi: 'tom-tat-giao-trinh-so-do-y', en: 'textbook-to-mind-map' },
    summary: { vi: 'Tóm tắt một chương giáo trình thành sơ đồ ý và 10 câu hỏi tự kiểm tra.', en: 'Summarise a chapter into a mind map plus 10 self-test questions.' },
    problem: { vi: 'Ôn thi không biết bắt đầu từ đâu với giáo trình dày.', en: 'Not knowing where to start with a thick textbook before exams.' },
    audience: { vi: 'Sinh viên mùa ôn thi.', en: 'Students preparing for exams.' },
    prereq: { vi: 'Nội dung chương (dán chữ hoặc tải file PDF).', en: 'The chapter text (paste or upload PDF).' },
    prompt: { vi: 'Đọc nội dung chương sau: {{noi_dung}}\n1. Tạo sơ đồ ý dạng gạch đầu dòng 3 cấp.\n2. Đánh dấu ★ cho 5 khái niệm hay ra thi nhất và giải thích vì sao.\n3. Viết 10 câu hỏi tự kiểm tra từ dễ đến khó, đáp án để cuối.\nChỉ dùng thông tin có trong nội dung, chỗ nào không chắc ghi rõ “cần kiểm tra lại giáo trình”.', en: 'Read this chapter: {{content}}\n1. Build a 3-level bullet mind map.\n2. Mark ★ the 5 concepts most likely to be examined and explain why.\n3. Write 10 self-test questions from easy to hard, answers at the end.\nUse only the given content; flag anything uncertain as “check the textbook”.' },
    example: { vi: '★ Chi phí cơ hội – hay ra dạng câu hỏi tình huống chọn phương án…', en: '★ Opportunity cost – often tested as a scenario question…' },
    notAI: { vi: 'Không dùng thay cho việc đọc giáo trình với môn tính toán: AI tóm tắt công thức có thể sai ký hiệu. Luôn đối chiếu công thức với sách.', en: 'Do not replace reading for maths-heavy subjects: AI can garble formulas. Always check formulas against the book.' },
  },
  {
    cat: 'marketing', level: 'BEGINNER', mins: 10, mode: 'PREVIEW', price: 29000, tools: ['ChatGPT', 'Claude', 'Gemini'],
    title: { vi: 'Kịch bản TikTok 30 giây bán hàng', en: '30-second TikTok sales script' },
    slug: { vi: 'kich-ban-tiktok-30-giay', en: 'tiktok-30-second-script' },
    summary: { vi: '3 kịch bản video ngắn có câu mở đầu giữ chân trong 3 giây đầu, phân cảnh và chữ trên màn hình.', en: '3 short-video scripts with a 3-second hook, shot list and on-screen text.' },
    problem: { vi: 'Video bán hàng bị lướt qua ngay giây đầu.', en: 'Sales videos get skipped in the first second.' },
    audience: { vi: 'Chủ shop, nhân viên content.', en: 'Shop owners and content staff.' },
    prereq: { vi: 'Tên sản phẩm, 3 lợi ích chính, khách hàng mục tiêu.', en: 'Product name, 3 key benefits, target customer.' },
    prompt: { vi: 'Sản phẩm: {{san_pham}}\nLợi ích: {{loi_ich}}\nKhách hàng: {{khach_hang}}\nViết 3 kịch bản TikTok 30 giây, mỗi kịch bản gồm:\n- Câu mở đầu 3 giây (gây tò mò hoặc chạm nỗi đau, không giật tít sai sự thật)\n- 4–6 cảnh: mô tả hình ảnh | lời thoại | chữ trên màn hình\n- Kêu gọi hành động cuối video\nGiọng văn tự nhiên như người thật nói, không dùng từ “tuyệt vời”, “đỉnh cao”.\nCuối cùng chấm điểm 3 kịch bản theo khả năng giữ chân và giải thích.', en: 'Product: {{product}}\nBenefits: {{benefits}}\nCustomer: {{customer}}\nWrite 3 TikTok scripts of 30 seconds, each with:\n- A 3-second hook (curiosity or pain point, no false clickbait)\n- 4–6 shots: visual | voice-over | on-screen text\n- A call to action\nSound like a real person; avoid hype words.\nFinally, score the 3 scripts on retention and explain.' },
    example: { vi: 'Mở đầu: “Bạn đang lau bàn sai cách 3 năm nay mà không biết…”', en: 'Hook: “You have been wiping your table wrong for 3 years…”' },
    notAI: { vi: 'Không dùng AI để viết công dụng sản phẩm mà bạn chưa kiểm chứng (nhất là mỹ phẩm, thực phẩm chức năng) – có thể vi phạm quy định quảng cáo.', en: 'Do not let AI write product claims you have not verified (especially cosmetics or supplements) – it may breach advertising rules.' },
  },
  {
    cat: 'marketing', level: 'INTERMEDIATE', mins: 20, mode: 'PAID', price: 49000, tools: ['ChatGPT', 'Claude'],
    title: { vi: 'Mô tả sản phẩm Shopee chuẩn SEO', en: 'SEO product description for marketplaces' },
    slug: { vi: 'mo-ta-san-pham-shopee-seo', en: 'marketplace-seo-description' },
    summary: { vi: 'Tiêu đề, mô tả và từ khóa sản phẩm cho Shopee/TikTok Shop, đúng quy định sàn.', en: 'Title, description and keywords for Shopee/TikTok Shop that follow marketplace rules.' },
    problem: { vi: 'Sản phẩm không lên tìm kiếm trong sàn.', en: 'Products do not show up in marketplace search.' },
    audience: { vi: 'Chủ shop online.', en: 'Online sellers.' },
    prereq: { vi: 'Thông số sản phẩm, 3 đối thủ cùng loại.', en: 'Product specs and 3 competitor listings.' },
    prompt: { vi: 'Thông số: {{thong_so}}\nTiêu đề 3 đối thủ: {{doi_thu}}\n1. Liệt kê 15 từ khóa khách hay tìm, chia nhóm chính/phụ.\n2. Viết 3 tiêu đề ≤ 120 ký tự, từ khóa chính ở đầu.\n3. Viết mô tả: 5 gạch đầu dòng lợi ích, bảng thông số, hướng dẫn dùng, chính sách đổi trả (để trống cho tôi điền).\n4. Kiểm tra: không dùng từ cấm theo quy định sàn (tốt nhất, số 1, rẻ nhất…).', en: 'Specs: {{specs}}\nCompetitor titles: {{competitors}}\n1. List 15 search keywords grouped into primary/secondary.\n2. Write 3 titles ≤ 120 characters, primary keyword first.\n3. Write the description: 5 benefit bullets, spec table, how to use, return policy (leave blank).\n4. Check: avoid banned superlatives (best, #1, cheapest…).' },
    example: { vi: 'Bàn làm việc gỗ cao su 120x60 – Chân sắt sơn tĩnh điện – Lắp ráp 10 phút', en: 'Rubberwood desk 120x60 – Powder-coated steel legs – 10-minute assembly' },
    notAI: { vi: 'Không để AI tự đặt thông số kỹ thuật, chất liệu hay chứng nhận – sai thông số là lý do khách trả hàng nhiều nhất.', en: 'Never let AI fill in specs, materials or certifications – wrong specs are the top return reason.' },
  },
  {
    cat: 'office', level: 'BEGINNER', mins: 5, mode: 'FREE', price: 0, tools: ['ChatGPT', 'Claude', 'Gemini'],
    title: { vi: 'Tóm tắt cuộc họp thành việc cần làm', en: 'Meeting notes to action items' },
    slug: { vi: 'tom-tat-cuoc-hop', en: 'meeting-action-items' },
    summary: { vi: 'Từ ghi chú lộn xộn ra biên bản: quyết định, việc cần làm, người phụ trách, hạn.', en: 'Turn messy notes into minutes: decisions, actions, owners, deadlines.' },
    problem: { vi: 'Họp xong không ai nhớ ai làm gì.', en: 'After meetings nobody remembers who does what.' },
    audience: { vi: 'Nhân viên văn phòng, trưởng nhóm.', en: 'Office staff and team leads.' },
    prereq: { vi: 'Ghi chú hoặc bản ghi lời cuộc họp.', en: 'Notes or a transcript of the meeting.' },
    prompt: { vi: 'Ghi chú cuộc họp: {{ghi_chu}}\nTrả về:\n## Quyết định đã chốt\n## Việc cần làm (bảng: Việc | Người phụ trách | Hạn | Ghi chú)\n## Vấn đề còn mở\nChỗ nào ghi chú không nêu người phụ trách hoặc hạn, ghi “CHƯA RÕ” thay vì tự đoán.', en: 'Meeting notes: {{notes}}\nReturn:\n## Decisions\n## Action items (table: Task | Owner | Deadline | Notes)\n## Open questions\nIf the notes do not name an owner or deadline, write “UNCLEAR” instead of guessing.' },
    example: { vi: '| Gửi báo giá cho khách A | Lan | 28/11 | Kèm bản vẽ |', en: '| Send quote to client A | Lan | 28 Nov | Attach drawings |' },
    notAI: { vi: 'Không dán nội dung họp có thông tin mật (lương, kỷ luật, hợp đồng chưa ký) vào công cụ AI miễn phí khi công ty chưa cho phép.', en: 'Do not paste confidential meetings (salaries, discipline, unsigned contracts) into free AI tools without company approval.' },
  },
  {
    cat: 'office', level: 'INTERMEDIATE', mins: 15, mode: 'PAID', price: 29000, tools: ['ChatGPT', 'Claude'],
    title: { vi: 'Viết email khó: từ chối, đòi nợ, xin lỗi', en: 'Difficult emails: decline, chase, apologise' },
    slug: { vi: 'viet-email-kho', en: 'difficult-emails' },
    summary: { vi: '3 phiên bản email theo mức độ cứng rắn khác nhau, giữ được quan hệ.', en: '3 email versions at different firmness levels that keep the relationship.' },
    problem: { vi: 'Ngại viết email nhạy cảm, viết xong vẫn thấy cộc lốc.', en: 'Sensitive emails feel awkward or blunt.' },
    audience: { vi: 'Người đi làm.', en: 'Working professionals.' },
    prereq: { vi: 'Bối cảnh, người nhận, kết quả bạn muốn.', en: 'Context, recipient, desired outcome.' },
    prompt: { vi: 'Bối cảnh: {{boi_canh}}\nNgười nhận: {{nguoi_nhan}} (quan hệ: {{quan_he}})\nTôi muốn đạt được: {{muc_tieu}}\nViết 3 phiên bản: Mềm mỏng / Rõ ràng / Cứng rắn. Mỗi bản ≤ 150 chữ, có tiêu đề email. Sau đó chỉ ra câu nào dễ gây hiểu lầm nhất trong mỗi bản.', en: 'Context: {{context}}\nRecipient: {{recipient}} (relationship: {{relationship}})\nGoal: {{goal}}\nWrite 3 versions: Gentle / Clear / Firm, each ≤ 150 words with a subject line. Then point out the most misreadable sentence in each.' },
    example: { vi: 'Tiêu đề: Nhắc thanh toán hóa đơn số 0125 – hạn 30/11', en: 'Subject: Reminder – invoice #0125 due 30 Nov' },
    notAI: { vi: 'Email liên quan pháp lý (chấm dứt hợp đồng, khiếu nại chính thức) cần người có chuyên môn đọc lại trước khi gửi.', en: 'Legal emails (termination, formal complaints) need expert review before sending.' },
  },
  {
    cat: 'sme', level: 'BEGINNER', mins: 20, mode: 'FREE', price: 0, tools: ['ChatGPT', 'Claude'],
    title: { vi: 'Việc nào trong công ty nên đưa AI vào?', en: 'Which business tasks should use AI?' },
    slug: { vi: 'viec-nao-nen-dua-ai-vao', en: 'which-tasks-need-ai' },
    summary: { vi: 'Liệt kê công việc lặp lại, chấm điểm theo lợi ích và rủi ro, ra 3 việc nên làm trước.', en: 'List repetitive tasks, score benefit vs risk, get 3 to start with.' },
    problem: { vi: 'Chủ doanh nghiệp bị FOMO, mua công cụ AI nhưng không biết dùng vào đâu.', en: 'Owners buy AI tools out of FOMO but do not know where to use them.' },
    audience: { vi: 'Chủ doanh nghiệp nhỏ, quản lý.', en: 'Small business owners and managers.' },
    prereq: { vi: 'Danh sách việc hằng tuần của các phòng ban.', en: 'Weekly task list per team.' },
    prompt: { vi: 'Danh sách công việc: {{danh_sach}}\nVới mỗi việc, chấm 1–5 theo: tần suất lặp lại, thời gian tốn, mức độ quy tắc rõ ràng, hậu quả nếu sai, có dữ liệu nhạy cảm không.\nPhân loại: NÊN DÙNG AI / DÙNG CÓ NGƯỜI DUYỆT / KHÔNG NÊN.\nChọn 3 việc nên làm thử trước và kế hoạch thử 2 tuần cho từng việc.', en: 'Task list: {{tasks}}\nScore each 1–5 on: frequency, time spent, rule clarity, cost of error, sensitive data.\nClassify: USE AI / AI WITH HUMAN REVIEW / DO NOT.\nPick 3 tasks to pilot first with a 2-week plan each.' },
    example: { vi: 'Trả lời câu hỏi giá thường gặp → NÊN DÙNG AI (lặp lại 40 lần/ngày, quy tắc rõ).', en: 'Answering common price questions → USE AI (40 times/day, clear rules).' },
    notAI: { vi: 'Quyết định nhân sự, tài chính lớn, việc chỉ làm một lần mỗi năm: không đáng tự động hóa bằng AI.', en: 'HR decisions, big financial calls and once-a-year tasks are not worth automating with AI.' },
  },
  {
    cat: 'interior', level: 'INTERMEDIATE', mins: 20, mode: 'PAID', price: 49000, tools: ['ChatGPT', 'Claude'],
    title: { vi: 'Mô tả concept thiết kế nội thất cho khách', en: 'Interior design concept brief' },
    slug: { vi: 'mo-ta-concept-noi-that', en: 'interior-concept-brief' },
    summary: { vi: 'Từ ghi chú khảo sát thành bản mô tả concept: phong cách, vật liệu, màu, công năng từng phòng.', en: 'Turn site-survey notes into a concept brief: style, materials, colours, room functions.' },
    problem: { vi: 'Khách khó hình dung, sale nói mỗi người một kiểu.', en: 'Clients struggle to visualise; sales staff explain inconsistently.' },
    audience: { vi: 'Sale và thiết kế nội thất.', en: 'Interior sales and designers.' },
    prereq: { vi: 'Diện tích, số phòng, gu khách, ngân sách.', en: 'Area, rooms, client taste, budget.' },
    prompt: { vi: 'Thông tin căn hộ: {{can_ho}}\nGu và nhu cầu khách: {{nhu_cau}}\nNgân sách: {{ngan_sach}}\nViết bản mô tả concept gồm: tên concept, 3 từ khóa cảm xúc, bảng màu (mã màu gợi ý), vật liệu chính, công năng từng phòng, 3 điểm nhấn, và 3 rủi ro vượt ngân sách cần lưu ý. Giọng văn chuyên nghiệp, dễ hiểu với khách không chuyên.', en: 'Apartment: {{apartment}}\nClient taste & needs: {{needs}}\nBudget: {{budget}}\nWrite a concept brief: concept name, 3 mood words, colour palette (suggested codes), main materials, function per room, 3 highlights and 3 budget-overrun risks. Professional tone, easy for non-experts.' },
    example: { vi: 'Concept “Nắng sớm”: gỗ sồi sáng, vải linen be, điểm nhấn xanh rêu…', en: 'Concept “Early light”: light oak, beige linen, moss-green accents…' },
    notAI: { vi: 'Không dùng AI để báo giá chính thức hay tính kết cấu, điện nước – phải theo bản vẽ và khảo sát thực tế.', en: 'Do not use AI for formal quotes or structural/MEP calculations – rely on drawings and site surveys.' },
  },
  {
    cat: 'vibe', level: 'INTERMEDIATE', mins: 25, mode: 'PAID', price: 49000, tools: ['Claude Code', 'Cursor', 'ChatGPT'],
    title: { vi: 'Viết đặc tả trước khi cho AI code', en: 'Write a spec before AI codes' },
    slug: { vi: 'viet-dac-ta-truoc-khi-code', en: 'spec-before-code' },
    summary: { vi: 'Biến ý tưởng thành đặc tả ngắn (mục tiêu, màn hình, dữ liệu, tiêu chí xong) để AI code đúng ngay lần đầu.', en: 'Turn an idea into a short spec (goals, screens, data, done criteria) so AI codes it right first time.' },
    problem: { vi: 'Bảo AI “làm app quản lý” rồi sửa mãi không xong.', en: 'Asking AI to “build a management app” leads to endless fixes.' },
    audience: { vi: 'Người mới vibe coding, PM, BA.', en: 'New vibe coders, PMs, BAs.' },
    prereq: { vi: 'Ý tưởng và người dùng chính.', en: 'Your idea and main users.' },
    prompt: { vi: 'Ý tưởng: {{y_tuong}}\nNgười dùng: {{nguoi_dung}}\nĐóng vai BA, hỏi tôi tối đa 5 câu để làm rõ. Sau khi tôi trả lời, viết SPEC.md gồm: Mục tiêu, Ngoài phạm vi, Danh sách màn hình, Mô hình dữ liệu, Luồng chính, Tiêu chí hoàn thành (kiểm tra được), Rủi ro. Không viết code.', en: 'Idea: {{idea}}\nUsers: {{users}}\nAct as a BA and ask me up to 5 clarifying questions. After I answer, write SPEC.md with: Goals, Out of scope, Screens, Data model, Main flows, Testable done criteria, Risks. Do not write code.' },
    example: { vi: '## Tiêu chí hoàn thành\n- Khách thêm sản phẩm vào giỏ và thấy tổng tiền đúng…', en: '## Done criteria\n- A guest adds a product to cart and sees the correct total…' },
    notAI: { vi: 'Phần thanh toán, bảo mật, dữ liệu cá nhân: AI viết nhanh nhưng phải có người hiểu kỹ thuật review trước khi chạy thật.', en: 'Payments, security and personal data: AI writes fast, but a technical person must review before going live.' },
  },
];

const COURSES = [
  {
    cat: 'student', level: 'BEGINNER' as const, minutes: 90, price: 299000, skills: ['viet-cv-thuc-tap', 'tom-tat-giao-trinh-so-do-y'],
    vi: { title: 'Nhập môn AI cho sinh viên', slug: 'nhap-mon-ai-cho-sinh-vien', subtitle: 'Hiểu AI là gì, làm được gì, KHÔNG làm được gì – trong 90 phút', description: 'Khóa học ngắn giúp bạn dùng AI đúng việc trong học tập: viết, tóm tắt, ôn thi, xin việc – và biết khi nào không nên dùng.', outcomes: ['Hiểu cách mô hình ngôn ngữ tạo ra câu trả lời', 'Viết prompt có cấu trúc 5 phần', 'Nhận ra 6 tình huống không nên dùng AI', 'Tự làm CV và bộ câu hỏi ôn thi bằng AI'] },
    en: { title: 'AI basics for students', slug: 'ai-basics-for-students', subtitle: 'What AI can and cannot do – in 90 minutes', description: 'A short course to use AI the right way for study: writing, summarising, exam prep, job hunting – and when not to use it.', outcomes: ['Understand how language models produce answers', 'Write a 5-part structured prompt', 'Spot 6 situations where AI should not be used', 'Build your CV and exam questions with AI'] },
    lessons: [
      { free: true, vi: ['AI là gì và không phải là gì', 'ai-la-gi', 'AI tạo sinh dự đoán từ tiếp theo dựa trên dữ liệu đã học. Nó không “hiểu” như con người và có thể nói sai rất tự tin (ảo giác).\n\nBài tập: hỏi AI một câu về trường bạn và kiểm tra lại từng chi tiết.'], en: ['What AI is and is not', 'what-ai-is', 'Generative AI predicts the next word from training data. It does not “understand” like humans and can be confidently wrong (hallucination).\n\nExercise: ask AI about your university and verify every detail.'] },
      { free: true, vi: ['Prompt 5 phần: vai trò, bối cảnh, nhiệm vụ, định dạng, ví dụ', 'prompt-5-phan', 'Một prompt tốt có 5 phần. Thiếu bối cảnh là lỗi phổ biến nhất.\n\nBài tập: viết lại một câu hỏi bạn từng hỏi AI theo đủ 5 phần.'], en: ['The 5-part prompt', 'five-part-prompt', 'A good prompt has 5 parts. Missing context is the most common mistake.\n\nExercise: rewrite a past question using all 5 parts.'] },
      { free: false, vi: ['Khi nào KHÔNG nên dùng AI', 'khi-nao-khong-dung-ai', 'Sáu tình huống: dữ liệu mật, quyết định không đảo ngược được, cần nguồn chính xác, bài kiểm tra cấm dùng AI, cảm xúc cá nhân, việc chỉ mất 1 phút.'], en: ['When NOT to use AI', 'when-not-to-use-ai', 'Six situations: confidential data, irreversible decisions, exact sources needed, exams that ban AI, personal feelings, one-minute tasks.'] },
      { free: false, vi: ['Thực hành: CV và ôn thi', 'thuc-hanh-cv-on-thi', 'Dùng 2 skill đi kèm khóa để làm CV và bộ câu hỏi ôn thi cho một môn bạn đang học.'], en: ['Practice: CV and exam prep', 'practice-cv-exam', 'Use the 2 bundled skills to build your CV and an exam question set for a current subject.'] },
    ],
  },
  {
    cat: 'sme', level: 'BEGINNER' as const, minutes: 120, price: 599000, skills: ['viec-nao-nen-dua-ai-vao', 'tom-tat-cuoc-hop', 'viet-email-kho'],
    vi: { title: 'AI cho chủ doanh nghiệp nhỏ', slug: 'ai-cho-chu-doanh-nghiep-nho', subtitle: 'Đưa AI vào đúng 3 việc trước, đo được hiệu quả trong 2 tuần', description: 'Không dạy “AI làm giàu”. Khóa này giúp bạn chọn đúng việc để thử, đặt quy định dùng AI an toàn cho nhân viên và đo kết quả.', outcomes: ['Bản đồ công việc nên/không nên dùng AI', 'Quy định dùng AI an toàn cho công ty', 'Kế hoạch thử nghiệm 2 tuần có chỉ số đo'] },
    en: { title: 'AI for small business owners', slug: 'ai-for-small-business', subtitle: 'Pilot AI on the right 3 tasks and measure it in 2 weeks', description: 'No “get rich with AI”. Pick the right tasks, set safe AI rules for staff and measure the results.', outcomes: ['A map of tasks that should / should not use AI', 'A safe AI usage policy', 'A measurable 2-week pilot plan'] },
    lessons: [
      { free: true, vi: ['Bỏ FOMO: AI thật sự giúp doanh nghiệp nhỏ ở đâu', 'bo-fomo', 'Ba nhóm việc AI làm tốt: soạn thảo, tóm tắt, trả lời câu hỏi lặp lại. Ba nhóm việc nên cẩn thận: quyết định tiền bạc, nhân sự, pháp lý.'], en: ['Beyond FOMO: where AI really helps', 'beyond-fomo', 'Three task groups AI does well: drafting, summarising, repetitive Q&A. Three to be careful with: money, people and legal decisions.'] },
      { free: true, vi: ['Chấm điểm công việc trong công ty', 'cham-diem-cong-viec', 'Dùng skill “Việc nào nên đưa AI vào” để chấm điểm danh sách việc của từng phòng ban.'], en: ['Scoring your business tasks', 'scoring-tasks', 'Use the “Which tasks should use AI” skill to score each team’s task list.'] },
      { free: false, vi: ['Quy định dùng AI an toàn cho nhân viên', 'quy-dinh-dung-ai', 'Mẫu quy định 1 trang: dữ liệu được/không được đưa vào AI, ai duyệt kết quả, lưu trữ thế nào.'], en: ['A safe AI policy for staff', 'ai-policy', 'A one-page template: what data may go into AI, who reviews output, how it is stored.'] },
      { free: false, vi: ['Thử nghiệm 2 tuần và đo kết quả', 'thu-nghiem-2-tuan', 'Đo thời gian trước/sau, tỷ lệ lỗi, mức hài lòng của khách. Quyết định mở rộng, chỉnh hay dừng.'], en: ['A 2-week pilot and measurement', 'two-week-pilot', 'Measure time before/after, error rate and customer satisfaction. Decide to scale, adjust or stop.'] },
    ],
  },
];

const RESOURCES = [
  {
    kind: 'REPO', repo: 'https://github.com/github/spec-kit', license: 'MIT', price: 199000,
    vi: { title: 'Bộ khởi động vibe coding: từ đặc tả đến web chạy thật', slug: 'bo-khoi-dong-vibe-coding', description: 'Quy trình viết đặc tả trước khi code dựa trên spec-kit, kèm file CLAUDE.md, .cursorrules mẫu và 15 prompt sửa lỗi có hệ thống.', setupGuide: '1. Cài Node.js 20+.\n2. Tải gói tài nguyên.\n3. Chép CLAUDE.md vào thư mục dự án.\n4. Làm theo video hướng dẫn từng bước.' },
    en: { title: 'Vibe coding starter: from spec to a running website', slug: 'vibe-coding-starter', description: 'A spec-first workflow based on spec-kit, with sample CLAUDE.md, .cursorrules and 15 systematic debugging prompts.', setupGuide: '1. Install Node.js 20+.\n2. Download the pack.\n3. Copy CLAUDE.md into your project.\n4. Follow the step-by-step video.' },
  },
  {
    kind: 'TOOL_GUIDE', repo: 'https://github.com/Mintplex-Labs/anything-llm', license: 'MIT', price: 299000,
    vi: { title: 'Trợ lý hỏi đáp tài liệu nội bộ với AnythingLLM', slug: 'tro-ly-tai-lieu-noi-bo', description: 'Hướng dẫn dựng chatbot trả lời theo quy trình công ty trên máy của bạn, kèm 10 skill hỏi đáp quy trình và mẫu phân quyền.', setupGuide: '1. Cài AnythingLLM bản desktop.\n2. Nạp tài liệu quy trình.\n3. Dán system prompt từ gói.\n4. Kiểm thử bằng 20 câu hỏi mẫu.' },
    en: { title: 'Internal docs assistant with AnythingLLM', slug: 'internal-docs-assistant', description: 'Set up a chatbot that answers from your company procedures on your own machine, with 10 Q&A skills and a permission template.', setupGuide: '1. Install AnythingLLM desktop.\n2. Load your procedure documents.\n3. Paste the system prompt from the pack.\n4. Test with 20 sample questions.' },
  },
];

async function main() {
  const { db, close } = await connect();
  console.log('→ Xóa dữ liệu cũ…');
  await db.execute(sql`TRUNCATE users, sessions, consents, subscribers, categories, category_translations, skills, skill_translations, courses, course_translations, lessons, lesson_translations, course_skills, lesson_progress, resources, resource_translations, products, product_translations, package_items, orders, order_items, payments, webhook_events, entitlements, audit_logs, tool_usages, coupons, coupon_redemptions, sent_notifications RESTART IDENTITY CASCADE`);

  const catId: Record<string, string> = {};
  for (const [i, c] of CATEGORIES.entries()) {
    const [row] = await db.insert(s.categories).values({ key: c.key, sortOrder: i }).returning();
    catId[c.key] = row.id;
    await db.insert(s.categoryTranslations).values([
      { categoryId: row.id, locale: 'vi', name: c.vi[0], slug: c.vi[1] },
      { categoryId: row.id, locale: 'en', name: c.en[0], slug: c.en[1] },
    ]);
  }

  const skillIdBySlug: Record<string, string> = {};
  const skillProductIds: string[] = [];
  for (const k of SKILLS) {
    const [row] = await db.insert(s.skills).values({
      categoryId: catId[k.cat], level: k.level, estMinutes: k.mins, accessMode: k.mode,
      isProLibrary: k.mode !== 'FREE', aiTools: k.tools, professions: [k.cat], status: 'PUBLISHED',
    }).returning();
    skillIdBySlug[k.slug.vi] = row.id;
    for (const loc of ['vi', 'en'] as const) {
      await db.insert(s.skillTranslations).values({
        skillId: row.id, locale: loc, title: k.title[loc], slug: k.slug[loc], summary: k.summary[loc], problem: k.problem[loc],
        audience: k.audience[loc], prerequisites: k.prereq[loc], promptBody: k.prompt[loc], exampleOutput: k.example[loc], whenNotToUseAI: k.notAI[loc],
      });
    }
    if (k.mode !== 'FREE') {
      const [p] = await db.insert(s.products).values({ type: 'SKILL', skillId: row.id, priceVnd: k.price }).returning();
      skillProductIds.push(p.id);
      await db.insert(s.productTranslations).values([
        { productId: p.id, locale: 'vi', name: `Skill: ${k.title.vi}`, slug: `skill-${k.slug.vi}`, description: k.summary.vi },
        { productId: p.id, locale: 'en', name: `Skill: ${k.title.en}`, slug: `skill-${k.slug.en}`, description: k.summary.en },
      ]);
    }
  }

  const courseIds: string[] = [];
  for (const c of COURSES) {
    const [row] = await db.insert(s.courses).values({ categoryId: catId[c.cat], level: c.level, durationMin: c.minutes, status: 'PUBLISHED' }).returning();
    courseIds.push(row.id);
    for (const loc of ['vi', 'en'] as const) await db.insert(s.courseTranslations).values({ courseId: row.id, locale: loc, ...c[loc] });
    for (const [i, l] of c.lessons.entries()) {
      const [lr] = await db.insert(s.lessons).values({ courseId: row.id, sortOrder: i + 1, isFreePreview: l.free, durationSec: 600 }).returning();
      for (const loc of ['vi', 'en'] as const) {
        const [title, slug, content] = l[loc];
        await db.insert(s.lessonTranslations).values({ lessonId: lr.id, locale: loc, title, slug, content });
      }
    }
    for (const [i, sl] of c.skills.entries()) await db.insert(s.courseSkills).values({ courseId: row.id, skillId: skillIdBySlug[sl], sortOrder: i });
    const [p] = await db.insert(s.products).values({ type: 'COURSE', courseId: row.id, priceVnd: c.price, isFeatured: true }).returning();
    await db.insert(s.productTranslations).values([
      { productId: p.id, locale: 'vi', name: `Khóa học: ${c.vi.title}`, slug: `khoa-${c.vi.slug}`, description: c.vi.subtitle },
      { productId: p.id, locale: 'en', name: `Course: ${c.en.title}`, slug: `course-${c.en.slug}`, description: c.en.subtitle },
    ]);
  }

  const resourceIds: string[] = [];
  for (const r of RESOURCES) {
    const [row] = await db.insert(s.resources).values({ kind: r.kind, repoUrl: r.repo, license: r.license, status: 'PUBLISHED' }).returning();
    resourceIds.push(row.id);
    for (const loc of ['vi', 'en'] as const) await db.insert(s.resourceTranslations).values({ resourceId: row.id, locale: loc, ...r[loc] });
    const [p] = await db.insert(s.products).values({ type: 'RESOURCE', resourceId: row.id, priceVnd: r.price }).returning();
    await db.insert(s.productTranslations).values([
      { productId: p.id, locale: 'vi', name: r.vi.title, slug: `tn-${r.vi.slug}`, description: r.vi.description },
      { productId: p.id, locale: 'en', name: r.en.title, slug: `res-${r.en.slug}`, description: r.en.description },
    ]);
  }

  // Combo
  const combos = [
    { price: 499000, items: [['COURSE', courseIds[0]], ['SKILL', skillIdBySlug['tom-tat-giao-trinh-so-do-y']], ['SKILL', skillIdBySlug['viet-email-kho']]], vi: ['Combo Sinh viên dùng AI đúng việc', 'combo-sinh-vien', 'Khóa Nhập môn AI + skill ôn thi + skill viết email khó.'], en: ['Student AI bundle', 'student-bundle', 'AI basics course + exam prep skill + difficult email skill.'] },
    { price: 899000, items: [['COURSE', courseIds[1]], ['SKILL', skillIdBySlug['kich-ban-tiktok-30-giay']], ['SKILL', skillIdBySlug['mo-ta-san-pham-shopee-seo']], ['RESOURCE', resourceIds[1]]], vi: ['Combo Chủ shop & doanh nghiệp nhỏ', 'combo-chu-shop', 'Khóa AI cho chủ doanh nghiệp + 2 skill bán hàng + trợ lý tài liệu nội bộ.'], en: ['Shop owner & SME bundle', 'sme-bundle', 'AI for SMEs course + 2 sales skills + internal docs assistant.'] },
  ] as const;
  for (const c of combos) {
    const [p] = await db.insert(s.products).values({ type: 'COMBO', priceVnd: c.price, isFeatured: true }).returning();
    await db.insert(s.productTranslations).values([
      { productId: p.id, locale: 'vi', name: c.vi[0], slug: c.vi[1], description: c.vi[2] },
      { productId: p.id, locale: 'en', name: c.en[0], slug: c.en[1], description: c.en[2] },
    ]);
    for (const [t, idv] of c.items) await db.insert(s.packageItems).values({ productId: p.id, itemType: t, itemId: idv });
  }

  // Gói Pro (membership)
  const pro = [
    { price: 299000, days: 90, vi: ['Pro 3 tháng', 'pro-quy'], en: ['Pro quarterly', 'pro-quarterly'] },
    { price: 790000, days: 365, vi: ['Pro 1 năm', 'pro-nam'], en: ['Pro yearly', 'pro-yearly'], featured: true },
    { price: 1990000, days: null, vi: ['Pro trọn đời', 'pro-tron-doi'], en: ['Pro lifetime', 'pro-lifetime'] },
  ];
  for (const [i, m] of pro.entries()) {
    const [p] = await db.insert(s.products).values({ type: 'MEMBERSHIP', priceVnd: m.price, accessDays: m.days, isFeatured: !!m.featured, sortOrder: i }).returning();
    await db.insert(s.productTranslations).values([
      { productId: p.id, locale: 'vi', name: m.vi[0], slug: m.vi[1], description: 'Mở toàn bộ thư viện Pro: khóa học, skill, tài nguyên và bản cập nhật mới.' },
      { productId: p.id, locale: 'en', name: m.en[0], slug: m.en[1], description: 'Unlock the whole Pro library: courses, skills, resources and new updates.' },
    ]);
  }

  // Mã giảm giá mẫu
  await db.insert(s.coupons).values({ code: 'SINHVIEN20', percentOff: 20, maxUses: 500, onePerUser: true, note: 'Mã mẫu cho sinh viên' });

  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@wyskil.com';
  const adminPass = process.env.SEED_ADMIN_PASSWORD || 'wyskil-admin-123';
  await db.insert(s.users).values({ email: adminEmail, name: 'Admin Wyskil', role: 'ADMIN', passwordHash: await bcrypt.hash(adminPass, 12) });
  await db.insert(s.users).values({ email: 'hocvien@wyskil.com', name: 'Học viên Demo', role: 'MEMBER', passwordHash: await bcrypt.hash('hocvien-123', 12) });

  await close();
  console.log(`✓ Nạp xong: ${SKILLS.length} skill, ${COURSES.length} khóa, ${RESOURCES.length} tài nguyên, ${combos.length} combo, 3 gói Pro, mã SINHVIEN20`);
  console.log(`✓ Admin: ${adminEmail} / ${adminPass}  (đổi mật khẩu ngay)`);
  console.log('✓ Học viên demo: hocvien@wyskil.com / hocvien-123');
}

main().catch((e) => { console.error(e); process.exit(1); });
