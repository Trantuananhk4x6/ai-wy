import { getTranslations } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { SubscribeForm } from '@/modules/marketing/ui/SubscribeForm';

export async function Footer() {
  const t = await getTranslations('footer');
  const nav = await getTranslations('nav');
  return (
    <footer className="mt-16 border-t border-white/5 bg-base/60">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="text-xl font-extrabold">wyskil</div>
          <p className="mt-2 text-mute">{t('tagline')}</p>
          <div className="mt-6 max-w-sm">
            <p className="mb-2 text-sm font-semibold">{t('subscribe')}</p>
            <SubscribeForm cta={t('subscribeCta')} done={t('subscribed')} />
          </div>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold">Wyskil</p>
          <ul className="space-y-2 text-mute">
            <li><Link href="/skills" className="hover:text-ink">{nav('skills')}</Link></li>
            <li><Link href="/courses" className="hover:text-ink">{nav('courses')}</Link></li>
            <li><Link href="/resources" className="hover:text-ink">{nav('resources')}</Link></li>
            <li><Link href="/pricing" className="hover:text-ink">{nav('pricing')}</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold">{t('legal')}</p>
          <ul className="space-y-2 text-mute">
            <li>{t('terms')}</li><li>{t('privacy')}</li><li>{t('refund')}</li>
          </ul>
          <p className="mt-6 text-xs text-mute">{t('company')}: {process.env.NEXT_PUBLIC_COMPANY_NAME || 'CÔNG TY …'}</p>
        </div>
      </div>
      <div className="border-t border-white/5 py-4 text-center text-xs text-mute">© {new Date().getFullYear()} Wyskil · Use AI wisely</div>
    </footer>
  );
}
