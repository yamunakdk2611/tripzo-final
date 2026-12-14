'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Field, Input, Select } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { PASSENGER_LABELS } from '@/features/flights/lib/display';
import { todayInNepal } from '@/lib/format';

const PHONE = /^\+?[0-9 ()-]{7,20}$/;
// Letters from any script (Nepali names included), spaces, apostrophes, dots and hyphens; the API applies the same rule.
const NAME = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u;
const DOCUMENT = /^[A-Za-z0-9 /-]+$/;

const DOCUMENT_TYPES = [
  { value: 'citizenship', label: 'Citizenship certificate' },
  { value: 'passport', label: 'Passport' },
  { value: 'national_id', label: 'National ID card' },
  { value: 'other', label: 'Other photo ID' },
];

const AGE_RULES = {
  ADULT: { test: (age) => age >= 12, message: 'Adults must be 12 or older on the travel date' },
  CHILD: { test: (age) => age >= 2 && age <= 11, message: 'Children must be 2–11 on the travel date' },
  INFANT: { test: (age) => age < 2, message: 'Infants must be under 2 on the travel date' },
};

function ageOn(dateOfBirth, travelDate) {
  const [by, bm, bd] = dateOfBirth.split('-').map(Number);
  const [ty, tm, td] = travelDate.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

const name = (label) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label} as on the ID`)
    .max(90, 'Use 90 characters or fewer')
    .regex(NAME, 'Use letters, spaces, apostrophes, dots and hyphens');

function buildSchema({ travelDate, lastDate, international }) {
  const passenger = z
    .object({
      type: z.enum(['ADULT', 'CHILD', 'INFANT']),
      firstName: name('first name'),
      lastName: name('last name'),
      dateOfBirth: z.string().min(1, 'Enter the date of birth'),
      gender: z.enum(['male', 'female', 'other'], { errorMap: () => ({ message: 'Choose one' }) }),
      nationality: z.string().trim().min(2, 'Enter the nationality').max(80).regex(NAME, 'Use letters only'),
      documentType: z.string(),
      documentNumber: z.string().trim().max(40, 'Use 40 characters or fewer'),
      documentCountry: z.string().trim().max(80),
      documentExpiry: z.string(),
    })
    .superRefine((value, context) => {
      const issue = (path, message) => context.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
      if (value.dateOfBirth) {
        if (value.dateOfBirth > todayInNepal()) issue('dateOfBirth', 'The date of birth can’t be in the future');
        else if (!AGE_RULES[value.type].test(ageOn(value.dateOfBirth, travelDate))) issue('dateOfBirth', AGE_RULES[value.type].message);
      }
      const number = value.documentNumber;
      if (number && (number.length < 5 || !DOCUMENT.test(number))) issue('documentNumber', 'Use 5–40 letters, digits, spaces, / or -');
      if (international) {
        if (!number) issue('documentNumber', 'Enter the passport number');
        if (value.documentCountry.length < 2 || !NAME.test(value.documentCountry)) issue('documentCountry', 'Enter the issuing country');
        if (!value.documentExpiry) issue('documentExpiry', 'Enter the expiry date');
        else if (value.documentExpiry <= lastDate) issue('documentExpiry', 'The passport must be valid after your last flight');
        return;
      }
      if (value.type === 'ADULT' && !value.documentType) issue('documentType', 'Choose an ID type');
      if (value.type === 'ADULT' && !number) issue('documentNumber', 'Adults need an ID number');
      if (number && !value.documentType) issue('documentType', 'Choose the ID type');
    });

  return z.object({
    contactEmail: z.string().trim().email('Enter a valid email').max(254),
    contactPhone: z.string().trim().regex(PHONE, 'Enter a valid phone number, e.g. 98XXXXXXXX'),
    passengers: z.array(passenger),
  });
}

function emptyPassenger(type) {
  return {
    type,
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    gender: '',
    nationality: '',
    documentType: '',
    documentNumber: '',
    documentCountry: '',
    documentExpiry: '',
  };
}

export function passengerTypes({ adults, children, infants }) {
  return [...Array(adults).fill('ADULT'), ...Array(children).fill('CHILD'), ...Array(infants).fill('INFANT')];
}

/**
 * Passenger and contact details, validated with the same rules the API enforces.
 * International trips need a passport (number, issuing country, expiry) for every traveller.
 */
export function FlightPassengerForm({ party, travelDate, lastDate, international, customer, defaultValues, onBack, onSubmit }) {
  const schema = useMemo(() => buildSchema({ travelDate, lastDate, international }), [travelDate, lastDate, international]);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: defaultValues || {
      contactEmail: customer?.email ?? '',
      contactPhone: customer?.phone ?? '',
      passengers: passengerTypes(party).map(emptyPassenger),
    },
  });
  const passengers = useWatch({ control, name: 'passengers' });
  const counters = { ADULT: 0, CHILD: 0, INFANT: 0 };

  function submit(values) {
    onSubmit({
      ...values,
      passengers: values.passengers.map((passenger) => ({
        ...passenger,
        documentType: international ? 'passport' : passenger.documentType || null,
        documentNumber: passenger.documentNumber || null,
        documentCountry: international ? passenger.documentCountry : null,
        documentExpiry: international ? passenger.documentExpiry : null,
      })),
    });
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="space-y-6">
      <section className="rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0] sm:p-6" aria-labelledby="contact-title">
        <h2 id="contact-title" className="text-lg font-extrabold text-[#012438]">
          Contact details
        </h2>
        <p className="mt-1 text-sm text-[#17202A]/65">For booking updates. Use an email and phone you can reach while travelling.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Email" error={errors.contactEmail?.message}>
            <Input type="email" autoComplete="email" invalid={!!errors.contactEmail} {...register('contactEmail')} />
          </Field>
          <Field label="Mobile phone" error={errors.contactPhone?.message}>
            <Input type="tel" autoComplete="tel" invalid={!!errors.contactPhone} {...register('contactPhone')} />
          </Field>
        </div>
      </section>

      {international ? (
        <Notice tone="info" title="International trip: passports needed">
          Enter every traveller’s passport, including children and infants. Many countries also require a passport valid for six months after arrival
          and a visa; check the{' '}
          <a href="https://www.immigration.gov.np" target="_blank" rel="noopener noreferrer" className="font-bold underline">
            Department of Immigration
            <span className="sr-only"> (opens in a new tab)</span>
          </a>{' '}
          and your destination’s embassy before you fly.
        </Notice>
      ) : null}

      {passengers.map((passenger, index) => {
        counters[passenger.type] += 1;
        const fieldErrors = errors.passengers?.[index];
        const path = (key) => `passengers.${index}.${key}`;
        const title = `${PASSENGER_LABELS[passenger.type]} ${counters[passenger.type]}`;
        return (
          <fieldset key={index} className="rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0] sm:p-6">
            <legend className="sr-only">{title}</legend>
            <p aria-hidden="true" className="text-lg font-extrabold text-[#012438]">
              {title}
              {passenger.type === 'INFANT' ? <span className="ml-2 text-sm font-semibold text-[#17202A]/60">on an adult’s lap</span> : null}
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="First and middle names" error={fieldErrors?.firstName?.message}>
                <Input autoComplete="off" invalid={!!fieldErrors?.firstName} {...register(path('firstName'))} />
              </Field>
              <Field label="Last name" error={fieldErrors?.lastName?.message}>
                <Input autoComplete="off" invalid={!!fieldErrors?.lastName} {...register(path('lastName'))} />
              </Field>
              <Field label="Date of birth" error={fieldErrors?.dateOfBirth?.message}>
                <Input type="date" max={todayInNepal()} invalid={!!fieldErrors?.dateOfBirth} {...register(path('dateOfBirth'))} />
              </Field>
              <Field label="Gender" error={fieldErrors?.gender?.message}>
                <Select invalid={!!fieldErrors?.gender} {...register(path('gender'))}>
                  <option value="">Select…</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </Select>
              </Field>
              <Field label="Nationality" error={fieldErrors?.nationality?.message}>
                <Input autoComplete="off" placeholder="Nepali" invalid={!!fieldErrors?.nationality} {...register(path('nationality'))} />
              </Field>
              {international ? null : (
                <Field
                  label={passenger.type === 'ADULT' ? 'ID type' : 'ID type (optional)'}
                  error={fieldErrors?.documentType?.message}
                >
                  <Select invalid={!!fieldErrors?.documentType} {...register(path('documentType'))}>
                    <option value="">Select…</option>
                    {DOCUMENT_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              <Field
                label={international ? 'Passport number' : passenger.type === 'ADULT' ? 'ID number' : 'ID number (optional)'}
                error={fieldErrors?.documentNumber?.message}
              >
                <Input autoComplete="off" invalid={!!fieldErrors?.documentNumber} {...register(path('documentNumber'))} />
              </Field>
              {international ? (
                <>
                  <Field label="Passport issued by" error={fieldErrors?.documentCountry?.message}>
                    <Input autoComplete="off" placeholder="Nepal" invalid={!!fieldErrors?.documentCountry} {...register(path('documentCountry'))} />
                  </Field>
                  <Field label="Passport expiry date" error={fieldErrors?.documentExpiry?.message}>
                    <Input type="date" min={lastDate} invalid={!!fieldErrors?.documentExpiry} {...register(path('documentExpiry'))} />
                  </Field>
                </>
              ) : null}
            </div>
          </fieldset>
        );
      })}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button type="button" variant="outline" onClick={onBack}>
          Change flight
        </Button>
        <Button type="submit" variant="accent" size="lg">
          Review booking
        </Button>
      </div>
    </form>
  );
}
