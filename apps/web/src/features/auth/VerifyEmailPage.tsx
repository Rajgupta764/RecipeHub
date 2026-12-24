import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { api, getErrorMessage } from '../../lib/api';
import { useAuth } from './authStore';

type State = 'working' | 'verified' | 'failed';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const started = useRef(false);
  const [state, setState] = useState<State>(token ? 'working' : 'failed');
  const [error, setError] = useState<string | null>(
    token ? null : 'This verification link is missing its token.',
  );

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    api
      .post<{ verified: true; emailVerifiedAt: string }>('/auth/verify-email/confirm', { token })
      .then((res) => {
        const { user, setUser } = useAuth.getState();
        if (user) setUser({ ...user, emailVerifiedAt: res.data.emailVerifiedAt });
        setState('verified');
      })
      .catch((err) => {
        setError(getErrorMessage(err));
        setState('failed');
      });
  }, [token]);

  return (
    <AuthLayout
      eyebrow="Email verification"
      headline={
        <>
          You're <span className="italic text-accent-green">confirmed</span>
        </>
      }
      description="Verifying your email keeps your account recoverable and secure."
      benefits={[
        'Reset your password if you ever forget it',
        'Get order updates sent to your inbox',
        'Full access to your RecipeHub profile',
      ]}
      cardTitle="Verify email"
      cardDescription="We're checking your verification link."
      footer={
        <Link to="/" className="font-semibold text-forest-deep hover:text-accent-green">
          Go to Discover
        </Link>
      }
    >
      {state === 'working' && (
        <p role="status" className="mt-6 rounded-xl bg-tint px-4 py-4 text-sm text-forest-deep">
          Verifying your email address…
        </p>
      )}
      {state === 'verified' && (
        <p
          role="status"
          className="mt-6 flex items-start gap-3 rounded-xl bg-tint px-4 py-4 text-sm text-forest-deep"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent-green" aria-hidden />
          Your email address is verified. You're all set.
        </p>
      )}
      {state === 'failed' && (
        <div role="alert" className="mt-6 rounded-xl bg-terracotta/10 px-4 py-4 text-sm text-terracotta">
          <p className="flex items-start gap-3">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            {error ?? 'We could not verify this link.'}
          </p>
          <p className="mt-2 pl-8">
            Sign in and use “Resend verification” if you need a fresh link. Links expire after 24
            hours.
          </p>
        </div>
      )}
    </AuthLayout>
  );
}
