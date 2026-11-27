import type { Metadata } from 'next';
import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';
import { Gift, Share2, Sparkles, Ticket, Users } from 'lucide-react';
import { getCurrentUser } from '@/modules/identity';
import { catalogService } from '@/modules/catalog';
import { INVITED_DISCOUNT_PERCENT, referralService } from '@/modules/growth';
import type { ReferralRewardStatus, ReferralStatus } from '@/modules/growth';
import { ClaimRewardForm } from '@/modules/growth/ui/ClaimRewardForm';
import { CopyField } from '@/modules/growth/ui/CopyField';
import { formatVnd } from '@/shared/lib/format';
import { redirect } from '@/shared/i18n/navigation';
import { localizedPath, siteUrl } from '@/shared/lib/seo';
import { Badge } from '@/shared/ui/primitives';
import type { Locale } from '@/shared/i18n/routing';

/** Trang riêng tư: không cho công cụ tìm kiếm lập chỉ mục hay đi theo link mời */
export const metadata: Metadata = { robots: { index: false, follow: false } };

const referralTone = (s: ReferralStatus) =>
  s === 'REWARDED' ? 'ok' : s === 'QUALIFIED' ? 'cyan' : s === 'VOID' ? 'mute' : 'amber';
const rewardTone = (s: ReferralRewardStatus) =>
  s === 'CLAIMED' ? 'ok' : s === 'VOID' ? 'mute' : 'amber';
/** Thưởng còn nhận được (trùng `VOIDABLE_REWARD_STATUSES` của domain) */
const isClaimable = (r: { kind: string; status: ReferralRewardStatus }) =>
  r.kind === 'SKILL_CHOICE' && (r.status === 'ISSUED' || r.status === 'PENDING');

