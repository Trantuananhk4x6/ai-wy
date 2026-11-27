import type { Metadata } from 'next';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { AuthForm } from '@/modules/identity/ui/AuthForm';
import { Link } from '@/shared/i18n/navigation';
import type { Locale } from '@/shared/i18n/routing';

export const metadata: Metadata = { robots: { index: false } };

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ next?: string; oauth_error?: string; provider?: string }>;
}) {
  const { locale } = await params;
  const { next, oauth_error, provider } = await searchParams;
  setRequestLocale(locale);
  const m = (await getMessages()) as { auth: Record<string, string> };
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="glass p-8">
        <h1 className="text-2xl font-extrabold">{m.auth.login}</h1>
        <div className="mt-6">
          <AuthForm mode="login" t={m.auth} next={next} locale={locale} oauthError={oauth_error} oauthProvider={provider} />
        </div>
        <p className="mt-6 text-center text-sm text-mute">
          {m.auth.noAccount}{' '}
          <Link href={{ pathname: '/register', query: next ? { next } : {} }} className="text-cyan hover:underline">
            {m.auth.register}
          </Link>
        </p>
      </div>
    </div>
  );
}
