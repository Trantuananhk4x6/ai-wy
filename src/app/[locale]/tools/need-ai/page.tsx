import type { Metadata } from 'next';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { catalogService } from '@/modules/catalog';
import { NeedAiTool } from '@/modules/marketing/ui/NeedAiTool';
import { alternates, localizedPath } from '@/shared/lib/seo';
import type { Locale } from '@/shared/i18n/routing';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const m = (await getMessages({ locale })) as { tool: Record<string, string> };
  return { title: m.tool.title, description: m.tool.desc, alternates: alternates(locale, { vi: '/tools/need-ai', en: '/tools/need-ai' }) };
}

export default async function NeedAiPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const m = (await getMessages()) as { tool: Record<string, string> };
  const skills = (await catalogService.listSkills(locale)).filter((s) => s.accessMode === 'FREE').slice(0, 3);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold sm:text-4xl">{m.tool.title}</h1>
      <p className="mt-3 text-mute">{m.tool.desc}</p>
      <div className="mt-8">
        <NeedAiTool t={m.tool} locale={locale} suggestions={skills.map((s) => ({ title: s.title, url: localizedPath(locale, { pathname: '/skills/[slug]', params: { slug: s.slug } }) }))} />
      </div>
    </div>
  );
}