export default async function ReferralsPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user) {
    return redirect({ href: { pathname: '/login', query: { next: localizedPath(locale, '/referrals') } }, locale });
  }
  const t = await getTranslations('referral');
  const f = await getFormatter();

  const [ov, invited] = await Promise.all([
    referralService.overview(user.id),
    referralService.invitedCoupon(user.id),
  ]);

  const claimable = ov.rewards.filter(isClaimable);
  const claimedSkillIds = [...new Set(ov.rewards.filter((r) => r.skillId).map((r) => r.skillId as string))];
  // Danh sách skill chỉ phụ thuộc TRẦN GIÁ của thưởng, nên chỉ truy vấn một lần cho mọi thưởng đang chờ
  // (mỗi truy vấn tới Turso là một lượt gọi mạng). Thưởng có trần thấp hơn được lọc lại bên dưới.
  const [choices, claimedTitles] = await Promise.all([
    claimable.length ? referralService.rewardableSkills(claimable[0].id, user.id, locale) : Promise.resolve([]),
    claimedSkillIds.length
      ? catalogService.titlesByIds(locale, [], claimedSkillIds).then((r) => r.skills)
      : Promise.resolve([]),
  ]);
  const skillTitle = new Map(claimedTitles.map((s) => [s.id, s.title]));

  const maxReward = formatVnd(ov.maxRewardVnd, locale);
  const inviteUrl = siteUrl() + localizedPath(locale, { pathname: '/register', query: { ref: ov.code } });

  const claimLabels = {
    pick: t('rewardPick'),
    claim: t('rewardClaim'),
    ok: t('claimOk'),
    errors: {
      UNAUTHENTICATED: t('err_UNAUTHENTICATED'),
      REWARD_NOT_FOUND: t('err_REWARD_NOT_FOUND'),
      REWARD_NOT_CLAIMABLE: t('err_REWARD_NOT_CLAIMABLE'),
      REWARD_WRONG_KIND: t('err_REWARD_WRONG_KIND'),
      REWARD_SKILL_NOT_FOUND: t('err_REWARD_SKILL_NOT_FOUND'),
      REWARD_SKILL_TOO_EXPENSIVE: t('err_REWARD_SKILL_TOO_EXPENSIVE', { max: maxReward }),
      REWARD_SKILL_OWNED: t('err_REWARD_SKILL_OWNED'),
    },
  };

  const stats = [
    { label: t('statsTotal'), value: ov.counts.total, tone: 'text-ink' },
    { label: t('statsPending'), value: ov.counts.pending, tone: 'text-amber' },
    { label: t('statsQualified'), value: ov.counts.qualified, tone: 'text-cyan' },
    { label: t('statsRewarded'), value: ov.counts.rewarded, tone: 'text-ok' },
    { label: t('statsVoided'), value: ov.counts.voided, tone: 'text-mute' },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">{t('title')}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mute sm:text-base">{t('lead', { max: maxReward })}</p>

      {/* Mã giới thiệu + đường dẫn mời */}
      <div className="glass-accent mt-8 grid gap-5 p-5 sm:p-6">
        <h2 className="font-display flex items-center gap-2 text-lg font-bold">
          <Share2 size={17} className="text-cyan" />
          {t('myCode')}
        </h2>
        <CopyField label={t('myCode')} value={ov.code} copyLabel={t('copy')} copiedLabel={t('copied')} />
        <CopyField label={t('myLink')} value={inviteUrl} copyLabel={t('copy')} copiedLabel={t('copied')} />
      </div>

      {/* Mã giảm 20% của chính mình (khi tôi cũng được ai đó giới thiệu) */}
      {invited && (
        <div className="glass mt-4 flex items-start gap-3 p-5">
          <Ticket size={18} className="mt-0.5 shrink-0 text-violet" />
          <div className="min-w-0">
            <p className="font-semibold">{t('invitedCouponTitle')}</p>
            <p className="mt-1 break-words text-sm text-mute">
              {t('invitedCouponNote', { percent: INVITED_DISCOUNT_PERCENT, code: invited.code })}
            </p>
          </div>
        </div>
      )}

      {/* Ưu đãi hoạt động thế nào */}
      <section className="mt-10">
        <h2 className="font-display flex items-center gap-2 text-xl font-bold">
          <Sparkles size={18} className="text-violet" />
          {t('howTitle')}
        </h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {[t('how1'), t('how2'), t('how3', { max: maxReward })].map((step, i) => (
            <li key={i} className="glass p-4">
              <Badge tone="cyan">{i + 1}</Badge>
              <p className="mt-2.5 text-sm leading-relaxed text-mute">{step}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Thống kê */}
      <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="glass p-4">
            <p className={`text-2xl font-extrabold tabular-nums ${s.tone}`}>{s.value}</p>
            <p className="mt-1 text-xs leading-snug text-mute">{s.label}</p>
          </div>
        ))}
      </section>

      {/* Thưởng của tôi + khu chọn skill */}
      <section className="mt-10">
        <h2 className="font-display mb-4 flex items-center gap-2 text-xl font-bold">
          <Gift size={18} className="text-ok" />
          {t('rewardTitle')} ({ov.rewards.length})
        </h2>
        {ov.rewards.length === 0 ? (
          <div className="glass p-5 text-sm text-mute">{t('rewardEmpty')}</div>
        ) : (
          <div className="grid gap-4">
            {ov.rewards.map((r) => {
              const cap = r.maxValueVnd ?? ov.maxRewardVnd;
              const open = isClaimable(r);
              return (
                <div key={r.id} className={open ? 'glass-accent p-5' : 'glass p-5'}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold">{t('rewardCap', { max: formatVnd(cap, locale) })}</p>
                    <Badge tone={rewardTone(r.status)}>{t(`rewardStatus_${r.status}` as 'rewardStatus_ISSUED')}</Badge>
                  </div>
                  {r.status === 'CLAIMED' && (
                    <p className="mt-2 break-words text-sm text-mute">
                      {t('rewardClaimed', { skill: skillTitle.get(r.skillId ?? '') ?? r.skillId ?? '' })}
                    </p>
                  )}
                  {r.status === 'VOID' && <p className="mt-2 text-sm text-mute">{t('rewardVoided')}</p>}
                  {open && (
                    <ClaimRewardForm
                      rewardId={r.id}
                      options={choices
                        .filter((s) => s.priceVnd <= cap)
                        .map((s) => ({ skillId: s.skillId, title: s.title, price: formatVnd(s.priceVnd, locale) }))}
                      labels={claimLabels}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Những người đã đăng ký bằng mã của tôi */}
      <section className="mt-10">
        <h2 className="font-display mb-4 flex items-center gap-2 text-xl font-bold">
          <Users size={18} className="text-cyan" />
          {t('listTitle')} ({ov.referrals.length})
        </h2>
        {ov.referrals.length === 0 ? (
          <div className="glass p-5 text-sm text-mute">{t('listEmpty')}</div>
        ) : (
          <ul className="glass divide-y divide-white/5">
            {ov.referrals.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                <span className="min-w-0 text-sm text-mute">
                  {t('invitedAt', { date: f.dateTime(r.createdAt, { dateStyle: 'medium' }) })}
                </span>
                <Badge tone={referralTone(r.status)}>{t(`status_${r.status}` as 'status_PENDING')}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
