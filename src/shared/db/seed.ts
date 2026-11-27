/* Dữ liệu mẫu để chạy thử. Chạy: npm run setup (tạo bảng + nạp dữ liệu) */
import bcrypt from 'bcryptjs';
import { connect } from './connect';
import * as s from './schema';

type L = { vi: string; en: string };

const CATEGORIES: { key: string; vi: [string, string]; en: [string, string] }[] = [
  { key: 'student', vi: ['Sinh viên', 'sinh-vien'], en: ['Students', 'students'] },
  { key: 'marketing', vi: ['Marketing & bán hàng', 'marketing-ban-hang'], en: ['Marketing & sales', 'marketing-sales'] },
  { key: 'design', vi: ['Thiết kế & UI/UX', 'thiet-ke-ui-ux'], en: ['Design & UI/UX', 'design-ui-ux'] },
  { key: 'video', vi: ['Video & sáng tạo', 'video-sang-tao'], en: ['Video & creators', 'video-creators'] },
  { key: 'office', vi: ['Văn phòng', 'van-phong'], en: ['Office work', 'office-work'] },
  { key: 'sales', vi: ['Bán hàng & CSKH', 'ban-hang-cskh'], en: ['Sales & support', 'sales-support'] },
  { key: 'hr', vi: ['Nhân sự & tuyển dụng', 'nhan-su-tuyen-dung'], en: ['HR & recruiting', 'hr-recruiting'] },
  { key: 'finance', vi: ['Tài chính & pháp lý', 'tai-chinh-phap-ly'], en: ['Finance & legal', 'finance-legal'] },
  { key: 'data', vi: ['Dữ liệu & báo cáo', 'du-lieu-bao-cao'], en: ['Data & analytics', 'data-analytics'] },
  { key: 'sme', vi: ['Chủ doanh nghiệp nhỏ', 'chu-doanh-nghiep'], en: ['Small business owners', 'small-business'] },
  { key: 'interior', vi: ['Nội thất & xây dựng', 'noi-that'], en: ['Interior & construction', 'interior'] },
  { key: 'vibe', vi: ['Vibe coding', 'vibe-coding'], en: ['Vibe coding', 'vibe-coding'] },
];

type SkillSeed = {
  cat: string;
  professions: string[];
  goals: string[];
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  mins: number;
  mode: 'FREE' | 'PREVIEW' | 'PAID';
  price: number;
  tools: string[];
  title: L; slug: L; summary: L; problem: L; audience: L; prereq: L; prompt: L; example: L; notAI: L;
};

