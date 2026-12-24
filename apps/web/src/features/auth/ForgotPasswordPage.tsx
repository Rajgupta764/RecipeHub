import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { api, getErrorMessage } from '../../lib/api';
import { AuthLayout } from './AuthLayout';

const schema = z.object({
  email: z.email('Enter a valid email address'),
});

type Values = z.infer<typeof schema>;

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setServerError(null);
    try {
      await api.post('/auth/forgot-password', values);
      setSent(true);
    } catch (err) {
      setServerError(getErrorMessage(err));
    }
  }

  return (
    <AuthLayout
      eyebrow="Account recovery"
      headline={
        <>
          Back to <span className="italic text-accent-green">cooking</span>
        </>
      }
      description="We'll email you a secure link so you can choose a new password."
      benefits={[
        'Reset links expire after one hour',
        'All other sessions are signed out for safety',
        'Your recipes, plans and orders stay untouched',
      ]}
      cardTitle="Forgot password"
      cardDescription="Enter the email linked to your RecipeHub account."
      footer={
        <>
          Remembered it?{' '}
          <Link to="/login" className="font-semibold text-forest-deep hover:text-accent-green">
            Back to log in
          </Link>
        </>
      }
    >
      {serverError && (
        <p role="alert" className="mt-4 rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
          {serverError}
        </p>
      )}
      {sent ? (
        <p role="status" className="mt-6 rounded-xl bg-tint px-4 py-4 text-sm text-forest-deep">
          If an account exists for that email, a reset link is on its way. Check your inbox and spam
          folder.
        </p>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            error={errors.email?.message}
            {...register('email')}
          />
          <Button type="submit" className="w-full" loading={isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
