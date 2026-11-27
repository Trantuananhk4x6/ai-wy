import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { Section } from '@/shared/ui/primitives';
import { alternates } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'legal.terms' });
  return {
    title: t('title'),
    description: t('desc'),
    alternates: alternates(locale, { vi: '/terms', en: '/terms' }),
  };
}

export default async function TermsPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('legal');
  const sections = [
    { title: t('terms.s1Title'), body: t('terms.s1Body') },
    { title: t('terms.s2Title'), body: t('terms.s2Body') },
    { title: t('terms.s3Title'), body: t('terms.s3Body') },
    { title: t('terms.s4Title'), body: t('terms.s4Body') },
    { title: t('terms.s5Title'), body: t('terms.s5Body') },
  ];

  return (
    <Section title={<h1 className="text-3xl sm:text-4xl font-bold">{t('terms.title')}</h1>} desc={t('terms.desc')}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <Link href="/terms" className="btn btn-primary py-1.5 text-xs">{t('navTerms')}</Link>
            <Link href="/privacy" className="btn btn-ghost py-1.5 text-xs">{t('navPrivacy')}</Link>
            <Link href="/refund" className="btn btn-ghost py-1.5 text-xs">{t('navRefund')}</Link>
          </div>
          <span className="text-xs text-mute">{t('updatedLabel')}: {t('updatedDate')}</span>
        </div>

        <article className="glass divide-y divide-white/10 p-6 sm:p-8">
          {sections.map((s) => (
            <section key={s.title} className="py-5 first:pt-0 last:pb-0">
              <h2 className="text-lg font-semibold text-ink">{s.title}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-mute">{s.body}</p>
            </section>
          ))}
        </article>
      </div>
    </Section>
  );
}
