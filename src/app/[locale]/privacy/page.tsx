import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { Section } from '@/shared/ui/primitives';
import { alternates } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'legal.privacy' });
  return {
    title: t('title'),
    description: t('desc'),
    alternates: alternates(locale, { vi: '/privacy', en: '/privacy' }),
  };
}

export default async function PrivacyPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('legal');
  const sections = [
    { title: t('privacy.s1Title'), body: t('privacy.s1Body') },
    { title: t('privacy.s2Title'), body: t('privacy.s2Body') },
    { title: t('privacy.s3Title'), body: t('privacy.s3Body') },
    { title: t('privacy.s4Title'), body: t('privacy.s4Body') },
    { title: t('privacy.s5Title'), body: t('privacy.s5Body') },
  ];

  return (
    <Section title={<h1 className="text-3xl sm:text-4xl font-bold">{t('privacy.title')}</h1>} desc={t('privacy.desc')}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <Link href="/terms" className="btn btn-ghost py-1.5 text-xs">{t('navTerms')}</Link>
            <Link href="/privacy" className="btn btn-primary py-1.5 text-xs">{t('navPrivacy')}</Link>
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
