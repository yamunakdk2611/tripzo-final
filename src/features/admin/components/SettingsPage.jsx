'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Field, Input } from '@/components/common/form';
import { ErrorState, LoadingState, Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { adminService } from '@/features/admin/services/admin';
import { useRequest } from '@/hooks/useRequest';
import { errorMessage } from '@/services/api';
import { endpoints } from '@/services/endpoints';

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your name'),
  email: z.string().trim().email('Enter a valid email'),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(12, 'Use at least 12 characters').max(200, 'Too long'),
    confirmPassword: z.string(),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords don’t match',
  });

function ProfileForm({ profile }) {
  const [submitError, setSubmitError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(profileSchema), defaultValues: { fullName: profile.fullName, email: profile.email } });

  async function onSubmit(values) {
    setSubmitError('');
    try {
      await adminService.updateProfile(values);
      toast.success('Profile saved');
    } catch (error) {
      const message = errorMessage(error);
      setSubmitError(message);
      toast.error(message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Field label="Full name" error={errors.fullName?.message}>
        <Input autoComplete="name" invalid={!!errors.fullName} {...register('fullName')} />
      </Field>
      <Field label="Email" error={errors.email?.message}>
        <Input type="email" autoComplete="email" invalid={!!errors.email} {...register('email')} />
      </Field>
      {submitError ? <Notice tone="danger">{submitError}</Notice> : null}
      <Button type="submit" loading={isSubmitting}>
        Save profile
      </Button>
    </form>
  );
}

function PasswordForm() {
  const [submitError, setSubmitError] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' } });

  async function onSubmit({ currentPassword, newPassword }) {
    setSubmitError('');
    try {
      await adminService.changePassword({ currentPassword, newPassword });
      toast.success('Password changed');
      reset();
    } catch (error) {
      const message = errorMessage(error);
      setSubmitError(message);
      toast.error(message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Field label="Current password" error={errors.currentPassword?.message}>
        <Input type="password" autoComplete="current-password" invalid={!!errors.currentPassword} {...register('currentPassword')} />
      </Field>
      <Field label="New password" error={errors.newPassword?.message} hint="At least 12 characters.">
        <Input type="password" autoComplete="new-password" invalid={!!errors.newPassword} {...register('newPassword')} />
      </Field>
      <Field label="Confirm new password" error={errors.confirmPassword?.message}>
        <Input type="password" autoComplete="new-password" invalid={!!errors.confirmPassword} {...register('confirmPassword')} />
      </Field>
      {submitError ? <Notice tone="danger">{submitError}</Notice> : null}
      <Button type="submit" loading={isSubmitting}>
        Change password
      </Button>
    </form>
  );
}

/** Child and infant prices, as a share of the adult fare. Other pricing settings are left as they are. */
function FareRatesForm({ rates }) {
  const [values, setValues] = useState({ childFarePercent: String(rates.childFarePercent), infantFarePercent: String(rates.infantFarePercent) });
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (name) => (event) => setValues((current) => ({ ...current, [name]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setSubmitError('');
    try {
      await adminService.save('PUT', endpoints.admin.pricing, {
        flight: { childFarePercent: Number(values.childFarePercent), infantFarePercent: Number(values.infantFarePercent) },
      });
      toast.success('Fare rates saved');
    } catch (error) {
      const message = errorMessage(error);
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Child fare (% of the adult fare)">
        <Input type="number" required min="0" max="100" step="0.01" value={values.childFarePercent} onChange={set('childFarePercent')} />
      </Field>
      <Field label="Infant fare (% of the adult fare)">
        <Input type="number" required min="0" max="100" step="0.01" value={values.infantFarePercent} onChange={set('infantFarePercent')} />
      </Field>
      {submitError ? <Notice tone="danger">{submitError}</Notice> : null}
      <Button type="submit" loading={saving}>
        Save fare rates
      </Button>
    </form>
  );
}

export default function SettingsPage() {
  const pricing = useRequest(() => adminService.list(endpoints.admin.pricing), []);
  const { data, error, loading, reload } = useRequest(() => adminService.profile(), []);

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-navy">Settings</h1>
      <p className="mt-1 text-sm text-ink/65">Your administrator profile, password and flight fare rates.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl bg-white p-6 ring-1 ring-line">
          <h2 className="mb-4 text-lg font-bold text-navy">Profile</h2>
          {loading ? <LoadingState rows={2} /> : null}
          {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
          {data ? <ProfileForm profile={data} /> : null}
        </section>
        <section className="rounded-2xl bg-white p-6 ring-1 ring-line">
          <h2 className="mb-4 text-lg font-bold text-navy">Password</h2>
          <PasswordForm />
        </section>
        <section className="rounded-2xl bg-white p-6 ring-1 ring-line">
          <h2 className="mb-4 text-lg font-bold text-navy">Child and infant fares</h2>
          {pricing.loading ? <LoadingState rows={2} /> : null}
          {pricing.error ? <ErrorState message={errorMessage(pricing.error)} onRetry={pricing.reload} /> : null}
          {pricing.data ? <FareRatesForm rates={pricing.data.flight} /> : null}
        </section>
      </div>
    </div>
  );
}
