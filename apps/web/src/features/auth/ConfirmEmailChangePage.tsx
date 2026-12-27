import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { api, getErrorMessage } from '../../lib/api';
import { useAuth } from './authStore';

type State = 'working' | 'changed' | 'failed';

export function ConfirmEmailChangePage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const started = useRef(false);
  const user = useAuth((s) => s.user);
  const [state, setState] = useState<State>(token ? 'working' : 'failed');
  const [changedEmail, setChangedEmail] = useState('');
  const [error, setError] = useState<string | null>(
    token ? null : 'This email change link is missing its token.',
  );

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    api
      .post<{ changed: true; email: string; emailVerifiedAt: string }>(
        '/auth/change-email/confirm',
        { token },
      )
      .then((res) => {
        const { user: current, setUser } = useAuth.getState();
        if (current) {
          setUser({
            ...current,
            email: res.data.email,
            emailVerifiedAt: res.data.emailVerifiedAt,
          });
        }
        setChangedEmail(res.data.email);
        setState('changed');
      })
      .catch((err) => {
        setError(getErrorMessage(err));
        setState('failed');
      });
  }, [token]);

  const footer = user ? (
    <Link
      to={`/profile/${user.username}`}
      className="font-semibold text-forest-deep hover:text-accent-green"
    >
      Back to profile
    </Link>
  ) : (
    <Link to="/login" className="font-semibold text-forest-deep hover:text-accent-green">
      Log in with your new email
    </Link>
  );

  return (
    <AuthLayout
      eyebrow="Email change"
      headline={
        <>
          New inbox, <span className="italic text-accent-green">same kitchen</span>
        </>
      }
      description="Confirming your new address keeps your account secure and recoverable."
      benefits={[
        'Your new email is verified as soon as you confirm',
        'Use the new email the next time you log in',
        'Your recipes, plans and orders stay untouched',
      ]}
      cardTitle="Confirm email change"
      cardDescription="We're checking your email change link."
      footer={footer}
    >
      {state === 'working' && (
        <p role="status" className="mt-6 rounded-xl bg-tint px-4 py-4 text-sm text-forest-deep">
          Confirming your new email address…
        </p>
      )}
      {state === 'changed' && (
        <p
          role="status"
          className="mt-6 flex items-start gap-3 rounded-xl bg-tint px-4 py-4 text-sm text-forest-deep"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent-green" aria-hidden />
          Your email address is now {changedEmail}. Use it the next time you log in.
        </p>
      )}
      {state === 'failed' && (
        <div
          role="alert"
          className="mt-6 rounded-xl bg-terracotta/10 px-4 py-4 text-sm text-terracotta"
        >
          <p className="flex items-start gap-3">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            {error ?? 'We could not confirm this email change.'}
          </p>
          <p className="mt-2 pl-8">
            Email change links expire after one hour. Request a fresh link from your profile.
          </p>
        </div>
      )}
    </AuthLayout>
  );
}
