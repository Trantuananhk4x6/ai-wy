import { getTranslations } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { getCurrentUser, isStaff } from '@/modules/identity';
import { checkoutService } from '@/modules/commerce';
import { LocaleSwitcher } from '@/shared/ui/LocaleSwitcher';
import { SearchPalette } from '@/modules/catalog/ui/SearchPalette';
import { MobileMenu } from './MobileMenu';
import { ShoppingBag, UserRound } from 'lucide-react';

export async function Header() {
  const t = await getTranslations('nav');
  const user = await getCurrentUser();
  const cartCount = await checkoutService.cartCount();
  const nav = [
    { href: '/skills' as const, label: t('skills') },
    { href: '/courses' as const, label: t('courses') },
    { href: '/resources' as const, label: t('resources') },
    { href: '/pricing' as const, label: t('pricing') },
    { href: '/tools/need-ai' as const, label: t('tools') },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-base/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-extrabold tracking-tight text-lg" aria-label="Wyskil">
          <svg width="26" height="26" viewBox="0 0 64 64" aria-hidden><path d="M12 20l9 26 11-20 11 20 9-26" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/><circle cx="32" cy="12" r="4.5" fill="#5ee7ff"/></svg>
          wyskil
        </Link>
        <nav className="ml-4 hidden lg:flex items-center gap-1 text-sm">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-md px-3 py-2 text-mute hover:text-ink hover:bg-white/5">{n.label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <SearchPalette placeholder={t('search')} />
          <LocaleSwitcher />
          <Link href="/cart" className="relative btn btn-ghost !px-3 !min-h-9" aria-label={t('cart')}>
            <ShoppingBag size={16} />
            {cartCount > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-cyan px-1 text-[10px] font-bold text-base">{cartCount}</span>}
          </Link>
          {user ? (
            <>
              {isStaff(user) && <a href="/admin" className="hidden sm:inline-flex btn btn-ghost !min-h-9 text-xs">{t('admin')}</a>}
              <Link href="/account" className="btn btn-ghost !px-3 !min-h-9" aria-label={t('account')}><UserRound size={16} /></Link>
            </>
          ) : (
            <Link href="/login" className="hidden sm:inline-flex btn btn-primary !min-h-9 text-sm">{t('login')}</Link>
          )}
          <MobileMenu items={nav.map((n) => ({ ...n }))} loginLabel={user ? null : t('login')} />
        </div>
      </div>
    </header>
  );
}
