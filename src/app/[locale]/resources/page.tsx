import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { listResources, combosContaining } from '@/lib/catalog';
import { getCurrentUser } from '@/lib/auth';
import { canAccess } from '@/lib/access';
import { Section, Badge } from '@/components/ui';
import { BuyBox } from '@/components/BuyBox';
import { alternates } from '@/lib/seo';
import type { Locale } from '@/i18n/routing';
import { GitBranch } from 'lucide-react';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'resources' });
  return { title: t('title'), description: t('desc'), alternates: alternates(locale, { vi: '/resources', en: '/resources' }) };
}

export default async function ResourcesPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('resources');
  const user = await getCurrentUser();
  const items = await listResources(locale);
  const rows = await Promise.all(items.map(async (r) => ({
    r, owned: (await canAccess(user?.id, { type: 'RESOURCE', id: r.id, isProLibrary: r.isProLibrary })) !== 'NONE',
    combos: await combosContaining('RESOURCE', r.id, locale),
  })));
  return (
    <Section title={<h1 className="text-3xl sm:text-4xl font-bold">{t('title')}</h1>} desc={t('desc')}>
      <div className="space-y-6">
        {rows.map(({ r, owned, combos }) => (
          <div key={r.id} className="glass grid gap-6 p-6 lg:grid-cols-[1fr_300px]">
            <div>
              <div className="flex flex-wrap gap-2"><Badge tone="cyan">{r.kind}</Badge>{r.license && <Badge tone="mute">{t('license')}: {r.license}</Badge>}</div>
              <h2 className="mt-3 text-xl font-semibold">{r.title}</h2>
              <p className="mt-2 text-mute">{r.description}</p>
              {r.repoUrl && <a href={r.repoUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm text-cyan hover:underline"><GitBranch size={14} />{t('source')}</a>}
              {owned && (
                <div className="mt-4 rounded-lg border border-ok/20 bg-ok/5 p-4">
                  <p className="text-sm font-semibold">{t('setup')}</p>
                  <pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-mute">{r.setupGuide}</pre>
                </div>
              )}
            </div>
            <BuyBox productId={r.price?.productId} price={r.price?.price} listPrice={r.price?.listPrice} owned={owned} combos={combos} inPro={r.isProLibrary} />
          </div>
        ))}
      </div>
    </Section>
  );
}
