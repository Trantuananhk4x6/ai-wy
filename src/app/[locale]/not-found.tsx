import { useTranslations } from 'next-intl';
import { Link } from '@/shared/i18n/navigation';

export default function NotFound() {
  const t = useTranslations('common');
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      <p className="text-6xl font-extrabold text-gradient">404</p>
      <h1 className="mt-4 text-2xl font-bold">{t('notFound')}</h1>
      <Link href="/" className="btn btn-primary mt-8">{t('backHome')}</Link>
    </div>
  );
}
