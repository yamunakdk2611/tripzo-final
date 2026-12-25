'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Send } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Input } from '@/components/common/form';
import { Button } from '@/components/ui/button';
import { contentService } from '@/features/content/services/content';
import { errorMessage } from '@/services/api';

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').max(190, 'That email is too long').email('Enter a valid email address'),
});

export function NewsletterSignup() {
  const pathname = usePathname();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  async function onSubmit({ email }) {
    try {
      await contentService.subscribe(email, pathname.split('/')[1] || 'home');
      toast.success('Thanks! You’re on the Tripzo mailing list.');
      reset();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <div className="grid gap-5 rounded-2xl bg-navy p-5 text-white sm:p-8 lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-16">
      <div>
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Let’s keep in touch!</h2>
        <p className="mt-1 text-base text-haze">Leave your email to hear about new routes, hotels and features.</p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="w-full" aria-label="Newsletter sign-up">
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-0">
          <label className="sr-only" htmlFor="newsletter-email">
            Email address
          </label>
          <Input
            id="newsletter-email"
            type="email"
            autoComplete="email"
            placeholder="Enter your email"
            className="border-white sm:rounded-r-none"
            invalid={!!errors.email}
            {...register('email')}
          />
          <Button type="submit" variant="accent" className="h-12 shrink-0 px-6 text-base sm:rounded-l-none" loading={isSubmitting}>
            {isSubmitting ? null : <Send />}
            Subscribe
          </Button>
        </div>
        {errors.email ? (
          <p role="alert" className="mt-2 text-xs font-semibold text-white">
            {errors.email.message}
          </p>
        ) : null}
      </form>
    </div>
  );
}
