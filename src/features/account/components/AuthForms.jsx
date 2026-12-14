'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Field, Input } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { accountService } from '@/features/account/services/account';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(12, 'Use at least 12 characters').max(200, 'Too long'),
});

function AuthForm({ mode }) {
  const { refresh } = useCustomer();
  const [submitError, setSubmitError] = useState('');
  const isLogin = mode === 'login';
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(isLogin ? loginSchema : registerSchema), defaultValues: { fullName: '', email: '', password: '' } });

  async function onSubmit(values) {
    setSubmitError('');
    try {
      if (isLogin) await accountService.login(values);
      else await accountService.register(values);
      toast.success(isLogin ? 'Signed in' : 'Account created');
      await refresh();
    } catch (error) {
      const message = errorMessage(error);
      setSubmitError(message);
      toast.error(message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {!isLogin ? (
        <Field label="Full name" error={errors.fullName?.message}>
          <Input autoComplete="name" invalid={!!errors.fullName} {...register('fullName')} />
        </Field>
      ) : null}
      <Field label="Email" error={errors.email?.message}>
        <Input type="email" autoComplete="email" invalid={!!errors.email} {...register('email')} />
      </Field>
      <Field label="Password" error={errors.password?.message} hint={isLogin ? undefined : 'At least 12 characters.'}>
        <Input type="password" autoComplete={isLogin ? 'current-password' : 'new-password'} invalid={!!errors.password} {...register('password')} />
      </Field>
      {submitError ? <Notice tone="danger">{submitError}</Notice> : null}
      <Button type="submit" variant="accent" size="lg" className="w-full" loading={isSubmitting}>
        {isLogin ? 'Sign in' : 'Create account'}
      </Button>
    </form>
  );
}

export function AuthPanel() {
  const [mode, setMode] = useState('login');
  const tab = (value, label) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === value}
      onClick={() => setMode(value)}
      className={cn('flex-1 rounded-xl px-4 py-2.5 text-sm font-bold transition', mode === value ? 'bg-white text-[#012438] shadow-sm' : 'text-[#17202A]/60 hover:text-[#012438]')}
    >
      {label}
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-md rounded-3xl bg-white p-6 shadow-[0_24px_60px_-34px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0] sm:p-8">
      <div role="tablist" aria-label="Account" className="mb-6 flex gap-1 rounded-2xl bg-[#E8F4FD] p-1">
        {tab('login', 'Sign in')}
        {tab('register', 'Create account')}
      </div>
      <AuthForm key={mode} mode={mode} />
    </div>
  );
}
