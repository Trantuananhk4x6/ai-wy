import { getTranslations } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { SubscribeForm } from '@/modules/marketing/ui/SubscribeForm';

export async function Footer() {
  const t = await getTranslations('footer');
  const nav = await getTranslations('nav');
  return (
    <footer className="mt-20 border-t border-white/[0.07] bg-base/60">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="font-display text-xl font-extrabold tracking-tight">wyskil</div>
          <p className="mt-2 max-w-sm text-sm text-mute leading-relaxed">{t('tagline')}</p>
          <div className="mt-6 max-w-sm">
            <p className="mb-2.5 text-sm font-semibold">{t('subscribe')}</p>
            <SubscribeForm cta={t('subscribeCta')} done={t('subscribed')} />
          </div>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-display font-semibold">Wyskil</p>
          <ul className="space-y-0.5 text-mute">
            <li><Link href="/skills" className="inline-flex min-h-10 items-center transition-colors hover:text-ink">{nav('skills')}</Link></li>
            <li><Link href="/courses" className="inline-flex min-h-10 items-center transition-colors hover:text-ink">{nav('courses')}</Link></li>
            <li><Link href="/resources" className="inline-flex min-h-10 items-center transition-colors hover:text-ink">{nav('resources')}</Link></li>
            <li><Link href="/blog" className="inline-flex min-h-10 items-center transition-colors hover:text-ink">{nav('blog')}</Link></li>
            <li><Link href="/pricing" className="inline-flex min-h-10 items-center transition-colors hover:text-ink">{nav('pricing')}</Link></li>
            <li><Link href="/tools/need-ai" className="inline-flex min-h-10 items-center transition-colors hover:text-ink">{nav('tools')}</Link></li>
            <li><Link href="/leaderboard" className="inline-flex min-h-10 items-center transition-colors hover:text-ink">{nav('leaderboard')}</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-display font-semibold">{t('legal')}</p>
          <ul className="space-y-0.5 text-mute">
            <li><Link href="/terms" className="inline-flex min-h-10 items-center transition-colors hover:text-ink">{t('terms')}</Link></li>
            <li><Link href="/privacy" className="inline-flex min-h-10 items-center transition-colors hover:text-ink">{t('privacy')}</Link></li>
            <li><Link href="/refund" className="inline-flex min-h-10 items-center transition-colors hover:text-ink">{t('refund')}</Link></li>
          </ul>
          <p className="mt-6 text-xs text-mute">{t('company')}: {process.env.NEXT_PUBLIC_COMPANY_NAME || 'CÔNG TY …'}</p>
        </div>
      </div>
      <div className="border-t border-white/[0.06] py-5 text-center text-xs text-mute">© {new Date().getFullYear()} Wyskil · Use AI wisely</div>
    </footer>
  );
}
