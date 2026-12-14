'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { Field, Input, Select, Textarea } from '@/components/common/form';
import { Button } from '@/components/ui/button';
import { EMPTY_PLANNER_FORM, plannerFormSchema } from '@/features/planner/lib/schema';
import { addDays, todayInNepal } from '@/lib/format';
import { INTERESTS, PLANNER_CURRENCIES, PLANNER_LIMITS, TRANSPORT_PREFERENCES, TRAVEL_STYLES } from '@/lib/planner';
import { cn } from '@/lib/utils';

const EXAMPLES = [
  'I want to visit Manang for 5 days from Kathmandu with a budget of NPR 25,000.',
  'A relaxed 4-day trip to Pokhara for two, with a day of paragliding.',
  'One week in Chitwan and Lumbini for a family of four, comfortable hotels.',
];

/** Free-text request plus optional details. Details left empty are read from the description on the server. */
export function PlannerForm({ defaultValues = EMPTY_PLANNER_FORM, disabled = false, generating = false, onSubmit }) {
  const [showDetails, setShowDetails] = useState(Boolean(defaultValues.destination || defaultValues.days));
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({ resolver: zodResolver(plannerFormSchema), defaultValues });
  const request = useWatch({ control, name: 'request' }) || '';
  const today = todayInNepal();

  const submit = handleSubmit(
    (values) => onSubmit(values),
    (fieldErrors) => {
      if (Object.keys(fieldErrors).some((name) => name !== 'request')) setShowDetails(true);
    },
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field
        label="Describe your trip"
        error={errors.request?.message}
        hint={`Where, how long, who’s going and roughly what you’d like to spend. ${request.length}/${PLANNER_LIMITS.requestChars}`}
      >
        <Textarea
          rows={3}
          maxLength={PLANNER_LIMITS.requestChars}
          placeholder={EXAMPLES[0]}
          invalid={!!errors.request}
          disabled={disabled}
          {...register('request')}
        />
      </Field>

      <div className="flex flex-wrap gap-2" aria-label="Example requests">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={disabled}
            onClick={() => setValue('request', example, { shouldValidate: true })}
            className="rounded-full bg-[#E8F4FD] px-3 py-1.5 text-left text-xs font-semibold text-[#012438] transition hover:bg-[#D3EAFB] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0193E8]/25 disabled:opacity-50"
          >
            {example}
          </button>
        ))}
      </div>

      <div className="rounded-2xl ring-1 ring-[#E2E8F0]">
        <button
          type="button"
          aria-expanded={showDetails}
          aria-controls="planner-details"
          onClick={() => setShowDetails((open) => !open)}
          className="flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-sm font-extrabold text-[#012438] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0193E8]/25"
        >
          <span>
            Trip details <span className="font-semibold text-[#17202A]/55">(optional, these override the description)</span>
          </span>
          <ChevronDown className={cn('size-4 shrink-0 transition', showDetails && 'rotate-180')} aria-hidden="true" />
        </button>

        <div id="planner-details" hidden={!showDetails} className="space-y-4 border-t border-[#E2E8F0] p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starting from" error={errors.origin?.message} hint="Leave empty to start in Kathmandu.">
              <Input placeholder="Kathmandu" autoComplete="off" disabled={disabled} invalid={!!errors.origin} {...register('origin')} />
            </Field>
            <Field label="Destination" error={errors.destination?.message}>
              <Input placeholder="Manang" autoComplete="off" disabled={disabled} invalid={!!errors.destination} {...register('destination')} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Days" error={errors.days?.message}>
              <Input
                type="number"
                inputMode="numeric"
                min={PLANNER_LIMITS.minDays}
                max={PLANNER_LIMITS.maxDays}
                placeholder={`1–${PLANNER_LIMITS.maxDays}`}
                disabled={disabled}
                invalid={!!errors.days}
                {...register('days')}
              />
            </Field>
            <Field label="Start date" error={errors.startDate?.message}>
              <Input type="date" min={today} max={addDays(today, PLANNER_LIMITS.daysAheadMax)} disabled={disabled} invalid={!!errors.startDate} {...register('startDate')} />
            </Field>
            <Field label="Travellers" error={errors.travelers?.message}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={PLANNER_LIMITS.maxTravelers}
                placeholder="1"
                disabled={disabled}
                invalid={!!errors.travelers}
                {...register('travelers')}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <Field label="Total budget for the group" error={errors.budget?.message}>
              <Input type="number" inputMode="decimal" min={0} step="any" placeholder="25000" disabled={disabled} invalid={!!errors.budget} {...register('budget')} />
            </Field>
            <Field label="Currency">
              <Select disabled={disabled} {...register('currency')}>
                <option value="">From description</option>
                {PLANNER_CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Travel style">
              <Select disabled={disabled} {...register('style')}>
                <option value="">From description</option>
                {TRAVEL_STYLES.map((style) => (
                  <option key={style.value} value={style.value}>
                    {style.label} · {style.hint}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Getting around">
              <Select disabled={disabled} {...register('transport')}>
                <option value="">From description</option>
                {TRANSPORT_PREFERENCES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Controller
            control={control}
            name="interests"
            render={({ field }) => (
              <fieldset>
                <legend className="mb-1.5 text-[length:var(--tz-label-text,13px)] font-bold text-[#012438]">
                  Interests <span className="font-semibold text-[#17202A]/55">(up to {PLANNER_LIMITS.maxInterests})</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {INTERESTS.map((interest) => {
                    const selected = field.value.includes(interest.value);
                    const full = !selected && field.value.length >= PLANNER_LIMITS.maxInterests;
                    return (
                      <button
                        key={interest.value}
                        type="button"
                        aria-pressed={selected}
                        disabled={disabled || full}
                        onClick={() =>
                          field.onChange(selected ? field.value.filter((value) => value !== interest.value) : [...field.value, interest.value])
                        }
                        className={cn(
                          'rounded-full px-3.5 py-2 text-xs font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0193E8]/25 disabled:opacity-45',
                          selected ? 'bg-[#012438] text-white ring-[#012438]' : 'bg-white text-[#012438] ring-[#E2E8F0] hover:bg-[#E8F4FD]',
                        )}
                      >
                        {interest.label}
                      </button>
                    );
                  })}
                </div>
                {errors.interests ? (
                  <span role="alert" className="mt-1.5 block text-xs font-semibold text-red-600">
                    {errors.interests.message}
                  </span>
                ) : null}
              </fieldset>
            )}
          />
        </div>
      </div>

      <Button type="submit" variant="accent" size="lg" className="w-full sm:w-auto" disabled={disabled} loading={generating}>
        <Sparkles /> {generating ? 'Planning your trip…' : 'Plan my trip'}
      </Button>
    </form>
  );
}
