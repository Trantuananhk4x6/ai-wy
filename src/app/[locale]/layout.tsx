import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/shared/i18n/routing';
import { Header } from '@/app/_shell/Header';
import { Footer } from '@/app/_shell/Footer';
import { AlternatesProvider } from '@/shared/ui/Alternates';
import { AmbientBackdrop } from '@/shared/ui/Motion';
import { AiConcierge } from '@/modules/assistant/ui/AiConcierge';
import { ContactDock } from '@/app/_shell/ContactDock';
import { publicContactLinks } from '@/shared/config/env';
import { siteUrl, jsonLd } from '@/shared/lib/seo';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const viewport: Viewport = { themeColor: '#070b1f', width: 'device-width', initialScale: 1 };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: t('title'), template: '%s · Wyskil' },
    description: t('description'),
    applicationName: 'Wyskil',
    openGraph: { siteName: 'Wyskil', type: 'website', locale: locale === 'vi' ? 'vi_VN' : 'en_US', title: t('title'), description: t('description') },
    twitter: { card: 'summary_large_image', title: t('title'), description: t('description') },
    alternates: { canonical: `/${locale}`, languages: { vi: '/vi', en: '/en', 'x-default': '/vi' } },
    icons: { icon: '/favicon.svg' },
  };
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const tc = await getTranslations('common');
  const contact = publicContactLinks();
  const org = {
    '@context': 'https://schema.org', '@type': 'Organization', name: 'Wyskil', url: siteUrl(),
    slogan: 'Use AI wisely', logo: `${siteUrl()}/favicon.svg`,
  };
  const site = {
    '@context': 'https://schema.org', '@type': 'WebSite', name: 'Wyskil', url: `${siteUrl()}/${locale}`, inLanguage: locale,
  };
  return (
    <html lang={locale}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=Bricolage+Grotesque:wght@500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap"
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(org)} />
        <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(site)} />
      </head>
      <body className="min-h-screen flex flex-col">
        <div className="bg-aurora" aria-hidden />
        <AmbientBackdrop />
        <NextIntlClientProvider>
          <AlternatesProvider>
            <Header />
            <main className="flex-1">{children}</main>
            <Footer />
            <AiConcierge />
            {/* Link liên hệ đọc ở máy chủ rồi truyền xuống: component client không chạm cấu hình */}
            <ContactDock
              links={contact}
              labels={{
                open: tc('contactOpen'), close: tc('contactClose'),
                zalo: tc('contactZalo'), facebook: tc('contactFacebook'), call: tc('contactCall'),
              }}
            />
          </AlternatesProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
