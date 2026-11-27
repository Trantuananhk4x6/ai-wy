import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Search as SearchIcon } from 'lucide-react';
import { catalogService } from '@/modules/catalog';
import type { SearchKind } from '@/modules/catalog/domain/search';
import { OpenAssistantButton } from '@/shared/ui/Motion';
import { formatVnd } from '@/shared/lib/format';
import type { Locale } from '@/shared/i18n/routing';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'search' });
  // Trang kết quả không có nội dung riêng, để máy tìm kiếm index là tạo trang mỏng
  return { title: t('title'), robots: { index: false, follow: true } };
}

const ORDER: SearchKind[] = ['skill', 'course', 'bundle', 'resource', 'post'];

export default async function SearchPage(
  { params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<{ q?: string }> },
) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('search');
  const q = (await searchParams).q?.trim() ?? '';

  const { groups, total } = q ? await catalogService.search(locale, q, 60) : { groups: null, total: 0 };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{t('title')}</h1>

      {/* Form thường, chạy được cả khi JavaScript chưa tải xong */}
      <form action="" method="get" className="mt-5 flex gap-2">
        <label className="glass flex min-w-0 flex-1 items-center gap-2 px-3">
          <SearchIcon size={16} className="shrink-0 text-mute" />
          <input
            name="q" defaultValue={q} placeholder={t('placeholder')} autoFocus
            className="h-11 w-full min-w-0 bg-transparent text-sm outline-none"
          />
        </label>
        <button className="btn btn-primary !min-h-11 text-sm">{t('title')}</button>
      </form>

      {!q && <p className="mt-6 text-sm text-mute">{t('typeToSearch')}</p>}

      {q && (
        <>
          <p className="mt-6 text-sm text-mute">
            {t('resultsFor', { q })} · {t('count', { n: total })}
          </p>

          {total === 0 ? (
            <div className="glass mt-4 p-6">
              <p className="text-sm">{t('empty', { q })}</p>
              <p className="mt-2 text-sm text-mute">{t('emptyHint')}</p>
              {/* Không có kết quả là lúc trợ lý hữu ích nhất: khách mô tả việc, AI gợi ý skill */}
              <div className="mt-4">
                <OpenAssistantButton label={t('askAi')} variant="ghost" prompt={q} />
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-8">
              {ORDER.filter((k) => groups && groups[k].length > 0).map((kind) => (
                <section key={kind}>
                  <h2 className="mb-2 text-sm font-semibold text-mute">
                    {t(`kind_${kind}` as 'kind_skill')} ({groups![kind].length})
                  </h2>
                  <ul className="space-y-2">
                    {groups![kind].map((h) => (
                      <li key={`${h.kind}:${h.id}`}>
                        {/* href tuyệt đối đã kèm locale: dùng <a> thường, không qua Link của next-intl */}
                        <a href={h.url} className="glass block p-4 transition-colors hover:border-white/15">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="font-medium">{h.title}</span>
                            {h.isFree
                              ? <span className="badge border-ok/35 bg-ok/10 text-ok">0đ</span>
                              : h.priceVnd != null && h.priceVnd > 0 && (
                                <span className="shrink-0 text-sm tabular-nums text-mute">{formatVnd(h.priceVnd, locale)}</span>
                              )}
                          </div>
                          {h.summary && <p className="mt-1 line-clamp-2 text-sm text-mute">{h.summary}</p>}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
