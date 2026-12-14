'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Field, Input, Select, Textarea } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { DAYS, visibleFields } from '@/features/admin/utils/fields';
import { errorMessage } from '@/services/api';

function lookupOptions(field, lookups) {
  const rows = lookups[field.lookup] || [];
  return rows
    .filter((row) => (field.filter ? field.filter(row) : true))
    .map((row) => ({ value: String(row[field.optionValue || 'id']), label: field.optionLabel(row) }));
}

function Control({ field, value, onChange, lookups }) {
  const common = { required: field.required, value: value ?? '' };

  if (field.type === 'select') {
    const choices = field.lookup ? lookupOptions(field, lookups) : field.options.map((item) => ({ value: String(item.value), label: item.label }));
    return (
      <Select {...common} onChange={(event) => onChange(event.target.value)}>
        <option value="">{field.placeholder || 'Select…'}</option>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </Select>
    );
  }
  if (field.type === 'textarea') return <Textarea {...common} maxLength={field.maxLength} onChange={(event) => onChange(event.target.value)} />;
  return (
    <Input
      {...common}
      type={field.type}
      min={field.min}
      max={field.max}
      step={field.step}
      maxLength={field.maxLength}
      placeholder={field.placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** Generic admin form driven by a field list. Empty optional fields are left out of the request. */
export function ResourceForm({ fields, mode, initial, lookups, lookupsReady = true, submitLabel, onSubmit, onCancel }) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (name, value) => setValues((current) => ({ ...current, [name]: value }));

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSubmit(values);
    } catch (submitError) {
      const message = errorMessage(submitError);
      setError(message);
      toast.error(message);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {visibleFields(fields, values, mode).map((field) => {
          const span = field.wide || field.type === 'textarea' || field.type === 'days' ? 'sm:col-span-2' : undefined;

          if (field.type === 'checkbox') {
            return (
              <label key={field.name} className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm font-bold text-[#012438] sm:col-span-2">
                <input
                  type="checkbox"
                  checked={Boolean(values[field.name])}
                  onChange={(event) => set(field.name, event.target.checked)}
                  className="size-4 accent-[#012438]"
                />
                {field.label}
              </label>
            );
          }

          if (field.type === 'days') {
            const selected = values[field.name] || [];
            return (
              <fieldset key={field.name} className={span}>
                <legend className="mb-1.5 text-[13px] font-bold text-[#012438]">{field.label}</legend>
                <div className="flex flex-wrap gap-2">
                  {DAYS.map((day) => (
                    <label key={day} className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-semibold text-[#012438]">
                      <input
                        type="checkbox"
                        checked={selected.includes(day)}
                        onChange={(event) =>
                          set(field.name, event.target.checked ? [...selected, day] : selected.filter((item) => item !== day))
                        }
                        className="size-4 accent-[#012438]"
                      />
                      {day.slice(0, 3)}
                    </label>
                  ))}
                </div>
                {field.hint ? <p className="mt-1.5 text-xs text-[#17202A]/60">{field.hint}</p> : null}
              </fieldset>
            );
          }

          return (
            <Field key={field.name} label={field.label} hint={field.hint} className={span}>
              <Control field={field} value={values[field.name]} onChange={(value) => set(field.name, value)} lookups={lookups} />
            </Field>
          );
        })}
      </div>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving} disabled={!lookupsReady}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
