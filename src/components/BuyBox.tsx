import { getTranslations, getLocale } from 'next-intl/server';
import { addToCartAction } from '@/app/actions';
import { Link } from '@/i18n/navigation';
import { formatVnd, effectivePrice } from '@/lib/format';
import { Badge } from './ui';
import { CheckCircle2 } from 'lucide-react';

type Combo = { productId: string; name: string; slug: string; priceVnd: number; salePriceVnd: number | null; saleEndsAt: Date | null };

/** Hộp mua: giá lẻ, combo chứa sản phẩm, gói Pro; trạng thái đã sở hữu (FR-CAT-11) */
export async function BuyBox({ productId, price, listPrice, owned, combos, inPro }: {
  productId?: string; price?: number; listPrice?: number; owned: boolean; combos: Combo[]; inPro: boolean;
}) {
  const t = await getTranslations('common');
  const locale = await getLocale();
  if (owned) {
    return <div className="glass p-5"><p className="inline-flex items-center gap-2 font-semibold text-ok"><CheckCircle2 size={18} />{t('owned')}</p></div>;
  }
  return (
    <div className="glass space-y-4 p-5">
      {productId && price != null && (
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold">{formatVnd(price, locale)}</span>
            {listPrice && listPrice > price && <span className="text-sm text-mute line-through">{formatVnd(listPrice, locale)}</span>}
          </div>
          <form action={addToCartAction} className="mt-4 grid gap-2">
            <input type="hidden" name="productId" value={productId} />
            <button name="buyNow" value="1" className="btn btn-primary w-full">{t('buyNow')}</button>
            <button className="btn btn-ghost w-full">{t('addToCart')}</button>
          </form>
        </div>
      )}
      {combos.map((c) => (
        <Link key={c.productId} href={{ pathname: '/bundles/[slug]', params: { slug: c.slug } }} className="block rounded-lg border border-amber/25 bg-amber/5 p-3 text-sm hover:border-amber/50">
          <Badge tone="amber">{t('inCombo')}</Badge>
          <div className="mt-1 font-semibold">{c.name}</div>
          <div className="text-mute">{formatVnd(effectivePrice(c), locale)}</div>
        </Link>
      ))}
      {inPro && (
        <Link href="/pricing" className="block rounded-lg border border-violet/30 bg-violet/5 p-3 text-sm hover:border-violet/60">
          <Badge tone="violet">{t('pro')}</Badge>
          <div className="mt-1 font-semibold">{t('inPro')}</div>
        </Link>
      )}
    </div>
  );
}
