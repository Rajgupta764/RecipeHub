import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../features/auth/authStore';

export function EmailVerificationBanner() {
  const user = useAuth((s) => s.user);
  const status = useAuth((s) => s.status);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  if (status !== 'authenticated' || !user || user.emailVerifiedAt) return null;

  async function resend() {
    if (!user || busy) return;
    setBusy(true);
    try {
      await api.post('/auth/verify-email/request', { email: user.email });
      setSent(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-b border-terracotta/20 bg-terracotta/5">
      <div className="container-page flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
        <p className="flex items-center gap-2 text-forest-deep">
          <MailCheck className="h-4 w-4 shrink-0 text-terracotta" aria-hidden />
          {sent ? (
            <>Verification email sent to {user.email}. Check your inbox.</>
          ) : (
            <>
              Please verify your email address ({user.email}) to keep your account recoverable.
            </>
          )}
        </p>
        {!sent && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void resend()}
            className="cursor-pointer text-xs font-semibold text-terracotta underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? 'Sending…' : 'Resend verification'}
          </button>
        )}
      </div>
    </div>
  );
}