const SKILLS: SkillSeed[] = [
  {
    cat: 'student', professions: ['student'], goals: ['learning-research', 'sales-ops'],
    level: 'BEGINNER', mins: 10, mode: 'FREE', price: 0, tools: ['ChatGPT', 'Claude', 'Gemini'],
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
    cat: 'student', professions: ['student'], goals: ['learning-research'],
    level: 'BEGINNER', mins: 15, mode: 'PAID', price: 19000, tools: ['ChatGPT', 'Claude'],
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
    cat: 'marketing', professions: ['marketing', 'video', 'sales'], goals: ['video-motion', 'content-seo'],
    level: 'BEGINNER', mins: 10, mode: 'PREVIEW', price: 29000, tools: ['ChatGPT', 'Claude', 'Gemini'],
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
    cat: 'marketing', professions: ['marketing', 'sales', 'sme'], goals: ['content-seo', 'sales-ops'],
    level: 'INTERMEDIATE', mins: 20, mode: 'PAID', price: 49000, tools: ['ChatGPT', 'Claude'],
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
    cat: 'office', professions: ['office', 'sme'], goals: ['sales-ops'],
    level: 'BEGINNER', mins: 5, mode: 'FREE', price: 0, tools: ['ChatGPT', 'Claude', 'Gemini'],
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
    cat: 'office', professions: ['office', 'sales', 'sme'], goals: ['sales-ops'],
    level: 'INTERMEDIATE', mins: 15, mode: 'PAID', price: 29000, tools: ['ChatGPT', 'Claude'],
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
    cat: 'sme', professions: ['sme', 'office'], goals: ['sales-ops', 'automation-code'],
    level: 'BEGINNER', mins: 20, mode: 'FREE', price: 0, tools: ['ChatGPT', 'Claude'],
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
    cat: 'interior', professions: ['interior', 'design', 'sales'], goals: ['design-ui', 'sales-ops'],
    level: 'INTERMEDIATE', mins: 20, mode: 'PAID', price: 49000, tools: ['ChatGPT', 'Claude'],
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
    cat: 'vibe', professions: ['vibe', 'design'], goals: ['automation-code'],
    level: 'INTERMEDIATE', mins: 25, mode: 'PAID', price: 49000, tools: ['Claude Code', 'Cursor', 'ChatGPT'],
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

  // === 11 BRAND-NEW TRENDING SKILLS ===
  {
    cat: 'office', professions: ['office', 'marketing', 'sme', 'sales'], goals: ['slide-ppt', 'sales-ops'],
    level: 'INTERMEDIATE', mins: 15, mode: 'PREVIEW', price: 49000, tools: ['Claude', 'Gamma', 'Python'],
    title: { vi: 'Làm Slide PowerPoint & Pitch Deck chuyên nghiệp bằng AI', en: 'AI PowerPoint & Pitch Deck Architect' },
    slug: { vi: 'tao-slide-powerpoint-chuyen-nghiep', en: 'ai-powerpoint-pitch-deck' },
    summary: { vi: 'Từ tài liệu thô ra dàn ý 10 slide theo mạch SCQA, gợi ý bố cục từng slide và script python-pptx xuất file .pptx thật.', en: 'Turn raw notes into a 10-slide SCQA deck with layout specs and a runnable python-pptx script to export a real .pptx.' },
    problem: { vi: 'Slide AI tạo ra thường toàn chữ là chữ, tiêu đề chung chung và giống hệt văn mẫu.', en: 'AI-generated slides usually turn into walls of text with generic titles.' },
    audience: { vi: 'Nhân viên văn phòng, quản lý, founder chuẩn bị pitch hoặc báo cáo ban giám đốc.', en: 'Professionals, managers and founders preparing pitches or leadership reviews.' },
    prereq: { vi: 'Tài liệu nền / số liệu chính, người nghe (sếp hay khách hàng) và mục tiêu buổi trình bày.', en: 'Background notes/metrics, target audience and presentation goal.' },
    prompt: {
      vi: 'Bạn là chuyên gia thiết kế deck thuyết trình (McKinsey/SCQA style).\nBối cảnh & tài liệu: {{tai_lieu}}\nNgười nghe: {{nguoi_nghe}}\nMục tiêu sau buổi trình bày: {{muc_tieu}}\nHãy thực hiện 3 bước:\n1. Lập dàn ý đúng 10 slide. Mỗi slide BẮT BUỘC có:\n   - Tiêu đề dạng Insight (tối đa 12 chữ, nêu kết luận chứ không ghi “Giới thiệu” hay “Tổng quan”)\n   - Bố cục gợi ý (2 cột / biểu đồ + 3 ý / timeline / so sánh trước-sau)\n   - Nội dung trên slide (tối đa 35 chữ/slide) và ghi chú người nói (speaker notes)\n2. Chỉ ra slide nào cần biểu đồ hoặc số liệu thật (để trống [ĐIỀN SỐ LIỆU] nếu tôi chưa cung cấp).\n3. Viết script Python dùng thư viện `python-pptx` (tỷ lệ 16:9, bảng màu navy-trắng, font rõ ràng) để xuất ngay file `deck.pptx`.',
      en: 'You are a presentation architect (McKinsey/SCQA style).\nSource material: {{material}}\nAudience: {{audience}}\nDesired decision: {{goal}}\nDo 3 steps:\n1. Build an exact 10-slide outline. Every slide MUST include:\n   - An action/insight title (max 12 words stating the takeaway, never “Overview”)\n   - Visual layout (2-column / chart + 3 bullets / timeline / before-after)\n   - On-slide copy (max 35 words/slide) + speaker notes\n2. Flag slides needing verified data ([INSERT METRIC] if not provided).\n3. Generate a clean `python-pptx` script (16:9, navy-slate palette, generous margins) to export `deck.pptx`.',
    },
    example: { vi: 'Slide 4 — Tiêu đề: “Tự động hóa đối soát giúp giảm 70% giờ làm thủ công mỗi tuần” | Bố cục: Biểu đồ cột + 3 số lớn.', en: 'Slide 4 — Title: “Automated reconciliation cuts weekly manual ops hours by 70%” | Layout: Bar chart + 3 KPI callouts.' },
    notAI: { vi: 'Không để AI tự vẽ số liệu tài chính hoặc logo đối tác lên slide. Mọi con số tăng trưởng hay thị phần phải đối chiếu từ báo cáo gốc trước khi gửi khách.', en: 'Never let AI invent financial figures or client logos. Verify every chart metric against your source spreadsheet before presenting.' },
  },
  {
    cat: 'video', professions: ['video', 'vibe', 'marketing'], goals: ['video-motion', 'automation-code'],
    level: 'ADVANCED', mins: 25, mode: 'PAID', price: 69000, tools: ['Claude Code', 'Remotion', 'React'],
    title: { vi: 'Render Video Motion bằng Claude Code + Remotion', en: 'Render Motion Videos with Claude Code + Remotion' },
    slug: { vi: 'render-video-claude-remotion', en: 'claude-code-remotion-video' },
    summary: { vi: 'Quy trình tạo video motion đồ họa 60fps bằng code React TSX với Claude Code và bộ skill Remotion (remotion-dev/skills).', en: 'Build crisp 60fps motion-graphics videos in React TSX using Claude Code and the Remotion skills workflow (remotion-dev/skills).' },
    problem: { vi: 'Dựng video motion kiểu Apple/SaaS trên After Effects mất hàng ngày, trong khi video AI tạo ảnh lại hay bị méo chữ.', en: 'Motion graphics in After Effects take days, while generative video tools distort UI text and numbers.' },
    audience: { vi: 'Content creator công nghệ, vibe coder, marketer làm video giới thiệu sản phẩm.', en: 'Tech creators, vibe coders and marketers making product launch videos.' },
    prereq: { vi: 'Node.js 20+, Claude Code hoặc Cursor, ý tưởng kịch bản 15–45 giây.', en: 'Node.js 20+, Claude Code or Cursor, and a 15–45s video concept.' },
    prompt: {
      vi: 'Bạn là kỹ sư Motion Graphics chuyên Remotion (React + TypeScript), tuân thủ chuẩn `remotion-dev/skills`.\nChủ đề video: {{chu_de}}\nThời lượng & tỷ lệ: {{thoi_luong}} (ví dụ 30s, 1080x1920 hoặc 1920x1080, 30fps)\nThông điệp chính: {{thong_diep}}\nHãy tạo trọn bộ quy trình:\n1. `storyboard.json`: chia thành các scene với `startFrame`, `durationInFrames`, text hiển thị, và chuyển động spring.\n2. `Composition.tsx`: code React dùng `<Sequence>`, `useCurrentFrame()`, `spring()`, `interpolate()` (clamped), chữ sắc nét, không dùng `Math.random()`.\n3. Lệnh terminal `npx remotion studio` để xem thử và `npx remotion render` ra file `.mp4` chuẩn H.264.',
      en: 'You are a Remotion Motion Graphics engineer following `remotion-dev/skills` best practices.\nTopic: {{topic}}\nDuration & aspect: {{duration}} (e.g. 30s, 1080x1920 or 1920x1080, 30fps)\nKey message: {{message}}\nDeliver:\n1. `storyboard.json` with scenes, `startFrame`, `durationInFrames`, copy and spring physics.\n2. `Composition.tsx` using `<Sequence>`, `useCurrentFrame()`, `spring()`, and clamped `interpolate()` (deterministic, no `Math.random()`).\n3. Exact CLI commands to preview (`npx remotion studio`) and export MP4 (`npx remotion render`).',
    },
    example: { vi: 'npx remotion render src/index.ts LaunchReel out/launch.mp4 --codec=h264', en: 'npx remotion render src/index.ts LaunchReel out/launch.mp4 --codec=h264' },
    notAI: { vi: 'Không dùng Remotion cho video quay người thật nói chuyện hay vlog đời thường – quay điện thoại + CapCut nhanh hơn gấp 10 lần. Remotion chỉ tỏa sáng với chữ, biểu đồ, UI mockup và số liệu chuyển động.', en: 'Do not use Remotion for talking-head vlogs — shooting on a phone + CapCut is 10x faster. Remotion shines for crisp typography, charts, UI mockups and data motion.' },
  },
  {
    cat: 'design', professions: ['design', 'vibe'], goals: ['design-ui', 'automation-code'],
    level: 'INTERMEDIATE', mins: 20, mode: 'PAID', price: 49000, tools: ['Claude Code', 'Cursor', 'Tailwind CSS'],
    title: { vi: 'Thiết kế Giao diện Web Có Gu (Chống “AI Slop” kiểu frontend-design)', en: 'Taste-Driven Web UI (Anti-Slop Frontend Design)' },
    slug: { vi: 'thiet-ke-giao-dien-co-gu', en: 'taste-driven-frontend-design' },
    summary: { vi: 'Lấy cảm hứng từ anthropics/skills@frontend-design & ui-ux-pro-max-skill: ép AI chọn hướng thẩm mỹ, font, lưới và nhịp thở rõ ràng thay vì giao diện tím đại trà.', en: 'Inspired by anthropics/skills@frontend-design & ui-ux-pro-max-skill: force intentional typography, palette and hierarchy instead of generic purple AI templates.' },
    problem: { vi: 'Web do AI tự code hay bị “nhựa”: nền tím xanh giống hệt nhau, 3 card đều tăm tắp, chữ Inter mờ nhạt.', en: 'AI-coded sites often look generic: same purple gradients, cookie-cutter 3-card grids, weak hierarchy.' },
    audience: { vi: 'Designer, developer vibe coding, chủ sản phẩm muốn web trông như có studio thiết kế.', en: 'Designers, vibe coders and founders who want studio-grade web UI.' },
    prereq: { vi: 'Mô tả sản phẩm, đối tượng khách hàng và cảm giác thương hiệu muốn truyền tải.', en: 'Product description, target users and desired brand feel.' },
    prompt: {
      vi: 'Áp dụng tư duy từ skill `frontend-design` và `ui-ux-pro-max`.\nSản phẩm: {{san_pham}}\nKhách hàng mục tiêu: {{khach_hang}}\nBối cảnh sử dụng: {{boi_canh}}\nTRƯỚC KHI VIẾT CODE, hãy:\n1. Chốt Aesthetic Direction (tuyên ngôn thẩm mỹ: ví dụ Editorial Brutalist, Warm Swiss Print, Dark Instrument…) – CẤM dùng gradient tím-xanh đại trà, CẤM bóng đổ nặng kiểu nhựa.\n2. Chọn cặp font có cá tính (Display + Body + Mono), quy định tỷ lệ kích thước H1/H2/Body rõ ràng.\n3. Định nghĩa bảng màu 60-30-10 (nền, bề mặt, 1 màu nhấn duy nhất) đạt tương phản WCAG AA.\n4. Thiết kế bố cục bất đối xứng có chủ đích cho Hero và 1 chi tiết micro-interaction tinh tế.\nSau đó mới xuất code HTML/Tailwind CSS hoặc React component hoàn chỉnh.',
      en: 'Apply `frontend-design` and `ui-ux-pro-max` design discipline.\nProduct: {{product}}\nTarget users: {{users}}\nContext: {{context}}\nBEFORE writing code:\n1. Commit to a clear Aesthetic Direction (e.g. Editorial Swiss, Dark Precision Instrument, Warm Paper) — NO generic purple-indigo gradients, NO plastic drop shadows.\n2. Pick an intentional font pairing (Display + Body + Mono) and a strict type scale.\n3. Define a 60-30-10 token palette (background, surface, 1 sharp accent) with WCAG AA contrast.\n4. Design an asymmetric hero layout and 1 restrained micro-interaction.\nThen output production-ready Tailwind/React code.',
    },
    example: { vi: 'Direction: Warm Editorial Paper (#F6F3EC) + Ink (#161615) + Vermilion Accent (#D94E28), Fraunces + Plus Jakarta Sans.', en: 'Direction: Warm Editorial Paper (#F6F3EC) + Ink (#161615) + Vermilion Accent (#D94E28), Fraunces + Plus Jakarta Sans.' },
    notAI: { vi: 'Không giao cho AI tự quyết định trải nghiệm luồng thanh toán phức tạp hoặc thiết kế lại nhận diện thương hiệu cốt lõi mà không có người duyệt trực tiếp trên thiết bị thật.', en: 'Do not let AI ship complex checkout flows or core brand identity changes without human review on real mobile and desktop screens.' },
  },
  {
    cat: 'data', professions: ['data', 'office', 'marketing'], goals: ['slide-ppt', 'data-report'],
    level: 'INTERMEDIATE', mins: 15, mode: 'PAID', price: 39000, tools: ['Claude', 'Napkin AI', 'ChatGPT'],
    title: { vi: 'Thiết kế Infographic & Slide Báo cáo Dữ liệu Trực quan', en: 'Data Infographic & Executive Visual Slides' },
    slug: { vi: 'infographic-bao-cao-du-lieu', en: 'data-infographic-slides' },
    summary: { vi: 'Biến bảng số liệu khô khan thành sơ đồ so sánh, biểu đồ đúng loại và infographic dễ đọc trong 5 giây.', en: 'Turn dense tables into the right chart type, comparison layout and scannable 5-second visual summary.' },
    problem: { vi: 'Chụp nguyên bảng Excel dán vào slide khiến người nghe không biết nhìn vào đâu.', en: 'Pasting raw Excel tables onto slides makes audiences tune out.' },
    audience: { vi: 'Chuyên viên dữ liệu, marketing, kế hoạch tổng hợp báo cáo tuần/tháng.', en: 'Analysts, marketers and ops teams building weekly or monthly reports.' },
    prereq: { vi: 'Bảng số liệu hoặc 3–5 chỉ số chính cần báo cáo.', en: 'Your data table or 3–5 key metrics.' },
    prompt: {
      vi: 'Dữ liệu thô: {{du_lieu}}\nNgười đọc báo cáo: {{nguoi_doc}}\nHãy:\n1. Rút ra đúng 3 thông điệp quan trọng nhất từ số liệu (không bịa số ngoài bảng).\n2. Với mỗi thông điệp, chọn đúng loại biểu đồ (cột ngang, đường xu hướng, thác nước, phễu…) và giải thích vì sao.\n3. Thiết kế cấu trúc Infographic/Slide gồm: Tiêu đề kết luận | Số liệu nổi bật (KPI card) | Biểu đồ SVG/Mermaid hoặc prompt cho Napkin AI.\n4. Ghi chú những dữ liệu còn thiếu để kết luận thêm chặt chẽ.',
      en: 'Raw data: {{data}}\nReport reader: {{reader}}\nPlease:\n1. Extract the 3 most important takeaways strictly from the numbers given.\n2. Pick the right chart type for each (horizontal bar, trend line, waterfall, funnel) and explain why.\n3. Outline the infographic/slide: takeaway headline | KPI callout | SVG/Mermaid or Napkin AI visual prompt.\n4. List missing context needed before drawing final conclusions.',
    },
    example: { vi: 'Biểu đồ phễu: 12.400 lượt xem → 840 thêm giỏ (6.7%) → 210 đơn thành công (25%). Điểm nghẽn: bước xem sang giỏ.', en: 'Funnel chart: 12,400 views → 840 carts (6.7%) → 210 orders (25%). Bottleneck: view-to-cart.' },
    notAI: { vi: 'Không dùng AI để làm tròn hoặc suy đoán số liệu bị khuyết trên biểu đồ báo cáo tài chính/thuế. Sai một chữ số là mất uy tín cả báo cáo.', en: 'Never let AI interpolate or round missing figures in financial or tax reports.' },
  },
  {
    cat: 'video', professions: ['video', 'marketing', 'sales'], goals: ['video-motion', 'content-seo'],
    level: 'BEGINNER', mins: 12, mode: 'FREE', price: 0, tools: ['Claude', 'CapCut', 'ChatGPT'],
    title: { vi: 'Kịch bản Video Ngắn TikTok / Reels Có Hook, B-roll & Phụ đề Tự động', en: 'Viral Short-Video Script with Hook, B-Roll & Captions' },
    slug: { vi: 'san-xuat-video-ngan-viral', en: 'short-video-broll-script' },
    summary: { vi: 'Tạo bảng phân cảnh chi tiết gồm Hook 3 giây, gợi ý cảnh B-roll quay bằng điện thoại và chữ phụ đề nhấn nhịp.', en: 'Generate a shot-by-shot table with 3s hooks, phone-shootable B-roll cues and punchy on-screen captions.' },
    problem: { vi: 'Có ý tưởng nhưng đứng trước máy quay bị bí lời, không biết chèn cảnh gì để giữ nhịp.', en: 'Freezing in front of the camera and running out of visual cutaways.' },
    audience: { vi: 'Creator mới, chủ kênh TikTok/Reels/Shorts, nhân viên social.', en: 'Creators, TikTok/Reels owners and social media staff.' },
    prereq: { vi: 'Chủ đề video, góc nhìn thật của bạn và bối cảnh có thể quay.', en: 'Video topic, your real point of view and available filming setting.' },
    prompt: {
      vi: 'Chủ đề: {{chu_de}}\nGóc nhìn/trải nghiệm thật của tôi: {{goc_nhin}}\nBối cảnh quay có sẵn: {{boi_canh}}\nHãy viết:\n1. 3 lựa chọn Hook 3 giây đầu (1 câu hỏi ngược, 1 cảnh báo sai lầm, 1 câu chuyện thật).\n2. Bảng phân cảnh 45 giây gồm 4 cột: Giây | Lời nói tự nhiên (khẩu ngữ) | Cảnh quay / B-roll | Chữ chạy trên màn hình (≤ 6 chữ/cụm).\n3. Danh sách 5 cảnh B-roll dễ tự quay bằng điện thoại trong 10 phút.',
      en: 'Topic: {{topic}}\nMy real angle/story: {{angle}}\nAvailable setting: {{setting}}\nCreate:\n1. 3 options for the 3-second hook (contrarian question, common mistake, real story).\n2. A 45-second storyboard table: Timestamp | Natural spoken line | Visual / B-roll | On-screen text (≤ 6 words).\n3. A 5-shot B-roll checklist I can film on a phone in 10 minutes.',
    },
    example: { vi: '00:00–00:03 | “Đừng mua gói AI tiền triệu nếu bạn chưa làm bước này” | Cận cảnh tay gập laptop | ĐỪNG MUA VỘI', en: '00:00–00:03 | “Do not pay for AI tools before checking this” | Close-up closing laptop | CHECK THIS FIRST' },
    notAI: { vi: 'Không để AI viết lời thoại kiểu sách giáo khoa hay kể câu chuyện bịa đặt “tôi từng kiếm 1 tỷ”. Khán giả nhận ra giọng giả rất nhanh.', en: 'Do not let AI invent fake rags-to-riches stories or stiff textbook lines — viewers spot inauthenticity immediately.' },
  },
  {
    cat: 'marketing', professions: ['marketing', 'sme'], goals: ['content-seo'],
    level: 'INTERMEDIATE', mins: 20, mode: 'PAID', price: 39000, tools: ['Claude', 'ChatGPT', 'Gemini'],
    title: { vi: 'Viết Bài Blog Chuẩn SEO & E-E-A-T Đúng Giọng Thương Hiệu', en: 'SEO & E-E-A-T Blog Writer in Brand Voice' },
    slug: { vi: 'viet-bai-blog-chuan-seo', en: 'seo-eeat-blog-writer' },
    summary: { vi: 'Lập dàn ý chuẩn ý định tìm kiếm (Search Intent), chèn trải nghiệm thật và xuất bài viết không bị giọng AI sáo rỗng.', en: 'Map search intent, weave in first-hand experience (E-E-A-T) and draft clean articles without AI clichés.' },
    problem: { vi: 'Bài blog AI viết thường dài dòng, lặp từ “trong thời đại số hóa” và rớt hạng vì thiếu trải nghiệm thật.', en: 'AI blog posts sound repetitive, miss search intent and fail Google E-E-A-T checks.' },
    audience: { vi: 'Content marketer, SEOer, chủ doanh nghiệp tự xây kênh blog.', en: 'Content marketers, SEO specialists and founders growing organic traffic.' },
    prereq: { vi: 'Từ khóa chính, chân dung người đọc, 2–3 ví dụ hoặc bài học thực tế từ bạn.', en: 'Target keyword, reader persona and 2–3 real examples from your work.' },
    prompt: {
      vi: 'Từ khóa chính: {{tu_khoa}}\nNgười đọc: {{nguoi_doc}}\nTrải nghiệm / ví dụ thật của tôi: {{trai_nghiem}}\nGiọng thương hiệu: {{giong_van}}\nHãy làm theo 2 bước:\n1. Phân tích Search Intent và đề xuất Title SEO (≤ 60 ký tự), Meta Description (≤ 155 ký tự), cấu trúc H2/H3 rõ ràng.\n2. Viết bài hoàn chỉnh: mở bài đi thẳng vào vấn đề trong 3 câu, đưa ví dụ thật của tôi vào đúng chỗ, thêm bảng so sánh hoặc checklist hành động.\nCẤM dùng các cụm sáo rỗng (“trong thế giới ngày nay”, “tối ưu hóa vượt bậc”, “không thể phủ nhận”). Chỗ nào cần số liệu trích nguồn ngoài, đánh dấu [CẦN NGUỒN THẬT].',
      en: 'Target keyword: {{keyword}}\nReader: {{reader}}\nFirst-hand examples: {{experience}}\nBrand voice: {{voice}}\nDo 2 steps:\n1. Identify search intent and propose an SEO Title (≤ 60 chars), Meta Description (≤ 155 chars) and H2/H3 outline.\n2. Draft the article: 3-sentence direct intro, weave in my real examples, include a comparison table or checklist.\nBAN AI clichés (“in today’s fast-paced world”, “game-changer”). Mark external stats needed as [ADD VERIFIED SOURCE].',
    },
    example: { vi: 'Title: Cách lập kế hoạch chi tiêu 50/30/20 cho người mới đi làm (không bị bỏ giữa chừng)', en: 'Title: How to actually stick to a 50/30/20 budget on your first salary' },
    notAI: { vi: 'Không tự ý xuất bản bài viết YMYL (y tế, tài chính, pháp luật) mà chưa có chuyên gia rà soát nguồn trích dẫn.', en: 'Never publish YMYL articles (medical, financial, legal) without expert fact-checking and primary citations.' },
  },
  {
    cat: 'data', professions: ['data', 'finance', 'sme', 'office'], goals: ['data-report'],
    level: 'INTERMEDIATE', mins: 15, mode: 'PREVIEW', price: 39000, tools: ['ChatGPT', 'Claude', 'Excel'],
    title: { vi: 'Phân tích File Excel / CSV & Tìm Insight Kinh doanh Trong 3 Phút', en: 'Excel & CSV Business Insight Analyst' },
    slug: { vi: 'phan-tich-excel-tim-insight', en: 'excel-csv-insight-analyst' },
    summary: { vi: 'Hướng dẫn AI làm sạch dữ liệu, tính tỷ lệ tăng trưởng/biên lợi nhuận, phát hiện bất thường và viết tóm tắt điều hành.', en: 'Clean tabular data, compute margins and growth, spot anomalies and write an executive summary without hallucinating numbers.' },
    problem: { vi: 'Mỗi tuần nhìn file xuất từ phần mềm bán hàng hàng nghìn dòng nhưng không biết sản phẩm nào đang lỗ hoặc tụt đơn.', en: 'Staring at thousand-row CSV exports without knowing which SKUs or channels are bleeding.' },
    audience: { vi: 'Chủ shop, kế toán quản trị, nhân viên vận hành, phân tích dữ liệu.', en: 'Shop owners, finance ops, analysts and managers.' },
    prereq: { vi: 'File CSV/Excel (đã ẩn thông tin nhạy cảm nếu dùng bản miễn phí) và câu hỏi kinh doanh bạn muốn trả lời.', en: 'CSV/Excel file (anonymised if using public AI) and your business question.' },
    prompt: {
      vi: 'Dữ liệu / mô tả các cột: {{mo_ta_cot}}\nCâu hỏi kinh doanh tôi cần trả lời: {{cau_hoi}}\nHãy đóng vai Data Analyst:\n1. Kiểm tra chất lượng dữ liệu trước (dòng trùng, ô trống, đơn vị tiền/ngày tháng lệch).\n2. Viết công thức Excel/Google Sheets hoặc script Python pandas chính xác để tính: Top 20% đóng góp 80% doanh thu, xu hướng theo tuần/tháng, các dòng bất thường.\n3. Trình bày Insight theo cấu trúc: Hiện tượng (số cụ thể) → Nguyên nhân giả định (cần kiểm tra gì thêm) → 2 hành động đề xuất tuần này.\nKhông tự suy diễn con số không có trong bảng.',
      en: 'Columns / sample data: {{columns}}\nBusiness question: {{question}}\nAct as a Data Analyst:\n1. Run data-hygiene checks first (duplicates, nulls, inconsistent units/dates).\n2. Provide exact Excel formulas or a Python pandas script to compute Pareto 80/20, period trends and outliers.\n3. Report findings as: Observation (exact numbers) → Hypothesis (what to verify) → 2 actions for this week.\nNever fabricate metrics.',
    },
    example: { vi: 'Nhóm SKU phụ kiện chiếm 18% doanh thu nhưng đóng góp 42% tỷ lệ hoàn đơn ở miền Trung.', en: 'Accessory SKUs drive 18% of revenue but account for 42% of returns in the Central region.' },
    notAI: { vi: 'Không dán trực tiếp dữ liệu khách hàng cá nhân (SĐT, CCCD, địa chỉ, bảng lương) lên AI công cộng; và luôn chạy công thức Excel hoặc Python thật để kiểm chứng thay vì tin AI nhẩm tính.', en: 'Never upload PII (phone numbers, IDs, payroll) to public AI; always execute real Excel formulas or Python instead of trusting LLM mental math.' },
  },
  {
    cat: 'hr', professions: ['hr', 'sme'], goals: ['sales-ops'],
    level: 'BEGINNER', mins: 12, mode: 'PAID', price: 29000, tools: ['Claude', 'ChatGPT'],
    title: { vi: 'Lọc CV Hàng Loạt & Tạo Bộ Câu Hỏi Phỏng Vấn STAR', en: 'CV Screening Matrix & STAR Interview Kit' },
    slug: { vi: 'loc-cv-phong-van-star', en: 'cv-screening-star-interview' },
    summary: { vi: 'Chấm điểm CV khách quan theo tiêu chí JD (must-have / nice-to-have), chỉ ra điểm mơ hồ cần hỏi sâu bằng mô hình STAR.', en: 'Score CVs objectively against JD must-haves, flag vague claims and generate tailored STAR interview questions.' },
    problem: { vi: 'Đọc 50 CV liên tục dễ mệt mỏi, bỏ sót ứng viên phù hợp hoặc hỏi phỏng vấn chung chung.', en: 'Reviewing 50 CVs leads to fatigue, missed talent and generic interview questions.' },
    audience: { vi: 'HR, trưởng bộ phận, chủ doanh nghiệp nhỏ trực tiếp tuyển người.', en: 'HR specialists, hiring managers and SME founders.' },
    prereq: { vi: 'Mô tả công việc (JD) và nội dung CV (đã xóa tên/SĐT/ảnh để tránh thiên kiến).', en: 'Job description and anonymised CV text.' },
    prompt: {
      vi: 'JD vị trí: {{jd}}\nTiêu chí bắt buộc (Must-have): {{must_have}}\nNội dung CV (đã ẩn danh): {{cv}}\nHãy đánh giá:\n1. Bảng đối chiếu từng tiêu chí Must-have: Đạt / Thiếu / Chưa rõ (trích dẫn đúng câu trong CV).\n2. 3 điểm mạnh nổi bật và 3 điểm mơ hồ cần kiểm chứng.\n3. 5 câu hỏi phỏng vấn theo mô hình STAR (Situation – Task – Action – Result) nhắm đúng vào các điểm mơ hồ đó, kèm dấu hiệu trả lời tốt vs đáng lo.\nKHÔNG tự xếp hạng loại bỏ hoàn toàn ứng viên; chỉ tổng hợp bằng chứng để tôi quyết định.',
      en: 'Job description: {{jd}}\nMust-have criteria: {{must_have}}\nAnonymised CV: {{cv}}\nProvide:\n1. Criteria matrix: Met / Missing / Unclear (quoting exact evidence from the CV).\n2. 3 strengths and 3 vague claims to probe.\n3. 5 tailored STAR interview questions targeting those gaps, with strong vs red-flag answer signals.\nDo NOT auto-reject candidates; summarise evidence for my decision.',
    },
    example: { vi: 'Câu hỏi STAR: “Trong CV bạn ghi tăng trưởng 200% fanpage — bối cảnh ngân sách lúc đó thế nào và phần bạn trực tiếp làm là gì?”', en: 'STAR probe: “Your CV mentions 200% page growth — what was the ad budget and what did you personally execute?”' },
    notAI: { vi: 'Không để AI tự động từ chối hồ sơ, đánh giá ngoại hình, tuổi tác hay tính cách. Tuyển dụng là quyết định con người chịu trách nhiệm.', en: 'Never let AI auto-reject applicants or judge age, background or personality. Hiring decisions belong to humans.' },
  },
  {
    cat: 'finance', professions: ['finance', 'sme', 'sales', 'office'], goals: ['sales-ops', 'data-report'],
    level: 'INTERMEDIATE', mins: 15, mode: 'PAID', price: 49000, tools: ['Claude', 'ChatGPT'],
    title: { vi: 'Đọc & Soi Điều Khoản Rủi Ro Hợp Đồng Cho Doanh Nghiệp Nhỏ', en: 'SME Contract Risk & Red-Flag Reviewer' },
    slug: { vi: 'soi-rui-ro-hop-dong-sme', en: 'sme-contract-risk-review' },
    summary: { vi: 'Tóm tắt nghĩa vụ thanh toán, phạt vi phạm, bất khả kháng và quyền chấm dứt để biết điểm nào cần đàm phán trước khi gửi luật sư.', en: 'Highlight payment traps, penalty asymmetry, termination and IP clauses so SMEs know what to negotiate before legal sign-off.' },
    problem: { vi: 'Hợp đồng đối tác dài 15 trang toàn thuật ngữ pháp lý, doanh nghiệp nhỏ ký vội rồi mới phát hiện điều khoản bất lợi.', en: '15-page vendor contracts hide one-sided penalties that SMEs notice only after signing.' },
    audience: { vi: 'Chủ SME, kế toán, quản lý mua hàng / bán hàng B2B.', en: 'SME owners, finance leads and B2B sales/procurement managers.' },
    prereq: { vi: 'Bản nháp hợp đồng (ẩn tên/số tài khoản nếu cần) và vai trò của bạn (Bên mua hay Bên bán).', en: 'Draft contract text and your side (Buyer or Seller).' },
    prompt: {
      vi: 'Vai trò của tôi trong hợp đồng: {{vai_tro}}\nNội dung hợp đồng: {{hop_dong}}\nHãy rà soát:\n1. Tóm tắt 5 thông số cốt lõi: Giá trị, Tiến độ thanh toán, Thời hạn giao, Bảo hành, Thời hạn hợp đồng.\n2. Bảng rủi ro theo mức Cao / Trung bình / Thấp: trích dẫn đúng số điều khoản, giải thích bằng tiếng Việt đời thường bất lợi nằm ở đâu.\n3. Gợi ý câu chữ sửa lại cân bằng hơn cho 3 điều khoản rủi ro nhất.\n4. Liệt kê các điều khoản quan trọng ĐANG BỊ THIẾU (ví dụ: giới hạn trách nhiệm, bảo mật, nghiệm thu).\nLưu ý: ghi rõ đây là bước chuẩn bị sơ bộ, không thay thế tư vấn luật sư.',
      en: 'My role: {{role}}\nContract text: {{contract}}\nReview:\n1. 5 core terms: value, payment milestones, delivery, warranty, duration.\n2. Risk table (High / Medium / Low): cite exact clause numbers and explain the downside in plain language.\n3. Balanced redline wording for the top 3 risky clauses.\n4. Missing standard protections (liability cap, NDA, acceptance criteria).\nNote clearly that this is pre-review prep, not legal advice.',
    },
    example: { vi: 'Điều 7.2 (Rủi ro CAO): Bên bán chịu phạt 5%/ngày chậm giao không giới hạn trần, trong khi bên mua chậm thanh toán không bị phạt.', en: 'Clause 7.2 (HIGH risk): Seller pays uncapped 5%/day late-delivery penalty, while buyer late payment carries zero penalty.' },
    notAI: { vi: 'AI KHÔNG phải luật sư: không dùng bản rà soát của AI để tự tin ký hợp đồng giá trị lớn, bất động sản, đầu tư cổ phần hoặc tranh chấp đang diễn ra.', en: 'AI is NOT a lawyer: never rely solely on AI to sign high-value contracts, real estate, equity deals or active disputes.' },
  },
  {
    cat: 'vibe', professions: ['vibe'], goals: ['automation-code'],
    level: 'ADVANCED', mins: 30, mode: 'PAID', price: 69000, tools: ['Claude Code', 'Cursor', 'Playwright'],
    title: { vi: 'Vibe Coding Với Spec-Kit + Playwright Kiểm Thử Tự Động', en: 'Vibe Coding with Spec-Kit & Playwright E2E' },
    slug: { vi: 'vibe-coding-spec-playwright', en: 'vibe-coding-spec-playwright' },
    summary: { vi: 'Chu trình khép kín cho Claude Code / Cursor: viết đặc tả → code từng module nhỏ → tự chạy test Playwright kiểm chứng giao diện.', en: 'Closed-loop engineering workflow: spec → vertical slice implementation → automated Playwright verification before declaring done.' },
    problem: { vi: 'AI báo “xong rồi” nhưng mở trình duyệt ra thì nút bấm không chạy, vỡ layout mobile hoặc lỗi console.', en: 'AI claims “done”, yet opening the browser reveals broken buttons, mobile overflow or console errors.' },
    audience: { vi: 'Người làm vibe coding nghiêm túc, indie hacker, kỹ sư muốn tăng tốc độ ship.', en: 'Serious vibe coders, indie hackers and engineers shipping real apps.' },
    prereq: { vi: 'Dự án web (Next.js/React), mô tả tính năng cần làm và tiêu chí nghiệm thu.', en: 'Web project (Next.js/React), feature goal and acceptance criteria.' },
    prompt: {
      vi: 'Tính năng cần làm: {{tinh_nang}}\nKiến trúc dự án hiện tại: {{kien_truc}}\nHãy thực hiện chu trình 4 pha, không nhảy cóc:\n1. **Spec ngắn**: liệt kê file cần sửa, model dữ liệu, edge cases.\n2. **Implementation**: code gọn, tách domain/application/ui rõ ràng, giữ nguyên convention dự án.\n3. **Playwright E2E Test**: viết test kiểm tra luồng người dùng thật trên desktop (1280px) và mobile (390px), bắt lỗi `console.error` và HTTP >= 500.\n4. **Checklist kiểm chứng**: đưa đúng các lệnh cần chạy (`typecheck`, `lint`, `test`) và chỉ báo hoàn thành khi mọi test đều xanh.',
      en: 'Feature: {{feature}}\nCurrent architecture: {{architecture}}\nExecute 4 strict phases:\n1. **Mini-spec**: files to touch, data shape, edge cases.\n2. **Implementation**: clean code respecting project boundaries.\n3. **Playwright E2E**: verify real user flow at 1280px desktop and 390px mobile, asserting zero console errors and zero 5xx responses.\n4. **Verification**: exact commands to run (`typecheck`, `lint`, `test`) before claiming done.',
    },
    example: { vi: 'expect(consoleErrors).toEqual([]); await expect(page.getByRole("heading")).toBeVisible();', en: 'expect(consoleErrors).toEqual([]); await expect(page.getByRole("heading")).toBeVisible();' },
    notAI: { vi: 'Không tắt test hay bỏ qua typecheck chỉ để AI báo “xanh”. Các phần xác thực đăng nhập, phân quyền và webhook thanh toán bắt buộc phải đọc kỹ từng dòng diff.', en: 'Never let AI skip tests or relax assertions just to pass. Auth, RBAC and payment webhooks require line-by-line human review.' },
  },
  {
    cat: 'student', professions: ['student', 'data'], goals: ['learning-research'],
    level: 'BEGINNER', mins: 15, mode: 'FREE', price: 0, tools: ['NotebookLM', 'Claude', 'Perplexity'],
    title: { vi: 'Nghiên cứu Tài liệu Học thuật & Tổng hợp Trích dẫn Không Ảo giác', en: 'Zero-Hallucination Academic Research Synthesis' },
    slug: { vi: 'nghien-cuu-tai-lieu-chuan-nguon', en: 'grounded-research-synthesis' },
    summary: { vi: 'Tổng hợp nhiều bài báo/PDF thành ma trận luận điểm, bắt buộc gắn trích dẫn [Nguồn X, trang Y] để không bao giờ bịa tài liệu tham khảo.', en: 'Synthesise multiple papers into a claim matrix with mandatory [Source X, page Y] citations so AI never invents references.' },
    problem: { vi: 'Nhờ AI viết tổng quan tài liệu (Literature Review) hay bị tự chế tên tác giả, năm xuất bản và DOI giả.', en: 'Asking AI for a literature review often produces fabricated authors, years and DOIs.' },
    audience: { vi: 'Sinh viên làm khóa luận, học viên cao học, người viết báo cáo nghiên cứu.', en: 'Students writing theses, grad researchers and policy analysts.' },
    prereq: { vi: '2–5 đoạn trích hoặc file PDF bài báo thật bạn đã tải về.', en: '2–5 real paper excerpts or uploaded PDFs.' },
    prompt: {
      vi: 'Các nguồn tài liệu tôi cung cấp:\n{{tai_lieu}}\nChủ đề nghiên cứu: {{chu_de}}\nQuy tắc TUYỆT ĐỐI:\n- Chỉ dùng thông tin nằm trong tài liệu tôi cung cấp. Nếu không có trong nguồn, ghi “[KHÔNG CÓ TRONG NGUỒN]”.\n- Mọi nhận định phải kèm trích dẫn đúng dạng `[Tên nguồn / tác giả, mục/trang]`.\nHãy tạo:\n1. Ma trận so sánh các nguồn: Tác giả/Nguồn | Phương pháp | Phát hiện chính | Hạn chế.\n2. Tổng hợp 3 điểm đồng thuận và 2 điểm tranh luận giữa các nguồn.\n3. Gợi ý 2 khoảng trống nghiên cứu (research gap) đáng khai thác tiếp.',
      en: 'Provided sources:\n{{sources}}\nResearch topic: {{topic}}\nSTRICT RULES:\n- Use ONLY facts inside the provided sources. If absent, state “[NOT IN PROVIDED SOURCES]”.\n- Attach `[Source name, section/page]` to every single claim.\nDeliver:\n1. Synthesis matrix: Source | Method | Key finding | Limitation.\n2. 3 points of consensus and 2 points of disagreement.\n3. 2 actionable research gaps.',
    },
    example: { vi: '• Tỷ lệ duy trì thói quen tăng khi phản hồi tức thì [Nguyen 2024, tr. 14], nhưng giảm sau tuần thứ 6 [Tran 2025, mục 3.2].', en: '• Habit retention rises with immediate feedback [Nguyen 2024, p. 14] yet drops after week 6 [Tran 2025, sec. 3.2].' },
    notAI: { vi: 'Không bao giờ dùng ChatGPT/Claude không kèm nguồn để hỏi “liệt kê 10 bài báo khoa học về…”: tỷ lệ bịa tên bài và DOI rất cao. Luôn tìm bài thật trên Google Scholar trước rồi mới đưa vào AI tổng hợp.', en: 'Never ask a standalone LLM to “list 10 academic papers on…” — citation fabrication is rampant. Gather real PDFs via Google Scholar first, then synthesise.' },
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
  {
    kind: 'REPO', repo: 'https://github.com/anthropics/skills', license: 'MIT', price: 249000,
    vi: { title: 'Bộ Skill Thiết kế UI Có Gu (Frontend Design + UI-UX Pro Max Pack)', slug: 'bo-skill-frontend-design-ui-ux', description: 'Gói skill chuẩn hóa từ anthropics/skills & nextlevelbuilder/ui-ux-pro-max-skill (MIT): bộ token màu, checklist chống “AI slop”, rule cho Claude Code & Cursor.', setupGuide: '1. Tham khảo repo gốc anthropics/skills & nextlevelbuilder/ui-ux-pro-max-skill (MIT).\n2. Chép thư mục .claude/skills/frontend-design vào repo.\n3. Chạy lệnh /frontend-design kèm mô tả trang của bạn.' },
    en: { title: 'Taste-Driven UI Skill Pack (Frontend Design + UI-UX Pro Max)', slug: 'frontend-design-ui-ux-pack', description: 'Curated from anthropics/skills & nextlevelbuilder/ui-ux-pro-max-skill (MIT): design tokens, anti-slop checklists and Claude Code / Cursor rules.', setupGuide: '1. Credit upstream repos anthropics/skills & nextlevelbuilder/ui-ux-pro-max-skill (MIT).\n2. Copy .claude/skills/frontend-design into your workspace.\n3. Invoke /frontend-design with your product brief.' },
  },
  {
    kind: 'REPO', repo: 'https://github.com/remotion-dev/skills', license: 'MIT', price: 299000,
    vi: { title: 'Bộ khởi động Video Motion bằng Claude Code + Remotion', slug: 'bo-khoi-dong-claude-remotion', description: 'Dựa trên remotion-dev/skills (MIT): sẵn 4 template video dọc 9:16 và ngang 16:9, component phụ đề động, biểu đồ nhảy số và lệnh render hàng loạt.', setupGuide: '1. Tham khảo repo gốc remotion-dev/skills (MIT).\n2. Chạy `npm install` trong thư mục starter.\n3. Mở Claude Code kèm skill Remotion, sửa storyboard.json.\n4. Chạy `npx remotion render` để xuất MP4.' },
    en: { title: 'Claude Code + Remotion Video Starter Pack', slug: 'claude-remotion-video-starter', description: 'Built on remotion-dev/skills (MIT): 4 ready-to-render 9:16 & 16:9 TSX templates, kinetic captions, animated KPI charts and batch render scripts.', setupGuide: '1. Credit upstream repo remotion-dev/skills (MIT).\n2. Run `npm install` in the starter folder.\n3. Open Claude Code with the Remotion skill and edit storyboard.json.\n4. Run `npx remotion render` to export MP4.' },
  },
];

type PostSeed = {
  cat: string;
  goal: string;
  relatedSkillSlug: string;
  readingMin: number;
  isFeatured: boolean;
  tags: string[];
  publishedAt: Date;
  vi: { title: string; slug: string; excerpt: string; content: string; metaTitle?: string; metaDesc?: string };
  en: { title: string; slug: string; excerpt: string; content: string; metaTitle?: string; metaDesc?: string };
};

const POSTS: PostSeed[] = [
  {
    cat: 'video',
    goal: 'video-motion',
    relatedSkillSlug: 'render-video-claude-remotion',
    readingMin: 7,
    isFeatured: true,
    tags: ['Claude Code', 'Remotion', 'Video Motion', 'Vibe Coding'],
    publishedAt: new Date('2026-11-24T09:00:00Z'),
    vi: {
      title: 'Dùng Claude Code + Remotion render video bằng code: xu hướng đang viral trên TikTok',
      slug: 'dung-claude-code-remotion-render-video',
      excerpt: 'Vì sao dân làm sản phẩm và creator công nghệ chuyển từ kéo timeline sang viết React TSX với Remotion + Claude Code để xuất video 60fps sắc nét?',
      metaTitle: 'Dùng Claude Code + Remotion render video bằng code',
      metaDesc: 'Hướng dẫn tư duy và quy trình render video motion 60fps bằng Claude Code kết hợp Remotion (remotion-dev/skills).',
      content: `## Video tạo bằng AI thường bị lỗi chữ — còn video viết bằng code thì sắc nét từng pixel

Nếu bạn từng thử các công cụ AI tạo video từ text để làm clip giới thiệu sản phẩm, hẳn bạn đã gặp cảnh: giao diện app bị méo, con số doanh thu nhảy loạn xạ, chữ tiếng Việt mất dấu.

Đó là lý do làn sóng **Claude Code + Remotion** bùng nổ. Thay vì bắt mô hình sinh ảnh “vẽ” từng khung hình một cách ngẫu nhiên, bạn để AI viết mã **React + TypeScript** mô tả chính xác vị trí chữ, biểu đồ, hiệu ứng lò xo (\`spring()\`) và thời gian xuất hiện từng cảnh.

### Quy trình 3 bước từ ý tưởng đến file MP4

1. **Chốt kịch bản dạng JSON (\`storyboard.json\`)**: chia video 30 giây thành 4–5 cảnh rõ số frame (\`30fps × số giây\`).
2. **Để Claude Code dựng Composition TSX** theo chuẩn \`remotion-dev/skills\`: dùng \`<Sequence>\`, \`useCurrentFrame()\`, và \`interpolate()\` đã clamp giá trị để chuyển động mượt mà không giật.
3. **Xem thử và xuất file**: preview ngay trên trình duyệt rồi render ra MP4 bằng một dòng lệnh.

\`\`\`tsx
const frame = useCurrentFrame();
const { fps } = useVideoConfig();
const rise = spring({ frame, fps, config: { damping: 16 } });
\`\`\`

\`\`\`bash
npx remotion studio
npx remotion render src/index.ts LaunchReel out/launch.mp4 --codec=h264
\`\`\`

### Khi nào KHÔNG nên dùng Remotion?

> Remotion không thay thế máy quay hay CapCut cho video vlog quay người thật nói chuyện. Nó chỉ phát huy sức mạnh tuyệt đối với **motion typography, biểu đồ số liệu, demo giao diện phần mềm** và những chuỗi video cần render hàng loạt từ dữ liệu (ví dụ mỗi ngày 1 bản tin số liệu tự động).

Nếu bạn muốn bắt đầu ngay mà không phải mò mẫm cấu trúc frame từ đầu, hãy xem bộ skill **Render Video Motion bằng Claude Code + Remotion** bên dưới.`,
    },
    en: {
      title: 'Rendering motion videos with Claude Code + Remotion: why coding videos went viral',
      slug: 'claude-code-remotion-video-rendering',
      excerpt: 'Why product builders and tech creators are swapping manual timeline keyframes for React TSX compositions powered by Claude Code and Remotion.',
      metaTitle: 'Claude Code + Remotion: Render Motion Videos with Code',
      metaDesc: 'Learn the 3-step storyboard-to-MP4 workflow using Claude Code and remotion-dev/skills for pixel-sharp motion graphics.',
      content: `## Generative video garbles text — code-driven video stays razor sharp

If you have tried text-to-video generators for SaaS launches or data reels, you have seen the classic failure mode: warped UI screenshots, hallucinated numbers and broken typography.

That is why **Claude Code + Remotion** took off. Instead of asking a diffusion model to guess every pixel, you have AI author deterministic **React + TypeScript** components where every chart bar, spring bounce and caption timestamp is explicit.

### The 3-step storyboard-to-MP4 workflow

1. **Author a structured \`storyboard.json\`**: break a 30-second reel into scenes with exact \`startFrame\` and \`durationInFrames\`.
2. **Generate a TSX composition** following \`remotion-dev/skills\` rules: use \`<Sequence>\`, \`useCurrentFrame()\`, and clamped \`interpolate()\` with \`spring()\`.
3. **Preview & render**: inspect frame-by-frame in the browser and export H.264 MP4 from the CLI.

\`\`\`tsx
const frame = useCurrentFrame();
const { fps } = useVideoConfig();
const rise = spring({ frame, fps, config: { damping: 16 } });
\`\`\`

\`\`\`bash
npx remotion studio
npx remotion render src/index.ts LaunchReel out/launch.mp4 --codec=h264
\`\`\`

### When NOT to use Remotion

> Do not use Remotion for talking-head vlogs or lifestyle clips — a phone camera and CapCut are 10x faster. Remotion wins on **kinetic typography, animated KPI charts, UI walkthroughs** and automated data-driven video batches.`,
    },
  },
  {
    cat: 'design',
    goal: 'design-ui',
    relatedSkillSlug: 'thiet-ke-giao-dien-co-gu',
    readingMin: 6,
    isFeatured: false,
    tags: ['UI/UX', 'Frontend Design', 'Anti-Slop', 'Tailwind CSS'],
    publishedAt: new Date('2026-11-21T09:00:00Z'),
    vi: {
      title: 'Tại sao web AI làm hay bị “nhựa” và cách dùng skill Frontend Design / UI-UX Pro Max để có gu hơn',
      slug: 'vi-sao-web-ai-bi-nhua-frontend-design',
      excerpt: 'Nhìn phát biết ngay web AI tự gen: tím-xanh đại trà, 3 card giống hệt nhau, font mờ nhạt. Đây là cách các skill frontend-design khắc phục tận gốc.',
      metaTitle: 'Chống “AI Slop”: Dùng skill Frontend Design để web có gu hơn',
      metaDesc: 'Giải mã vì sao giao diện AI tạo hay bị nhựa và cách áp dụng nguyên tắc từ anthropics/skills@frontend-design và ui-ux-pro-max.',
      content: `## Căn bệnh “AI Slop” trên các trang web vibe coding

Bạn chỉ cần gõ một câu prompt chung chung kiểu “làm cho tôi landing page SaaS hiện đại”, 9 trên 10 lần AI sẽ trả về đúng một khuôn mẫu:
- Nền trắng hoặc đen kịt kèm dải gradient tím-xanh neon ở giữa.
- Hero căn giữa, bên dưới là đúng 3 thẻ card bo tròn đều tăm tắp, mỗi thẻ một icon vòng tròn phát sáng.
- Font mặc định thiếu tương phản giữa tiêu đề lớn và chữ mô tả.

Người làm sản phẩm gọi vui đó là **giao diện “nhựa” (AI slop)** — nhìn thoáng qua có vẻ bóng bẩy nhưng khách hàng không nhớ gì và thiếu hẳn độ tin cậy của một thương hiệu thật.

### Cách skill \`frontend-design\` & \`ui-ux-pro-max\` ép AI có gu

Điểm mấu chốt là **không cho AI viết HTML/CSS ngay lập tức**. Trước khi chạm vào một dòng Tailwind nào, skill bắt AI phải trả lời 4 quyết định thiết kế:

1. **Tuyên ngôn thẩm mỹ (Aesthetic Direction)**: chọn rõ một trường phái — ví dụ *Editorial Swiss*, *Dark Precision Instrument*, hay *Warm Paper*.
2. **Cặp font có chủ đích**: kết hợp Display font có cá tính + Body font dễ đọc + Mono font cho số liệu/mã, kèm thang tỷ lệ kích thước rõ ràng.
3. **Bảng màu 60-30-10**: 60% nền thở được, 30% bề mặt phân lớp, chỉ giữ đúng **1 màu nhấn** cho nút hành động chính.
4. **Bố cục bất đối xứng có nhịp điệu**: không nhồi mọi thứ vào lưới 3 cột đều nhau; tạo khoảng nghỉ để mắt người đọc dẫn thẳng tới CTA.

\`\`\`text
Direction: Warm Editorial Paper (#F6F3EC)
Surface:   #FFFFFF with 1px hairline border (#E5DFD3)
Accent:    Vermilion (#D94E28) — CTA only
Type:      Fraunces (Display) + Plus Jakarta Sans (Body)
\`\`\`

### Lưu ý khi áp dụng vào dự án thật

> Đừng thay đổi toàn bộ giao diện cũ trong một lần prompt. Hãy áp dụng trước cho trang chủ hoặc một component quan trọng, rồi tự mở xem trên cả màn hình máy tính lẫn điện thoại thật.`,
    },
    en: {
      title: 'Why AI websites look “plastic” — and how Frontend Design & UI-UX Pro Max skills fix taste',
      slug: 'why-ai-websites-look-plastic-frontend-design',
      excerpt: 'Generic purple gradients, symmetrical 3-card grids and timid typography scream “AI-generated”. Here is how structured design skills restore real visual taste.',
      metaTitle: 'Fixing AI Slop with Frontend Design & UI-UX Pro Max Skills',
      metaDesc: 'Why AI-generated UI looks generic and how forcing an aesthetic direction, font pairing and 60-30-10 palette transforms your web pages.',
      content: `## Spot the “AI Slop” pattern in 2 seconds

Ask an LLM to “build a modern SaaS landing page” without constraints and 9 times out of 10 you get the same template:
- Centred hero over a generic purple-indigo glow.
- Exactly 3 identical rounded cards with glowing circular icons.
- Weak typographic hierarchy where headings barely separate from body text.

### How \`frontend-design\` & \`ui-ux-pro-max\` fix it

The secret is forcing the model to make **4 explicit design decisions before writing a single line of CSS**:

1. **Commit to one Aesthetic Direction**: e.g. *Editorial Swiss Print*, *Dark Precision Instrument*, or *Warm Paper*.
2. **Intentional font pairing**: a distinct Display face, a crisp Body face, and a Mono face for metrics or code.
3. **Strict 60-30-10 colour hierarchy**: 60% calm background, 30% layered surfaces, and **one sharp accent** reserved for primary actions.
4. **Deliberate rhythm**: break monotonous 3-column symmetry and give sections room to breathe.

\`\`\`text
Direction: Warm Editorial Paper (#F6F3EC)
Surface:   #FFFFFF with 1px hairline border (#E5DFD3)
Accent:    Vermilion (#D94E28) — CTA only
Type:      Fraunces (Display) + Plus Jakarta Sans (Body)
\`\`\`

### Keep humans in the loop

> Never overhaul an entire production design system in one blind prompt. Test the direction on one page first and inspect contrast and spacing on real mobile and desktop screens.`,
    },
  },
  {
    cat: 'office',
    goal: 'slide-ppt',
    relatedSkillSlug: 'tao-slide-powerpoint-chuyen-nghiep',
    readingMin: 5,
    isFeatured: false,
    tags: ['PowerPoint', 'Pitch Deck', 'SCQA', 'python-pptx'],
    publishedAt: new Date('2026-11-18T09:00:00Z'),
    vi: {
      title: 'Làm PowerPoint bằng AI sao cho không giống văn mẫu: công thức 10 slide thuyết phục sếp & khách hàng',
      slug: 'lam-powerpoint-bang-ai-khong-giong-van-mau',
      excerpt: 'Đừng bắt AI “viết 10 slide về dự án X”. Hãy ép tiêu đề dạng Insight, giới hạn 35 chữ/slide và xuất thẳng file .pptx bằng python-pptx.',
      metaTitle: 'Làm PowerPoint bằng AI không giống văn mẫu: Công thức 10 slide',
      metaDesc: 'Bí quyết dùng AI làm PowerPoint chuyên nghiệp theo cấu trúc SCQA, tiêu đề Insight và xuất file .pptx thật.',
      content: `## Sai lầm lớn nhất khi nhờ AI làm slide

Phần lớn mọi người gõ: *“Hãy tạo bài thuyết trình 10 slide về kế hoạch quý 4”*. Kết quả nhận được là 10 slide với những tiêu đề vô thưởng vô phạt như:
- Slide 1: Giới thiệu
- Slide 2: Tổng quan thị trường
- Slide 3: Giải pháp của chúng tôi
- Slide 4: Kết luận

Khi sếp hoặc khách hàng nhìn thấy những tiêu đề đó, họ phải đọc hết cả đống gạch đầu dòng bên dưới mới hiểu bạn định nói gì.

### Công thức 3 nguyên tắc để slide AI làm trông như tư vấn chuyên nghiệp

1. **Tiêu đề là Kết luận (Action Title)**: mỗi tiêu đề slide phải trả lời được câu hỏi “Vậy thì sao?” trong tối đa 12 chữ. Ví dụ thay vì “Tình hình vận hành”, hãy viết: *“Đối soát thủ công đang tốn 14 giờ/tuần và gây sai lệch 3% đơn”*.
2. **Tối đa 35 chữ trên mỗi slide**: đẩy phần giải thích dài xuống *Speaker Notes*. Trên mặt slide chỉ giữ số lớn, biểu đồ hoặc tối đa 3 gạch đầu dòng ngắn.
3. **Mạch kể chuyện SCQA**: Situation (Bối cảnh) → Complication (Vấn đề nghẽn) → Question (Câu hỏi cốt lõi) → Answer (Đề xuất & lộ trình 2 tuần).

\`\`\`python
# Xuất thẳng file PowerPoint thật từ dàn ý đã chốt
from pptx import Presentation
prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
\`\`\`

### Quy tắc kiểm chứng cuối cùng

> Không bao giờ để AI tự điền số liệu doanh thu, tỷ lệ chuyển đổi hay tên đối thủ vào slide. Nếu chưa có số thật, hãy bắt AI đánh dấu \`[ĐIỀN SỐ LIỆU]\` để bạn tự đối chiếu với file Excel gốc.`,
    },
    en: {
      title: 'Making AI PowerPoint decks that do not read like templates: the 10-slide persuasive formula',
      slug: 'ai-powerpoint-without-template-slop',
      excerpt: 'Stop asking AI to “make 10 slides about Q4”. Enforce insight-first headlines, a 35-word slide cap and export a real .pptx file with python-pptx.',
      metaTitle: 'AI PowerPoint Without Template Slop: The 10-Slide Formula',
      metaDesc: 'Build executive-ready PowerPoint decks with AI using SCQA storytelling, insight titles and automated python-pptx generation.',
      content: `## Why most AI slide decks fall flat

Ask an AI for “a 10-slide Q4 plan” and you get generic headers like *Introduction*, *Market Overview*, *Our Solution* and *Conclusion* — forcing your boss or client to read dense bullets just to find the point.

### 3 rules for persuasive AI-assisted decks

1. **Action / Insight Titles**: every slide headline must state the takeaway in 12 words or fewer. Replace “Operations Update” with *“Manual reconciliation costs 14 ops hours/week and 3% order errors”*.
2. **35-word ceiling per slide**: move detailed narration into *Speaker Notes* and keep the slide canvas clean for one chart or three punchy metrics.
3. **SCQA Narrative Arc**: Situation → Complication → Core Question → Answer & 2-week execution plan.

\`\`\`python
from pptx import Presentation
from pptx.util import Inches
prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
\`\`\`

### Verify every metric

> Never allow AI to invent revenue, market share or competitor claims. Require \`[INSERT METRIC]\` placeholders whenever exact numbers were not in your prompt.`,
    },
  },
  {
    cat: 'sme',
    goal: 'sales-ops',
    relatedSkillSlug: 'viec-nao-nen-dua-ai-vao',
    readingMin: 5,
    isFeatured: false,
    tags: ['Anti-FOMO', 'Use AI Wisely', 'SME', 'Quản trị rủi ro'],
    publishedAt: new Date('2026-11-14T09:00:00Z'),
    vi: {
      title: '6 việc KHÔNG nên giao cho AI (dù AI làm rất nhanh)',
      slug: '6-viec-khong-nen-giao-cho-ai',
      excerpt: 'Triết lý của Wyskil là “Hiểu AI đúng, dùng AI đúng việc”: đôi khi từ chối dùng AI mới là quyết định tiết kiệm thời gian và tiền bạc nhất.',
      metaTitle: '6 việc KHÔNG nên giao cho AI (dù AI làm rất nhanh)',
      metaDesc: 'Checklist chống FOMO từ Wyskil: nhận diện 6 tình huống rủi ro cao hoặc kém hiệu quả khi đưa AI vào công việc và học tập.',
      content: `## Dùng AI giỏi không phải là việc gì cũng mở AI

Trên mạng đầy rẫy lời khuyên kiểu “tự động hóa 100% công việc với AI”. Nhưng khi bước vào vận hành doanh nghiệp thật hay học tập nghiêm túc, có những việc AI làm rất nhanh — nhưng cái giá để sửa sai lại đắt hơn tự làm gấp nhiều lần.

### 6 tình huống nên dừng lại trước khi dán vào AI

1. **Dữ liệu nhạy cảm & bí mật kinh doanh**: bảng lương nhân viên, số CCCD/SĐT khách hàng, hợp đồng chưa công bố, mã nguồn chứa API key. Đừng dán vào các tài khoản AI miễn phí dùng dữ liệu để huấn luyện.
2. **Quyết định khó đảo ngược**: sa thải nhân sự, duyệt giải ngân lớn, ký hợp đồng bất động sản hoặc tranh chấp pháp lý. AI chỉ nên tóm tắt dữ liệu đầu vào, không được thay bạn chịu trách nhiệm.
3. **Nội dung cần trích dẫn nguồn chính xác tuyệt đối**: luận văn, quy định thuế mới nhất, liều lượng y tế. Mô hình ngôn ngữ dự đoán xác suất từ tiếp theo chứ không tra cứu chân lý — nó có thể bịa số văn bản luật rất tự tin.
4. **Tính toán tài chính / bảng số liệu bằng “mồm” LLM**: đừng hỏi chatbox cộng trừ hàng trăm dòng hóa đơn. Hãy bắt AI viết **công thức Excel hoặc code Python** rồi chạy kiểm tra trên máy.
5. **Lời xin lỗi, cảm ơn hoặc chia sẻ cảm xúc cá nhân**: một tin nhắn do AI soạn dài 3 đoạn văn bóng bẩy thường khiến người thân hay đối tác lâu năm cảm thấy xa cách ngay lập tức.
6. **Việc lặp lại thấp và tự làm chỉ mất 1 phút**: viết một câu trả lời đơn giản cho đồng nghiệp hay chỉnh 1 dòng văn bản — mở trình duyệt, viết prompt giải thích bối cảnh còn lâu hơn tự gõ.

### Công cụ kiểm tra nhanh trong 60 giây

> Mỗi skill trên Wyskil đều có mục **“Khi nào KHÔNG nên dùng AI”**. Nếu bạn đang phân vân một quy trình trong công ty có nên đầu tư AI hay không, hãy thử ngay công cụ miễn phí **Có cần AI không?** hoặc skill **Việc nào trong công ty nên đưa AI vào?** bên dưới.`,
    },
    en: {
      title: '6 tasks you should NOT hand over to AI (even when AI does them fast)',
      slug: '6-tasks-not-to-give-ai',
      excerpt: 'Wyskil is built on “Use AI wisely”: knowing when NOT to use AI saves more money and reputation than automating everything blindly.',
      metaTitle: '6 Tasks You Should NOT Hand Over to AI',
      metaDesc: 'An anti-FOMO checklist from Wyskil: 6 high-risk or low-ROI situations where human judgment beats AI speed.',
      content: `## Using AI wisely means knowing where to stop

Social feeds love promising “100% AI automation”. In real businesses and serious study, plenty of tasks look fast in an AI demo — yet cost far more to clean up when they go wrong.

### 6 situations to keep human-led

1. **Confidential & personal data**: payroll sheets, customer phone numbers/IDs, unsigned contracts or API secrets. Never paste them into unapproved public AI tiers.
2. **Irreversible high-stakes calls**: firing decisions, major payouts, legal settlements or property contracts. Let AI summarise inputs, never own the decision.
3. **Exact legal, medical or academic citations**: LLMs predict probable tokens, not verified facts — they can fabricate statute numbers and DOIs with total confidence.
4. **LLM mental math on spreadsheets**: never ask chat to sum hundreds of rows in prose. Ask it to output **real Excel formulas or Python code** and execute them deterministically.
5. **Personal apologies and relationship moments**: polished 3-paragraph AI prose feels hollow to close clients, friends and teammates.
6. **One-off 60-second tasks**: writing prompt context takes longer than just typing the two-line reply yourself.

### Test your own task in 60 seconds

> Every Wyskil skill ships with a **“When NOT to use AI”** warning. Not sure whether a workflow is worth automating? Run our free **Do I need AI?** checker or grab the **Which business tasks should use AI?** skill below.`,
    },
  },
];

async function main() {
  const { db, close } = await connect();
  console.log('→ Xóa dữ liệu cũ…');
  await db.delete(s.postTranslations);
  await db.delete(s.posts);
  await db.delete(s.driveGrants);
  await db.delete(s.entitlements);
  await db.delete(s.payments);
  await db.delete(s.webhookEvents);
  await db.delete(s.orderItems);
  await db.delete(s.orders);
  await db.delete(s.couponRedemptions);
  await db.delete(s.coupons);
  await db.delete(s.sentNotifications);
  await db.delete(s.packageItems);
  await db.delete(s.productTranslations);
  await db.delete(s.products);
  await db.delete(s.lessonProgress);
  await db.delete(s.lessonTranslations);
  await db.delete(s.lessons);
  await db.delete(s.courseSkills);
  await db.delete(s.courseTranslations);
  await db.delete(s.courses);
  await db.delete(s.skillTranslations);
  await db.delete(s.skills);
  await db.delete(s.resourceTranslations);
  await db.delete(s.resources);
  await db.delete(s.categoryTranslations);
  await db.delete(s.categories);
  await db.delete(s.auditLogs);
  await db.delete(s.toolUsages);
  await db.delete(s.consents);
  await db.delete(s.sessions);
  await db.delete(s.subscribers);
  await db.delete(s.users);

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
      categoryId: catId[k.cat],
      level: k.level,
      estMinutes: k.mins,
      accessMode: k.mode,
      isProLibrary: k.mode !== 'FREE',
      aiTools: k.tools,
      professions: k.professions,
      goals: k.goals,
      status: 'PUBLISHED',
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
  const [adminUser] = await db.insert(s.users).values({ email: adminEmail, name: 'Admin Wyskil', role: 'ADMIN', passwordHash: await bcrypt.hash(adminPass, 12) }).returning();
  await db.insert(s.users).values({ email: 'hocvien@wyskil.com', name: 'Học viên Demo', role: 'MEMBER', passwordHash: await bcrypt.hash('hocvien-123', 12) });

  // Bài viết Blog song ngữ
  for (const p of POSTS) {
    const [row] = await db.insert(s.posts).values({
      authorId: adminUser.id,
      categoryId: catId[p.cat],
      goal: p.goal,
      tags: p.tags,
      readingMin: p.readingMin,
      isFeatured: p.isFeatured,
      relatedSkillId: skillIdBySlug[p.relatedSkillSlug] ?? null,
      status: 'PUBLISHED',
      publishedAt: p.publishedAt,
    }).returning();
    for (const loc of ['vi', 'en'] as const) {
      await db.insert(s.postTranslations).values({
        postId: row.id,
        locale: loc,
        title: p[loc].title,
        slug: p[loc].slug,
        excerpt: p[loc].excerpt,
        content: p[loc].content,
        metaTitle: p[loc].metaTitle ?? null,
        metaDesc: p[loc].metaDesc ?? null,
      });
    }
  }

  await close();
  console.log(`✓ Nạp xong: ${CATEGORIES.length} ngành, ${SKILLS.length} skill, ${COURSES.length} khóa, ${RESOURCES.length} tài nguyên, ${POSTS.length} bài blog, ${combos.length} combo, 3 gói Pro, mã SINHVIEN20`);
  console.log(`✓ Admin: ${adminEmail} / ${adminPass}  (đổi mật khẩu ngay)`);
  console.log('✓ Học viên demo: hocvien@wyskil.com / hocvien-123');
}

main().catch((e) => { console.error(e); process.exit(1); });
