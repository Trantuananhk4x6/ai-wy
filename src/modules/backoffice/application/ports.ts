import type { Role } from '@/modules/identity/domain/user';
import type { OrderStatus } from '@/modules/commerce/domain/order';

export interface Actor { id: string; email: string; role: Role }

export interface DashboardStats { revenue1: number; revenue7: number; revenue30: number; pendingOrders: number; unmatchedPayments: number; users: number; subscribers: number; topSellers: { name: string; n: number }[] }
export interface AdminOrderRow { id: string; code: string; email: string; status: OrderStatus; totalVnd: number; paidVnd: number; createdAt: Date; note: string | null }
export interface UnmatchedPayment { id: string; amountVnd: number; code: string | null; matchNote: string | null; content: string | null; transactionDate: string | null; matchStatus: string; orderId: string | null }
export interface SkillAdminRow { id: string; titleVi: string | null; locales: string[]; accessMode: string; status: string; copies: number; price: number | null }
export interface SkillTextInput { title: string; slug: string; summary: string; problem: string; audience: string; prerequisites: string; promptBody: string; exampleOutput: string; whenNotToUseAI: string; metaTitle: string | null; metaDesc: string | null }
export interface SkillInput {
  id?: string; categoryId: string | null; level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'; estMinutes: number; accessMode: 'FREE' | 'PREVIEW' | 'PAID';
  isProLibrary: boolean; aiTools: string[]; status: 'DRAFT' | 'REVIEW' | 'PUBLISHED' | 'ARCHIVED'; videoId: string | null; teaserId: string | null;
  priceVnd: number; texts: Partial<Record<'vi' | 'en', SkillTextInput>>;
}

export interface BackofficeRepository {
  stats(): Promise<DashboardStats>;
  orders(status?: OrderStatus): Promise<AdminOrderRow[]>;
  skills(): Promise<SkillAdminRow[]>;
  skillForEdit(id: string): Promise<(Omit<SkillInput, 'texts'> & { texts: Partial<Record<'vi' | 'en', SkillTextInput>> }) | null>;
  categories(): Promise<{ id: string; name: string }[]>;
  saveSkill(input: SkillInput): Promise<string>;
  audit(actorId: string, action: string, entity: string, entityId: string, data?: unknown): Promise<void>;
}

/** Ghi trong một transaction: đơn + cấp quyền + giao dịch */
export interface AdminTxRepos {
  findOrderById(id: string): Promise<{ id: string; code: string; totalVnd: number; paidVnd: number; status: OrderStatus } | null>;
  findOrderByCode(code: string): Promise<{ id: string; code: string; totalVnd: number; paidVnd: number; status: OrderStatus } | null>;
  fulfill(orderId: string, paidVnd: number): Promise<boolean>;
  setPartial(orderId: string, paidVnd: number): Promise<void>;
  setNote(orderId: string, note: string): Promise<void>;
  findPayment(id: string): Promise<UnmatchedPayment | null>;
  resolvePayment(id: string, input: { orderId?: string; note: string }): Promise<void>;
}
export type AdminUow = <T>(fn: (r: AdminTxRepos) => Promise<T>) => Promise<T>;
export interface PaymentQueries { listUnmatched(limit: number): Promise<UnmatchedPayment[]> }
