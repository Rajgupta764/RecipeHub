import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Mail } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { api, getErrorMessage, setAccessToken } from '../../lib/api';
import { useAuth } from '../auth/authStore';

const passwordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Enter your current password')
      .max(128, 'Max 128 characters'),
    newPassword: z
      .string()
      .min(8, 'At least 8 characters')
      .max(128, 'Max 128 characters')
      .regex(/^(?=.*[A-Za-z])(?=.*\d)/, 'Include at least one letter and one number'),
    confirmPassword: z.string(),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

const emailSchema = z.object({
  newEmail: z.email('Enter a valid email address').max(255, 'Max 255 characters'),
  currentPassword: z
    .string()
    .min(1, 'Enter your current password')
    .max(128, 'Max 128 characters'),
});

type PasswordValues = z.infer<typeof passwordSchema>;
type EmailValues = z.infer<typeof emailSchema>;

export function AccountSettings() {
  const user = useAuth((s) => s.user);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
  });
  const emailForm = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
  });

  if (!user) return null;
  const currentEmail = user.email;

  async function submitPassword(values: PasswordValues) {
    setPasswordError(null);
    setPasswordSuccess(null);
    try {
      const res = await api.post<{ accessToken: string }>('/auth/change-password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      setAccessToken(res.data.accessToken);
      passwordForm.reset();
      setPasswordSuccess('Password updated. Other devices have been signed out.');
    } catch (err) {
      setPasswordError(getErrorMessage(err));
    }
  }

  async function submitEmail(values: EmailValues) {
    setEmailError(null);
    setEmailSuccess(null);
    const newEmail = values.newEmail.trim().toLowerCase();
    if (newEmail === currentEmail.toLowerCase()) {
      emailForm.setError('newEmail', { message: 'This is already your email address' });
      return;
    }
    try {
      await api.post('/auth/change-email/request', {
        newEmail,
        currentPassword: values.currentPassword,
      });
      emailForm.reset();
      setEmailSuccess(
        `Verification link sent to ${newEmail}. Your email stays the same until you confirm it.`,
      );
    } catch (err) {
      setEmailError(getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-xl font-semibold text-ink-deep">Account & security</h2>
        <p className="mt-1 text-sm text-muted-grey">
          Update the email and password you use to sign in.
        </p>
      </div>

      <section className="rounded-panel border border-forest/10 bg-card p-6 shadow-soft">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint text-forest-deep">
            <Mail className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h3 className="font-heading text-lg font-semibold text-ink-deep">Change email</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-grey">
              We&apos;ll send a verification link to the new address. Your current email stays
              active until you confirm it.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-start justify-between gap-4 rounded-xl bg-tint px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-grey">
              Current email
            </p>
            <p className="mt-0.5 break-all text-sm font-semibold text-ink-deep">{user.email}</p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
              user.emailVerifiedAt
                ? 'bg-accent-green/15 text-forest-deep'
                : 'bg-terracotta/10 text-terracotta'
            }`}
          >
            {user.emailVerifiedAt ? 'Verified' : 'Unverified'}
          </span>
        </div>

        {emailError && (
          <p role="alert" className="mt-4 rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
            {emailError}
          </p>
        )}
        {emailSuccess && (
          <p role="status" className="mt-4 rounded-xl bg-tint px-4 py-3 text-sm text-forest-deep">
            {emailSuccess}
          </p>
        )}

        <form
          onSubmit={emailForm.handleSubmit(submitEmail)}
          noValidate
          className="mt-5 space-y-4"
        >
          <TextField
            label="New email"
            type="email"
            autoComplete="email"
            placeholder="new@example.com"
            error={emailForm.formState.errors.newEmail?.message}
            {...emailForm.register('newEmail')}
          />
          <TextField
            label="Current password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your current password"
            hint="Confirms this change is really you"
            error={emailForm.formState.errors.currentPassword?.message}
            {...emailForm.register('currentPassword')}
          />
          <Button type="submit" loading={emailForm.formState.isSubmitting}>
            Send verification link
          </Button>
        </form>
      </section>

      <section className="rounded-panel border border-forest/10 bg-card p-6 shadow-soft">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint text-forest-deep">
            <KeyRound className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h3 className="font-heading text-lg font-semibold text-ink-deep">Change password</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-grey">
              Other devices will be signed out for safety. You&apos;ll stay signed in here.
            </p>
          </div>
        </div>

        {passwordError && (
          <p role="alert" className="mt-5 rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
            {passwordError}
          </p>
        )}
        {passwordSuccess && (
          <p role="status" className="mt-5 rounded-xl bg-tint px-4 py-3 text-sm text-forest-deep">
            {passwordSuccess}
          </p>
        )}

        <form
          onSubmit={passwordForm.handleSubmit(submitPassword)}
          noValidate
          className="mt-5 space-y-4"
        >
          <TextField
            label="Current password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your current password"
            error={passwordForm.formState.errors.currentPassword?.message}
            {...passwordForm.register('currentPassword')}
          />
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            hint="At least 8 characters, with a letter and a number"
            error={passwordForm.formState.errors.newPassword?.message}
            {...passwordForm.register('newPassword')}
          />
          <TextField
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat your new password"
            error={passwordForm.formState.errors.confirmPassword?.message}
            {...passwordForm.register('confirmPassword')}
          />
          <Button type="submit" loading={passwordForm.formState.isSubmitting}>
            Update password
          </Button>
        </form>
      </section>
    </div>
  );
}
