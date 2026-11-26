import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { catalogService } from '@/modules/catalog';
import { CourseCard } from '@/modules/catalog/ui/Cards';
import { Section } from '@/shared/ui/primitives';
import { alternates } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'course' });
  return { title: t('list'), description: t('listDesc'), alternates: alternates(locale, { vi: '/courses', en: '/courses' }) };
}

export default async function CoursesPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('course');
  const courses = await catalogService.listCourses(locale);
  return (
    <Section title={<h1 className="text-3xl sm:text-4xl font-bold">{t('list')}</h1>} desc={t('listDesc')}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{courses.map((c) => <CourseCard key={c.id} c={c} />)}</div>
    </Section>
  );
}
