import { getTranslations } from 'next-intl/server';
import { Link } from '@/shared/i18n/navigation';
import { getCurrentUser } from '@/modules/identity';
import { checkoutService } from '@/modules/commerce';
import { LocaleSwitcher } from '@/shared/ui/LocaleSwitcher';
import { SearchPalette } from '@/modules/catalog/ui/SearchPalette';
import { OpenAssistantButton } from '@/shared/ui/Motion';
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
    { href: '/blog' as const, label: t('blog') },
    { href: '/pricing' as const, label: t('pricing') },
    { href: '/tools/need-ai' as const, label: t('tools') },
    // Bảng xếp hạng KHÔNG để ở nav chính: 7 mục làm nhãn vỡ 2 dòng ở 1366px.
    // Đường vào đặt ở chân trang và từ trang /thanh-tich.
    // TODO(giai đoạn 3): mở lại khi có trang /business. Nghiệp vụ đã xong ở modules/teams.
    // { href: '/business' as const, label: t('business') },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-base/75 backdrop-blur-xl supports-[backdrop-filter]:bg-base/65">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex min-h-10 items-center gap-2.5 font-display text-lg font-extrabold tracking-tight" aria-label="Wyskil">
          <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/15 bg-white/[0.04]">
            <svg width="20" height="20" viewBox="0 0 64 64" aria-hidden>
              <path d="M12 20l9 26 11-20 11 20 9-26" fill="none" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="32" cy="12" r="4.5" fill="#5ee7ff" />
            </svg>
          </span>
          <span>wyskil</span>
        </Link>
        <nav className="ml-3 hidden lg:flex items-center gap-0.5 rounded-full border border-white/[0.08] bg-white/[0.025] p-1 text-[13.5px]">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="whitespace-nowrap rounded-full px-3 py-1.5 font-medium text-mute transition-colors hover:bg-white/[0.07] hover:text-ink"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <SearchPalette placeholder={t('search')} />
          <OpenAssistantButton label="AI" className="hidden sm:inline-flex !min-h-10 !px-2.5 text-xs" />
          <LocaleSwitcher />
          <Link href="/cart" className="relative btn btn-ghost !px-3 !min-h-10" aria-label={t('cart')}>
            <ShoppingBag size={16} />
            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-cyan px-1 text-[10px] font-bold text-base tabular-nums">
                {cartCount}
              </span>
            )}
          </Link>
          {user ? (
            <Link href="/account" className="btn btn-ghost !px-3 !min-h-10 gap-2 whitespace-nowrap text-xs font-semibold" aria-label={t('account')}>
              <UserRound size={15} />
              <span className="hidden sm:inline">{t('account')}</span>
            </Link>
          ) : (
            <Link href="/login" className="hidden whitespace-nowrap sm:inline-flex btn btn-primary !min-h-10 text-sm">{t('login')}</Link>
          )}
          <MobileMenu items={nav.map((n) => ({ ...n }))} loginLabel={user ? null : t('login')} />
        </div>
      </div>
    </header>
  );
}
