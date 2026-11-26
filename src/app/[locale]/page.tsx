import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { listBundles, listCategories, listCourses, listSkills } from '@/lib/catalog';
import { formatVnd } from '@/lib/format';
import { SkillCard, CourseCard } from '@/components/Cards';
import { Section, Badge } from '@/components/ui';
import { jsonLd } from '@/lib/seo';
import { ArrowRight, ShieldQuestion, Sparkles, QrCode, Wand2 } from 'lucide-react';

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  const tc = await getTranslations('common');
  const [skills, courses, bundles, cats] = await Promise.all([listSkills(locale), listCourses(locale), listBundles(locale), listCategories(locale)]);
  const [line1, line2] = t('title').split('\n');
  const faq = [1, 2, 3, 4].map((i) => ({ q: t(`q${i}` as 'q1'), a: t(`a${i}` as 'a1') }));

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 dot-grid opacity-60 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pt-24">
          <Badge tone="cyan"><Sparkles size={11} />{t('eyebrow')}</Badge>
          <h1 className="mt-6 max-w-3xl text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-6xl">
            <span className="block">{line1}</span>
            <span className="block text-gradient">{line2}</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-mute">{t('subtitle')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/courses" className="btn btn-primary">{t('ctaFree')} <ArrowRight size={16} /></Link>
            <Link href="/pricing" className="btn btn-ghost">{t('ctaPricing')}</Link>
          </div>
          <dl className="mt-12 grid max-w-lg grid-cols-3 gap-4">
            {[[skills.length, t('statSkills')], [courses.length, t('statCourses')], [2, t('statLang')]].map(([n, l]) => (
              <div key={String(l)} className="glass px-4 py-3">
                <dt className="text-2xl font-bold">{n}</dt>
                <dd className="text-xs text-mute">{l}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Chip nghề */}
      <Section title={t('professions')} className="!py-6">
        <div className="flex flex-wrap gap-2">
          {cats.map((c) => (
            <Link key={c.id} href={{ pathname: '/skills', query: { category: c.key } }} className="glass glass-hover rounded-full px-4 py-2 text-sm">{c.name}</Link>
          ))}
        </div>
      </Section>

      <Section title={t('featuredSkills')} action={<Link href="/skills" className="text-sm text-cyan hover:underline">{tc('viewAll')} →</Link>}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {skills.slice(0, 6).map((s) => <SkillCard key={s.id} s={s} />)}
        </div>
      </Section>

      <Section title={t('how')}>
        <div className="grid gap-4 md:grid-cols-3">
          {[[Wand2, t('how1t'), t('how1d')], [QrCode, t('how2t'), t('how2d')], [Sparkles, t('how3t'), t('how3d')]].map(([Icon, title, desc], i) => {
            const I = Icon as typeof Wand2;
            return (
              <div key={i} className="glass p-6">
                <div className="grid h-10 w-10 place-items-center rounded-lg border border-cyan/30 bg-cyan/10 text-cyan"><I size={18} /></div>
                <h3 className="mt-4 font-semibold">{i + 1}. {String(title)}</h3>
                <p className="mt-2 text-sm text-mute">{String(desc)}</p>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title={t('featuredCourses')} action={<Link href="/courses" className="text-sm text-cyan hover:underline">{tc('viewAll')} →</Link>}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.slice(0, 3).map((c) => <CourseCard key={c.id} c={c} />)}
        </div>
      </Section>

      {bundles.length > 0 && (
        <Section title={t('bundles')}>
          <div className="grid gap-4 md:grid-cols-2">
            {bundles.map((b) => {
              const pct = b.sumPrice > b.p.priceVnd ? Math.round((1 - b.p.priceVnd / b.sumPrice) * 100) : 0;
              return (
                <Link key={b.p.id} href={{ pathname: '/bundles/[slug]', params: { slug: b.t.slug } }} className="glass glass-hover p-6">
                  <div className="flex items-center gap-2">{pct > 0 && <Badge tone="amber">{tc('save', { pct })}</Badge>}</div>
                  <h3 className="mt-3 text-xl font-semibold">{b.t.name}</h3>
                  <p className="mt-2 text-sm text-mute">{b.t.description}</p>
                  <ul className="mt-4 space-y-1 text-sm text-mute">{b.parts.map((p) => <li key={p.id}>• {p.title}</li>)}</ul>
                  <div className="mt-5 flex items-baseline gap-3">
                    <span className="text-2xl font-bold">{formatVnd(b.p.priceVnd, locale)}</span>
                    {b.sumPrice > b.p.priceVnd && <span className="text-sm text-mute line-through">{formatVnd(b.sumPrice, locale)}</span>}
                  </div>
                </Link>
              );
            })}
          </div>
        </Section>
      )}

      {/* Khối chống FOMO */}
      <Section>
        <div className="glass relative overflow-hidden p-8 sm:p-12">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet/20 blur-3xl" aria-hidden />
          <ShieldQuestion className="text-amber" size={32} strokeWidth={1.5} />
          <h2 className="mt-4 text-2xl font-bold sm:text-3xl">{t('antiFomoTitle')}</h2>
          <p className="mt-3 max-w-2xl text-mute">{t('antiFomoText')}</p>
          <Link href="/tools/need-ai" className="btn btn-primary mt-6">{t('antiFomoCta')} <ArrowRight size={16} /></Link>
        </div>
      </Section>

      <Section title={t('faq')}>
        <div className="grid gap-3 md:grid-cols-2">
          {faq.map((f) => (
            <details key={f.q} className="glass p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="cursor-pointer font-semibold">{f.q}</summary>
              <p className="mt-3 text-sm text-mute">{f.a}</p>
            </details>
          ))}
        </div>
        <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd({
          '@context': 'https://schema.org', '@type': 'FAQPage',
          mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
        })} />
      </Section>
    </>
  );
}
