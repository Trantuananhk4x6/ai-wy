import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { listBundles, listMemberships } from '@/lib/catalog';
import { formatVnd, effectivePrice } from '@/lib/format';
import { addToCartAction } from '@/app/actions';
import { Link } from '@/i18n/navigation';
import { Section, Badge } from '@/components/ui';
import { alternates } from '@/lib/seo';
import type { Locale } from '@/i18n/routing';
import { Check } from 'lucide-react';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pricing' });
  return { title: t('title'), description: t('subtitle'), alternates: alternates(locale, { vi: '/pricing', en: '/pricing' }) };
}

export default async function PricingPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pricing');
  const tc = await getTranslations('common');
  const [bundles, plans] = await Promise.all([listBundles(locale), listMemberships(locale)]);

  return (
    <Section title={<h1 className="text-3xl sm:text-4xl font-bold">{t('title')}</h1>} desc={t('subtitle')}>
      <h2 className="mb-4 mt-4 text-xl font-bold">{t('pro')}</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map(({ p, t: pt }) => {
          const price = effectivePrice(p);
          return (
            <div key={p.id} className={`glass relative flex flex-col p-6 ${p.isFeatured ? 'border-cyan/50 shadow-[0_0_40px_rgba(94,231,255,0.08)]' : ''}`}>
              {p.isFeatured && <div className="absolute -top-3 left-6"><Badge tone="cyan">{t('popular')}</Badge></div>}
              <h3 className="text-lg font-semibold">{pt.name}</h3>
              <div className="mt-3 text-3xl font-extrabold">{formatVnd(price, locale)}</div>
              <p className="mt-1 text-sm text-mute">{p.accessDays ? t('perMonth', { price: formatVnd(Math.round(price / (p.accessDays / 30) / 1000) * 1000, locale) }) : t('lifetime')}</p>
              <p className="mt-4 text-sm text-mute">{pt.description}</p>
              <ul className="mt-4 space-y-2 text-sm">
                {[t('proDesc')].map((x) => <li key={x} className="flex gap-2"><Check size={16} className="text-ok" />{x}</li>)}
              </ul>
              <form action={addToCartAction} className="mt-auto pt-6">
                <input type="hidden" name="productId" value={p.id} />
                <button name="buyNow" value="1" className={`btn w-full ${p.isFeatured ? 'btn-primary' : 'btn-ghost'}`}>{t('choose')}</button>
              </form>
            </div>
          );
        })}
      </div>

      <h2 className="mb-4 mt-12 text-xl font-bold">{t('bundles')}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {bundles.map((b) => {
          const pct = b.sumPrice > b.p.priceVnd ? Math.round((1 - b.p.priceVnd / b.sumPrice) * 100) : 0;
          return (
            <div key={b.p.id} className="glass flex flex-col p-6">
              <div className="flex items-center justify-between gap-2">
                <Link href={{ pathname: '/bundles/[slug]', params: { slug: b.t.slug } }} className="text-lg font-semibold hover:text-cyan">{b.t.name}</Link>
                {pct > 0 && <Badge tone="amber">{tc('save', { pct })}</Badge>}
              </div>
              <p className="mt-2 text-sm text-mute">{b.t.description}</p>
              <p className="mt-4 text-xs uppercase tracking-wider text-mute">{t('items')}</p>
              <ul className="mt-2 space-y-1 text-sm">{b.parts.map((p) => <li key={p.id} className="flex justify-between gap-3"><span>• {p.title}</span><span className="text-mute">{formatVnd(p.price, locale)}</span></li>)}</ul>
              <div className="mt-4 flex items-baseline gap-3">
                <span className="text-2xl font-bold">{formatVnd(b.p.priceVnd, locale)}</span>
                <span className="text-sm text-mute">{t('retail')}: <span className="line-through">{formatVnd(b.sumPrice, locale)}</span></span>
              </div>
              <form action={addToCartAction} className="mt-auto pt-5">
                <input type="hidden" name="productId" value={b.p.id} />
                <button name="buyNow" value="1" className="btn btn-primary w-full">{tc('buyNow')}</button>
              </form>
            </div>
          );
        })}
      </div>

      <div className="glass mt-12 p-6">
        <h2 className="text-lg font-bold">{t('single')}</h2>
        <p className="mt-1 text-sm text-mute">{t('singleDesc')} – {t('from')} {formatVnd(19000, locale)}</p>
        <div className="mt-4 flex gap-3"><Link href="/skills" className="btn btn-ghost">{tc('viewAll')}</Link></div>
      </div>
    </Section>
  );
}
