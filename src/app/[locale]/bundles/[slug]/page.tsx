import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getBundleBySlug } from '@/lib/catalog';
import { formatVnd, effectivePrice } from '@/lib/format';
import { getCurrentUser } from '@/lib/auth';
import { ownedProductKeys } from '@/lib/access';
import { addToCartAction } from '@/app/actions';
import { alternates, jsonLd, localizedPath } from '@/lib/seo';
import { SetAlternates } from '@/components/Alternates';
import { Badge } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { CheckCircle2 } from 'lucide-react';

type P = { params: Promise<{ locale: Locale; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await params;
  const b = await getBundleBySlug(locale, decodeURIComponent(slug));
  if (!b) return {};
  return { title: b.t.name, description: b.t.description, alternates: alternates(locale, Object.fromEntries(b.alternates.map((a) => [a.locale, { pathname: '/bundles/[slug]' as const, params: { slug: a.slug } }]))) };
}

export default async function BundlePage({ params }: P) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const b = await getBundleBySlug(locale, decodeURIComponent(slug));
  if (!b) notFound();
  const tc = await getTranslations('common');
  const tp = await getTranslations('pricing');
  const user = await getCurrentUser();
  const owned = user ? (await ownedProductKeys(user.id)).has(`PACKAGE:${b.p.id}`) : false;
  const price = effectivePrice(b.p);
  const pct = b.sumPrice > price ? Math.round((1 - price / b.sumPrice) * 100) : 0;
  const altUrls = Object.fromEntries(b.alternates.map((a) => [a.locale, localizedPath(a.locale as Locale, { pathname: '/bundles/[slug]', params: { slug: a.slug } })]));
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <SetAlternates map={altUrls} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd({ '@context': 'https://schema.org', '@type': 'Product', name: b.t.name, description: b.t.description, offers: { '@type': 'Offer', priceCurrency: 'VND', price } })} />
      {pct > 0 && <Badge tone="amber">{tc('save', { pct })}</Badge>}
      <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">{b.t.name}</h1>
      <p className="mt-3 text-lg text-mute">{b.t.description}</p>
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
        <span className="text-3xl font-extrabold">{formatVnd(price, locale)}</span>
        {owned ? <Badge tone="ok">{tc('owned')}</Badge> : (
          <form action={addToCartAction}>
            <input type="hidden" name="productId" value={b.p.id} />
            <button name="buyNow" value="1" className="btn btn-primary">{tc('buyNow')}</button>
          </form>
        )}
      </div>
    </div>
  );
}
