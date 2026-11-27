// Kiểu khai báo lại tại domain để không phụ thuộc schema;
// infrastructure kiểm tra khớp với CHALLENGE_* trong @/shared/db/schema (lệch là lỗi biên dịch).
export type EnrollmentStatus = 'ENROLLED' | 'COMPLETED' | 'FAILED' | 'WITHDRAWN';
export type SubmissionKind = 'TEXT' | 'LINK' | 'IMAGE';
export type SubmissionStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'LATE';
