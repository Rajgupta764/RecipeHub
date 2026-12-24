import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { getErrorMessage } from '../../lib/api';
import { useAuth } from './authStore';
import { AuthLayout } from './AuthLayout';

const loginSchema = z.object({
  emailOrUsername: z.string().min(1, 'Enter your email or username'),
  password: z.string().min(1, 'Enter your password'),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const login = useAuth((s) => s.login);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  const from = (location.state as { from?: string } | null)?.from ?? '/';

  async function onSubmit(values: LoginValues) {
    setServerError(null);
    try {
      await login(values.emailOrUsername, values.password);
      navigate(from, { replace: true });
    } catch (err) {
      setServerError(getErrorMessage(err));
    }
  }

  return (
    <AuthLayout
      eyebrow="Welcome back"
      headline={
        <>
          Good to see <span className="italic text-accent-green">you</span> again
        </>
      }
      description="Your saved recipes, meal plans and followers are exactly where you left them."
      benefits={[
        'Save recipes to your own cookbook',
        'Plan the week in a couple of minutes',
        'Follow cooks and join the conversation',
      ]}
      cardTitle="Log in"
      cardDescription="Pick up where you left off — your recipes and plans await."
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-semibold text-forest-deep hover:text-accent-green">
            Create an account
          </Link>
        </>
      }
    >
      {serverError && (
        <p role="alert" className="mt-4 rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
          {serverError}
        </p>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
        <TextField
          label="Email or username"
          autoComplete="username"
          placeholder="you@example.com"
          error={errors.emailOrUsername?.message}
          {...register('emailOrUsername')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          error={errors.password?.message}
          {...register('password')}
        />
        <div className="text-right">
          <Link
            to="/forgot-password"
            className="text-sm font-semibold text-forest-deep hover:text-accent-green"
          >
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="w-full" loading={isSubmitting}>
          Log in
        </Button>
      </form>
    </AuthLayout>
  );
}
