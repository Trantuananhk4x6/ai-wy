import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { catalogService } from '@/modules/catalog';
import { getCurrentUser } from '@/modules/identity';
import { addToCartAction } from '@/modules/commerce/actions';
import { formatVnd } from '@/shared/lib/format';
import { alternates, jsonLd, localizedPath } from '@/shared/lib/seo';
import { SetAlternates } from '@/shared/ui/Alternates';
import { Badge } from '@/shared/ui/primitives';
import { Link } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';
import { CheckCircle2 } from 'lucide-react';

type P = { params: Promise<{ locale: Locale; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await params;
  const b = await catalogService.bundlePage(locale, decodeURIComponent(slug));
  if (!b) return {};
  return { title: b.name, description: b.description, alternates: alternates(locale, Object.fromEntries(b.alternates.map((a) => [a.locale, { pathname: '/bundles/[slug]' as const, params: { slug: a.slug } }]))) };
}

export default async function BundlePage({ params }: P) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  const b = await catalogService.bundlePage(locale, decodeURIComponent(slug), user?.id);
  if (!b) notFound();
  const tc = await getTranslations('common');
  const tp = await getTranslations('pricing');
  const altUrls = Object.fromEntries(b.alternates.map((a) => [a.locale, localizedPath(a.locale as Locale, { pathname: '/bundles/[slug]', params: { slug: a.slug } })]));
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <SetAlternates map={altUrls} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd({ '@context': 'https://schema.org', '@type': 'Product', name: b.name, description: b.description, offers: { '@type': 'Offer', priceCurrency: 'VND', price: b.price } })} />
      {b.savings > 0 && <Badge tone="amber">{tc('save', { pct: b.savings })}</Badge>}
      <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">{b.name}</h1>
      <p className="mt-3 text-lg text-mute">{b.description}</p>
      <div className="glass mt-8 divide-y divide-white/5">
        {b.parts.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 size={18} className="text-ok" />
              {p.type === 'SKILL' ? <Link href={{ pathname: '/skills/[slug]', params: { slug: p.slug } }} className="hover:text-cyan">{p.title}</Link>
                : p.type === 'COURSE' ? <Link href={{ pathname: '/courses/[slug]', params: { slug: p.slug } }} className="hover:text-cyan">{p.title}</Link>
                : <Link href="/resources" className="hover:text-cyan">{p.title}</Link>}
            </div>
            <span className="text-sm text-mute">{formatVnd(p.price, locale)}</span>
          </div>
        ))}
        <div className="flex items-center justify-between px-5 py-4 text-sm text-mute"><span>{tp('retail')}</span><span className="line-through">{formatVnd(b.sumPrice, locale)}</span></div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <span className="text-3xl font-extrabold">{formatVnd(b.price, locale)}</span>
        {b.owned ? <Badge tone="ok">{tc('owned')}</Badge> : (
          <form action={addToCartAction}>
            <input type="hidden" name="productId" value={b.id} />
            <button name="buyNow" value="1" className="btn btn-primary">{tc('buyNow')}</button>
          </form>
        )}
      </div>
    </div>
  );
}
