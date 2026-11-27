import type { Role } from '@/modules/identity/domain/user';

// Ma trận phân quyền quản trị – SRS mục 8.4
export type Permission = 'content.edit' | 'content.publish' | 'pricing.edit' | 'orders.view' | 'orders.confirm' | 'orders.refund' | 'payments.assign' | 'revenue.view' | 'audit.view';

const MATRIX: Record<Role, Permission[]> = {
  ADMIN: ['content.edit', 'content.publish', 'pricing.edit', 'orders.view', 'orders.confirm', 'orders.refund', 'payments.assign', 'revenue.view', 'audit.view'],
  EDITOR: ['content.edit'],
  SUPPORT: ['orders.view', 'orders.confirm', 'payments.assign'],
  MEMBER: [],
};

export const can = (role: Role, p: Permission) => MATRIX[role].includes(p);
