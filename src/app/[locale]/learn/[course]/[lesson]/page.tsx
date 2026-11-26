import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { and, eq, inArray } from 'drizzle-orm';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getCourseBySlug } from '@/lib/catalog';
import { getCurrentUser } from '@/lib/auth';
import { canAccess } from '@/lib/access';
import { getDb, schema as S } from '@/db';
import { markLessonDoneAction } from '@/app/actions';
import { Link } from '@/i18n/navigation';
import { BuyBox } from '@/components/BuyBox';
import type { Locale } from '@/i18n/routing';
import { CheckCircle2, ChevronLeft, ChevronRight, Lock, PlayCircle } from 'lucide-react';

type P = { params: Promise<{ locale: Locale; course: string; lesson: string }> };

// Trang học cá nhân hóa – không cho Google index
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function LearnPage({ params }: P) {
  const { locale, course: courseSlug, lesson: lessonSlug } = await params;
  setRequestLocale(locale);
  const d = await getCourseBySlug(locale, decodeURIComponent(courseSlug));
  if (!d) notFound();
  const idx = d.lessons.findIndex((x) => x.t.slug === decodeURIComponent(lessonSlug));
  if (idx < 0) notFound();
  const { l: lesson, t: lt } = d.lessons[idx];
  const t = await getTranslations('learn');
  const user = await getCurrentUser();
  const access = lesson.isFreePreview ? 'FREE' : await canAccess(user?.id, { type: 'COURSE', id: d.course.id, isProLibrary: d.course.isProLibrary });
  const open = access !== 'NONE';
  const ownsCourse = (await canAccess(user?.id, { type: 'COURSE', id: d.course.id, isProLibrary: d.course.isProLibrary })) !== 'NONE';

  let done = new Set<string>();
  if (user) {
    const db = await getDb();
    const rows = await db.select().from(S.lessonProgress).where(and(eq(S.lessonProgress.userId, user.id), inArray(S.lessonProgress.lessonId, d.lessons.map((x) => x.l.id))));
    done = new Set(rows.filter((r) => r.completedAt).map((r) => r.lessonId));
  }
  const prev = d.lessons[idx - 1];
  const next = d.lessons[idx + 1];
  const href = (slug: string) => ({ pathname: '/learn/[course]/[lesson]' as const, params: { course: d.tr.slug, lesson: slug } });

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[280px_1fr]">
      <aside className="order-2 lg:order-1">
        <div className="glass p-3 lg:sticky lg:top-20">
          <Link href={{ pathname: '/courses/[slug]', params: { slug: d.tr.slug } }} className="block px-2 py-2 text-sm font-semibold hover:text-cyan">{d.tr.title}</Link>
          <ol className="mt-1 space-y-0.5">
            {d.lessons.map(({ l, t: x }, i) => {
              const canOpen = ownsCourse || l.isFreePreview;
              return (
                <li key={l.id}>
                  <Link href={href(x.slug)} className={`flex items-center gap-2 rounded-md px-2 py-2 text-sm ${i === idx ? 'bg-cyan/10 text-cyan' : 'text-mute hover:text-ink'}`}>
                    {done.has(l.id) ? <CheckCircle2 size={14} className="text-ok" /> : canOpen ? <PlayCircle size={14} /> : <Lock size={13} />}
                    <span className="line-clamp-1">{i + 1}. {x.title}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </aside>

      <article className="order-1 min-w-0 lg:order-2">
        {open ? (
          <>
            {/* videoId chỉ có trong HTML khi người xem có quyền (FR-VID-03) */}
            <div className="glass relative overflow-hidden">
              {lesson.videoId ? (
                <>
                  <iframe className="aspect-video w-full" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(lesson.videoId)}?rel=0&modestbranding=1`} title={lt.title} allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen />
                  {user && <span className="pointer-events-none absolute bottom-3 right-4 select-none text-[11px] text-white/25">{user.email}</span>}
                </>
              ) : (
                <div className="grid aspect-video place-items-center dot-grid text-mute">{t('noVideo')}</div>
              )}
            </div>
            <h1 className="mt-6 text-2xl font-bold sm:text-3xl">{lt.title}</h1>
            <div className="prose-w mt-4">{lt.content.split('\n').filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}</div>
            {user && (
              <form action={markLessonDoneAction} className="mt-6">
                <input type="hidden" name="lessonId" value={lesson.id} />
                <button className="btn btn-ghost" disabled={done.has(lesson.id)}>{done.has(lesson.id) ? <><CheckCircle2 size={16} className="text-ok" />{t('done')}</> : t('markDone')}</button>
              </form>
            )}
          </>
        ) : (
          <div className="space-y-6">
            <div className="glass grid aspect-video place-items-center p-6 text-center">
              <div><Lock className="mx-auto text-amber" /><p className="mt-3 max-w-sm text-mute">{t('locked')}</p></div>
            </div>
            <h1 className="text-2xl font-bold">{lt.title}</h1>
            <div className="max-w-sm"><BuyBox productId={d.price?.productId} price={d.price?.price} listPrice={d.price?.listPrice} owned={false} combos={d.combos} inPro={d.course.isProLibrary} /></div>
          </div>
        )}
        <div className="mt-10 flex justify-between gap-3">
          {prev ? <Link href={href(prev.t.slug)} className="btn btn-ghost"><ChevronLeft size={16} />{t('prev')}</Link> : <span />}
          {next && <Link href={href(next.t.slug)} className="btn btn-primary">{t('next')}<ChevronRight size={16} /></Link>}
        </div>
      </article>
    </div>
  );
}
