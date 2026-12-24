import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { api, getErrorMessage } from '../../lib/api';
import { AuthLayout } from './AuthLayout';

const schema = z
  .object({
    password: z
      .string()
      .min(8, 'At least 8 characters')
      .regex(/^(?=.*[A-Za-z])(?=.*\d)/, 'Include at least one letter and one number'),
    confirm: z.string(),
  })
  .refine((values) => values.password === values.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match',
  });

type Values = z.infer<typeof schema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setServerError(null);
    try {
      await api.post('/auth/reset-password', { token, password: values.password });
      setDone(true);
    } catch (err) {
      setServerError(getErrorMessage(err));
    }
  }

  return (
    <AuthLayout
      eyebrow="Choose a new password"
      headline={
        <>
          Fresh start, <span className="italic text-accent-green">same kitchen</span>
        </>
      }
      description="Pick a strong password you haven't used before."
      benefits={[
        'Use at least 8 characters with a letter and a number',
        'Existing sessions will be signed out',
        'Log back in with your new password',
      ]}
      cardTitle="Reset password"
      cardDescription="Your reset link works once and expires after one hour."
      footer={
        <Link to="/login" className="font-semibold text-forest-deep hover:text-accent-green">
          Back to log in
        </Link>
      }
    >
      {!token ? (
        <p role="alert" className="mt-6 rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
          This reset link is missing its token. Request a new one from the forgot password page.
        </p>
      ) : done ? (
        <>
          <p role="status" className="mt-6 rounded-xl bg-tint px-4 py-4 text-sm text-forest-deep">
            Your password has been reset and existing sessions were signed out.
          </p>
          <Link
            to="/login"
            className="mt-4 inline-block text-sm font-semibold text-forest-deep hover:text-accent-green"
          >
            Log in with your new password
          </Link>
        </>
      ) : (
        <>
          {serverError && (
            <p role="alert" className="mt-4 rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
              {serverError}
            </p>
          )}
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
            <TextField
              label="New password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              hint="At least 8 characters, with a letter and a number"
              error={errors.password?.message}
              {...register('password')}
            />
            <TextField
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              error={errors.confirm?.message}
              {...register('confirm')}
            />
            <Button type="submit" className="w-full" loading={isSubmitting}>
              Reset password
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
