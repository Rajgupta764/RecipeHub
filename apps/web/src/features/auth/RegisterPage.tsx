import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { getErrorMessage } from '../../lib/api';
import { useAuth } from './authStore';
import { AuthLayout } from './AuthLayout';

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(50),
  username: z
    .string()
    .min(3, 'At least 3 characters')
    .max(30)
    .regex(/^[a-z0-9_]+$/, 'Lowercase letters, numbers and _ only'),
  email: z.email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'At least 8 characters')
    .regex(/^(?=.*[A-Za-z])(?=.*\d)/, 'Include at least one letter and one number'),
});

type RegisterValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const registerUser = useAuth((s) => s.register);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) });

  async function onSubmit(values: RegisterValues) {
    setServerError(null);
    try {
      await registerUser(values);
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(getErrorMessage(err));
    }
  }

  return (
    <AuthLayout
      eyebrow="Join RecipeHub"
      headline={
        <>
          Your kitchen, <span className="italic text-accent-green">discovered</span>
        </>
      }
      description="Create a free account and start sharing what you cook with a community that cares."
      benefits={[
        'Publish your own recipes in minutes',
        'Track ratings, likes and who cooks them',
        'Build your weekly meal plan automatically',
      ]}
      cardTitle="Create account"
      cardDescription="Save recipes, plan meals and share your kitchen with the community."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-forest-deep hover:text-accent-green">
            Log in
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
          label="Full name"
          autoComplete="name"
          placeholder="Ada Lovelace"
          error={errors.name?.message}
          {...register('name')}
        />
        <TextField
          label="Username"
          autoComplete="username"
          placeholder="ada_cooks"
          hint="3–30 chars: a-z, 0-9, _"
          error={errors.username?.message}
          {...register('username')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          hint="At least 8 characters, with a letter and a number"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" className="w-full" loading={isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
