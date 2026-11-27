import type { Role } from '@/modules/identity/domain/user';

// Ma trận phân quyền quản trị – SRS mục 8.4
export type Permission = 'content.edit' | 'content.publish' | 'pricing.edit' | 'orders.view' | 'orders.confirm' | 'orders.refund' | 'orders.b2b' | 'payments.assign' | 'revenue.view' | 'audit.view';

const MATRIX: Record<Role, Permission[]> = {
  // 'orders.b2b' = tạo đơn mua ghế cho doanh nghiệp kèm thông tin hóa đơn (UC-18). Chỉ ADMIN:
  // đơn này do đội kinh doanh báo giá, không phải việc CSKH xử lý hằng ngày.
  ADMIN: ['content.edit', 'content.publish', 'pricing.edit', 'orders.view', 'orders.confirm', 'orders.refund', 'orders.b2b', 'payments.assign', 'revenue.view', 'audit.view'],
  EDITOR: ['content.edit'],
  SUPPORT: ['orders.view', 'orders.confirm', 'payments.assign'],
  MEMBER: [],
};

export const can = (role: Role, p: Permission) => MATRIX[role].includes(p);
