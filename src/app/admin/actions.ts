'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { getDb, schema as S, type DB } from '@/db';
import { requireRole } from './guard';
import { markPaid } from '@/lib/orders';
import { slugify } from '@/lib/format';

async function audit(actorId: string, action: string, entity: string, entityId: string, data?: unknown) {
  const db = await getDb();
  await db.insert(S.auditLogs).values({ actorId, action, entity, entityId, data: data as object });
}

/** Duyệt tay: xác nhận đã nhận tiền cho một đơn (UC-11). Bắt buộc ghi chú. */
export async function confirmOrderAction(form: FormData) {
  const user = await requireRole('ADMIN', 'SUPPORT');
  const orderId = String(form.get('orderId'));
  const note = String(form.get('note') || '').trim();
  if (note.length < 3) return;
  const db = await getDb();
  const [order] = await db.select().from(S.orders).where(eq(S.orders.id, orderId));
  if (!order) return;
  await db.transaction(async (tx) => {
    const ok = await markPaid(tx as unknown as DB, orderId, order.totalVnd);
    if (ok) await tx.update(S.orders).set({ note: `Duyệt tay: ${note}` }).where(eq(S.orders.id, orderId));
  });
  await audit(user.id, 'ORDER_CONFIRM_MANUAL', 'order', orderId, { note });
  revalidatePath('/admin/orders');
}

/** Gán giao dịch chưa khớp vào đơn (kiểm tra số tiền) */
export async function assignPaymentAction(form: FormData) {
  const user = await requireRole('ADMIN', 'SUPPORT');
  const paymentId = String(form.get('paymentId'));
  const code = String(form.get('code') || '').trim().toUpperCase();
  const db = await getDb();
  const [payment] = await db.select().from(S.payments).where(eq(S.payments.id, paymentId));
  const [order] = await db.select().from(S.orders).where(eq(S.orders.code, code));
  if (!payment || !order || payment.matchStatus !== 'UNMATCHED') return;
  const paid = order.paidVnd + payment.amountVnd;
  await db.transaction(async (tx) => {
    if (paid >= order.totalVnd) await markPaid(tx as unknown as DB, order.id, paid);
    else await tx.update(S.orders).set({ status: 'PARTIAL', paidVnd: paid }).where(eq(S.orders.id, order.id));
    await tx.update(S.payments).set({ orderId: order.id, matchStatus: 'RESOLVED', matchNote: `Gán tay bởi ${user.email}` }).where(eq(S.payments.id, paymentId));
  });
  await audit(user.id, 'PAYMENT_ASSIGN', 'payment', paymentId, { code, amount: payment.amountVnd });
  revalidatePath('/admin/payments');
}

export async function dismissPaymentAction(form: FormData) {
  const user = await requireRole('ADMIN', 'SUPPORT');
  const paymentId = String(form.get('paymentId'));
  const db = await getDb();
  await db.update(S.payments).set({ matchStatus: 'RESOLVED', matchNote: `Đã xử lý ngoài hệ thống (${user.email})` }).where(eq(S.payments.id, paymentId));
  await audit(user.id, 'PAYMENT_DISMISS', 'payment', paymentId);
  revalidatePath('/admin/payments');
}

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

/** Tạo/sửa skill kèm bản dịch vi/en và giá bán lẻ (UC-09) */
export async function saveSkillAction(form: FormData) {
  const user = await requireRole('ADMIN', 'EDITOR');
  const db = await getDb();
  const id = str(form, 'id');
  const accessMode = (str(form, 'accessMode') || 'PAID') as 'FREE' | 'PREVIEW' | 'PAID';
  const status = (user.role === 'ADMIN' ? str(form, 'status') : 'REVIEW') as 'DRAFT' | 'REVIEW' | 'PUBLISHED' | 'ARCHIVED';
  const base = {
    categoryId: str(form, 'categoryId') || null,
    level: (str(form, 'level') || 'BEGINNER') as 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED',
    estMinutes: Number(str(form, 'estMinutes') || 10),
    accessMode, isProLibrary: form.get('isProLibrary') === 'on',
    aiTools: str(form, 'aiTools').split(',').map((x) => x.trim()).filter(Boolean),
    status, videoId: str(form, 'videoId') || null, teaserId: str(form, 'teaserId') || null, updatedAt: new Date(),
  };
  let skillId = id;
  if (id) {
    const [old] = await db.select().from(S.skills).where(eq(S.skills.id, id));
    await db.update(S.skills).set({ ...base, version: (old?.version ?? 1) + 1 }).where(eq(S.skills.id, id));
  } else {
    const [row] = await db.insert(S.skills).values(base).returning();
    skillId = row.id;
  }
  for (const loc of ['vi', 'en'] as const) {
    const title = str(form, `${loc}.title`);
    if (!title) continue; // bản dịch trống → chỉ xuất bản ngôn ngữ đã có (FR-I18N-08)
    const values = {
      title, slug: slugify(str(form, `${loc}.slug`) || title), summary: str(form, `${loc}.summary`), problem: str(form, `${loc}.problem`),
      audience: str(form, `${loc}.audience`), prerequisites: str(form, `${loc}.prerequisites`), promptBody: str(form, `${loc}.promptBody`),
      exampleOutput: str(form, `${loc}.exampleOutput`), whenNotToUseAI: str(form, `${loc}.whenNotToUseAI`),
      metaTitle: str(form, `${loc}.metaTitle`) || null, metaDesc: str(form, `${loc}.metaDesc`) || null,
    };
    const [existing] = await db.select().from(S.skillTranslations).where(and(eq(S.skillTranslations.skillId, skillId), eq(S.skillTranslations.locale, loc)));
    if (existing) await db.update(S.skillTranslations).set(values).where(eq(S.skillTranslations.id, existing.id));
    else await db.insert(S.skillTranslations).values({ ...values, skillId, locale: loc });
  }
  // Giá bán lẻ
  const price = Number(str(form, 'priceVnd') || 0);
  const [product] = await db.select().from(S.products).where(and(eq(S.products.type, 'SKILL'), eq(S.products.skillId, skillId)));
  if (accessMode !== 'FREE' && price > 0) {
    if (product) await db.update(S.products).set({ priceVnd: price, isActive: true }).where(eq(S.products.id, product.id));
    else {
      const [p] = await db.insert(S.products).values({ type: 'SKILL', skillId, priceVnd: price }).returning();
      for (const loc of ['vi', 'en'] as const) {
        const title = str(form, `${loc}.title`);
        if (title) await db.insert(S.productTranslations).values({ productId: p.id, locale: loc, name: `Skill: ${title}`, slug: `skill-${slugify(title)}-${p.id.slice(-4)}`, description: str(form, `${loc}.summary`) });
      }
    }
  } else if (product) await db.update(S.products).set({ isActive: false }).where(eq(S.products.id, product.id));

  await audit(user.id, id ? 'SKILL_UPDATE' : 'SKILL_CREATE', 'skill', skillId, { status });
  revalidatePath('/', 'layout');
  redirect('/admin/skills');
}
