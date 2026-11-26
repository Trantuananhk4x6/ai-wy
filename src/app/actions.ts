'use server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { and, eq, sql } from 'drizzle-orm';
import { headers } from 'next/headers';
import { getLocale } from 'next-intl/server';
import { getDb, schema as S } from '@/db';
import { createSession, destroySession, getCurrentUser } from '@/lib/auth';
import { readCart, writeCart } from '@/lib/cart';
import { createOrder } from '@/lib/orders';
import { canAccess } from '@/lib/access';
import { redirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';

export type FormState = { error?: string; ok?: boolean } | undefined;

// Giới hạn đăng nhập sai: 5 lần / 15 phút theo email + IP (bộ nhớ tạm – thay bằng Redis khi chạy nhiều máy chủ)
const attempts = new Map<string, { n: number; until: number }>();
async function rateKey(email: string) {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0] ?? 'local';
  return `${email}|${ip}`;
}

const safeNext = (n: unknown) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : null);

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = (await getLocale()) as Locale;
  const email = String(form.get('email') || '').trim().toLowerCase();
  const password = String(form.get('password') || '');
  const key = await rateKey(email);
  const a = attempts.get(key);
  if (a && a.n >= 5 && a.until > Date.now()) return { error: 'rate' };

  const db = await getDb();
  const [user] = await db.select().from(S.users).where(eq(S.users.email, email)).limit(1);
  const ok = !!user?.passwordHash && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) {
    attempts.set(key, { n: (a?.n ?? 0) + 1, until: Date.now() + 15 * 60_000 });
    return { error: 'invalid' };
  }
  attempts.delete(key);
  await createSession(user.id);
  const next = safeNext(form.get('next'));
  if (next) {
    const { redirect: nextRedirect } = await import('next/navigation');
    nextRedirect(next);
  }
  redirect({ href: user.role === 'MEMBER' ? '/account' : '/account', locale });
}

const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email().max(160),
  password: z.string().min(8).max(100).regex(/[A-Za-z]/).regex(/[0-9]/),
});

export async function registerAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = (await getLocale()) as Locale;
  if (form.get('agree') !== 'on') return { error: 'mustAgree' };
  const parsed = RegisterSchema.safeParse({ name: form.get('name'), email: String(form.get('email') || '').trim().toLowerCase(), password: form.get('password') });
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === 'password') ? 'weak' : 'invalid' };
  const db = await getDb();
  const [exists] = await db.select({ id: S.users.id }).from(S.users).where(eq(S.users.email, parsed.data.email)).limit(1);
  if (exists) return { error: 'exists' };
  const [user] = await db.insert(S.users).values({
    name: parsed.data.name, email: parsed.data.email, preferredLocale: locale,
    passwordHash: await bcrypt.hash(parsed.data.password, 12),
  }).returning();
  // Lưu bằng chứng đồng ý điều khoản (Luật BVDLCN 91/2025/QH15)
  await db.insert(S.consents).values([
    { userId: user.id, type: 'TERMS', version: '2026-11' },
    { userId: user.id, type: 'PRIVACY', version: '2026-11' },
  ]);
  await createSession(user.id);
  const next = safeNext(form.get('next'));
  if (next) {
    const { redirect: nextRedirect } = await import('next/navigation');
    nextRedirect(next);
  }
  redirect({ href: '/account', locale });
}

export async function logoutAction() {
  const locale = (await getLocale()) as Locale;
  await destroySession();
  redirect({ href: '/', locale });
}

export async function addToCartAction(form: FormData) {
  const locale = (await getLocale()) as Locale;
  const id = String(form.get('productId') || '');
  if (id) await writeCart([...(await readCart()), id]);
  if (form.get('buyNow')) redirect({ href: '/cart', locale });
}

export async function removeFromCartAction(form: FormData) {
  const id = String(form.get('productId') || '');
  await writeCart((await readCart()).filter((x) => x !== id));
}

export async function checkoutAction(form: FormData) {
  const locale = (await getLocale()) as Locale;
  const user = await getCurrentUser();
  if (!user) redirect({ href: '/login', locale });
  if (form.get('agree') !== 'on') redirect({ href: '/cart', locale });
  const cart = await readCart();
  let code: string;
  try {
    const order = await createOrder(user!.id, cart, locale);
    code = order.code;
  } catch {
    redirect({ href: '/cart', locale });
    return;
  }
  await writeCart([]);
  redirect({ href: { pathname: '/checkout/[code]', params: { code } }, locale });
}

export async function subscribeAction(_: FormState, form: FormData): Promise<FormState> {
  const locale = await getLocale();
  const email = String(form.get('email') || '').trim().toLowerCase();
  if (!z.email().safeParse(email).success) return { error: 'invalid' };
  const db = await getDb();
  await db.insert(S.subscribers).values({ email, locale, source: 'footer' }).onConflictDoNothing();
  return { ok: true };
}

export async function markLessonDoneAction(form: FormData) {
  const user = await getCurrentUser();
  const lessonId = String(form.get('lessonId') || '');
  if (!user || !lessonId) return;
  const db = await getDb();
  const [lesson] = await db.select({ l: S.lessons, c: S.courses }).from(S.lessons).innerJoin(S.courses, eq(S.courses.id, S.lessons.courseId)).where(eq(S.lessons.id, lessonId));
  if (!lesson) return;
  const access = lesson.l.isFreePreview ? 'FREE' : await canAccess(user.id, { type: 'COURSE', id: lesson.c.id, isProLibrary: lesson.c.isProLibrary });
  if (access === 'NONE') return;
  await db.insert(S.lessonProgress).values({ userId: user.id, lessonId, completedAt: new Date() })
    .onConflictDoUpdate({ target: [S.lessonProgress.userId, S.lessonProgress.lessonId], set: { completedAt: new Date(), updatedAt: new Date() } });
}

export async function trackCopyAction(skillId: string) {
  const db = await getDb();
  await db.update(S.skills).set({ copies: sql`${S.skills.copies} + 1` }).where(and(eq(S.skills.id, skillId)));
}

export async function logToolUsage(toolId: string, result: string) {
  const db = await getDb();
  await db.insert(S.toolUsages).values({ toolId, result: result.slice(0, 40) });
}
