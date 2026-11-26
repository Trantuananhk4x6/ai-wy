import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { listCourses } from '@/lib/catalog';
import { CourseCard } from '@/components/Cards';
import { Section } from '@/components/ui';
import { alternates } from '@/lib/seo';
import type { Locale } from '@/i18n/routing';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'course' });
  return { title: t('list'), description: t('listDesc'), alternates: alternates(locale, { vi: '/courses', en: '/courses' }) };
}

export default async function CoursesPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('course');
  const courses = await listCourses(locale);
  return (
    <Section title={<h1 className="text-3xl sm:text-4xl font-bold">{t('list')}</h1>} desc={t('listDesc')}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{courses.map((c) => <CourseCard key={c.id} c={c} />)}</div>
    </Section>
  );
}
