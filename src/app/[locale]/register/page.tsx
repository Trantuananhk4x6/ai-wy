import type { Metadata } from 'next';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { Gift } from 'lucide-react';
import { AuthForm } from '@/modules/identity/ui/AuthForm';
import { isValidReferralCode, normalizeReferralCode } from '@/modules/growth/domain/referral-code';
import { Link } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';

export const metadata: Metadata = { robots: { index: false } };

export default async function RegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ next?: string; oauth_error?: string; provider?: string; ref?: string }>;
}) {
  const { locale } = await params;
  const { next, oauth_error, provider, ref } = await searchParams;
  setRequestLocale(locale);
  const m = (await getMessages()) as { auth: Record<string, string> };
  const t = await getTranslations('auth');

  // Link mời `/register?ref=MA` (FR-GRW-01): chỉ giữ mã đúng dạng do hệ thống sinh ra.
  // Việc tra mã có thật hay không do `referralService.recordSignup` làm lúc đăng ký.
  const refCode = typeof ref === 'string' ? normalizeReferralCode(ref) : '';
  const referralCode = isValidReferralCode(refCode) ? refCode : undefined;

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="glass p-8">
        <h1 className="text-2xl font-extrabold">{m.auth.register}</h1>
        {referralCode && (
          <p className="mt-4 flex items-start gap-2.5 rounded-lg border border-ok/35 bg-ok/10 p-3 text-sm text-ok" role="status">
            <Gift size={16} className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{t('referredBy', { name: referralCode })}</span>
          </p>
        )}
        <div className="mt-6">
          <AuthForm
            mode="register"
            t={m.auth}
            next={next}
            locale={locale}
            oauthError={oauth_error}
            oauthProvider={provider}
            referralCode={referralCode}
          />
        </div>
        <p className="mt-6 text-center text-sm text-mute">
          {m.auth.hasAccount}{' '}
          <Link href="/login" className="text-cyan hover:underline">
            {m.auth.login}
          </Link>
        </p>
      </div>
    </div>
  );
}
