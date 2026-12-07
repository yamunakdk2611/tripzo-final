'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Field, Input } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/button';
import { adminService } from '@/features/admin/services/admin';
import { errorMessage } from '@/services/api';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});

export default function AdminLoginPage() {
  const router = useRouter();
  const [submitError, setSubmitError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  async function onSubmit(values) {
    setSubmitError('');
    try {
      await adminService.login(values);
      toast.success('Signed in');
      router.replace('/admin');
      router.refresh();
    } catch (error) {
      setSubmitError(errorMessage(error));
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[linear-gradient(160deg,#12326B_0%,#020522_100%)] px-4 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
        <span className="text-[#12326B]">
          <Logo />
        </span>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-[#12326B]">Admin sign in</h1>
        <p className="mt-1 text-sm text-[#020522]/65">For Tripzo staff only.</p>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" autoComplete="username" invalid={!!errors.email} {...register('email')} />
          </Field>
          <Field label="Password" error={errors.password?.message}>
            <Input type="password" autoComplete="current-password" invalid={!!errors.password} {...register('password')} />
          </Field>
          {submitError ? <Notice tone="danger">{submitError}</Notice> : null}
          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
            Sign in
          </Button>
        </form>
        <Link href="/" className="mt-6 block text-center text-sm font-semibold text-[#1F5FBF] hover:underline">
          Back to the website
        </Link>
      </div>
    </main>
  );
}
