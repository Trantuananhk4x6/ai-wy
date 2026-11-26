import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { learningService } from '@/modules/learning';
import { markLessonDoneAction } from '@/modules/learning/actions';
import { getCurrentUser } from '@/modules/identity';
import { BuyBox } from '@/modules/commerce/ui/BuyBox';
import { Link } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';
import { CheckCircle2, ChevronLeft, ChevronRight, Lock, PlayCircle } from 'lucide-react';

type P = { params: Promise<{ locale: Locale; course: string; lesson: string }> };

// Trang học cá nhân hóa – không cho Google index
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function LearnPage({ params }: P) {
  const { locale, course, lesson } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  const v = await learningService.lessonView(locale, decodeURIComponent(course), decodeURIComponent(lesson), user?.id);
  if (!v) notFound();
  const t = await getTranslations('learn');
  const c = v.course;
  const href = (slug: string) => ({ pathname: '/learn/[course]/[lesson]' as const, params: { course: c.tr.slug, lesson: slug } });
  const isDone = v.outline[v.index].done;

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[280px_1fr]">
      <aside className="order-2 lg:order-1">
        <div className="glass p-3 lg:sticky lg:top-20">
          <Link href={{ pathname: '/courses/[slug]', params: { slug: c.tr.slug } }} className="block px-2 py-2 text-sm font-semibold hover:text-cyan">{c.tr.title}</Link>
          <ol className="mt-1 space-y-0.5">
            {v.outline.map((x, i) => (
              <li key={x.id}>
                <Link href={href(x.slug)} className={`flex items-center gap-2 rounded-md px-2 py-2 text-sm ${i === v.index ? 'bg-cyan/10 text-cyan' : 'text-mute hover:text-ink'}`}>
                  {x.done ? <CheckCircle2 size={14} className="text-ok" /> : x.canOpen ? <PlayCircle size={14} /> : <Lock size={13} />}
                  <span className="line-clamp-1">{i + 1}. {x.title}</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </aside>

      <article className="order-1 min-w-0 lg:order-2">
        {v.lesson.open ? (
          <>
            <div className="glass relative overflow-hidden">
              {v.lesson.videoId ? (
                <>
                  <iframe className="aspect-video w-full" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.lesson.videoId)}?rel=0&modestbranding=1`} title={v.lesson.title} allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen />
                  {user && <span className="pointer-events-none absolute bottom-3 right-4 select-none text-[11px] text-white/25">{user.email}</span>}
                </>
              ) : (
                <div className="grid aspect-video place-items-center dot-grid text-mute">{t('noVideo')}</div>
              )}
            </div>
            <h1 className="mt-6 text-2xl font-bold sm:text-3xl">{v.lesson.title}</h1>
            <div className="prose-w mt-4">{(v.lesson.content ?? '').split('\n').filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}</div>
            {user && (
              <form action={markLessonDoneAction} className="mt-6">
                <input type="hidden" name="lessonId" value={v.lesson.id} />
                <button className="btn btn-ghost" disabled={isDone}>{isDone ? <><CheckCircle2 size={16} className="text-ok" />{t('done')}</> : t('markDone')}</button>
              </form>
            )}
          </>
        ) : (
          <div className="space-y-6">
            <div className="glass grid aspect-video place-items-center p-6 text-center">
              <div><Lock className="mx-auto text-amber" /><p className="mt-3 max-w-sm text-mute">{t('locked')}</p></div>
            </div>
            <h1 className="text-2xl font-bold">{v.lesson.title}</h1>
            <div className="max-w-sm"><BuyBox productId={c.price?.productId} price={c.price?.price} listPrice={c.price?.listPrice} owned={false} combos={c.combos} inPro={c.course.isProLibrary} /></div>
          </div>
        )}
        <div className="mt-10 flex justify-between gap-3">
          {v.prev ? <Link href={href(v.prev)} className="btn btn-ghost"><ChevronLeft size={16} />{t('prev')}</Link> : <span />}
          {v.next && <Link href={href(v.next)} className="btn btn-primary">{t('next')}<ChevronRight size={16} /></Link>}
        </div>
      </article>
    </div>
  );
}
