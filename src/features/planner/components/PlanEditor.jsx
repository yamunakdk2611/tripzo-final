'use client';

import { Plus, Save, Trash2, X } from 'lucide-react';
import { useState } from 'react';

import { Field, Input, Select, Textarea } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/format';
import { ACTIVITY_TIMES, BUDGET_LINES, PLANNER_LIMITS, budgetTotal } from '@/lib/planner';

const MAX_ACTIVITIES = 8;
const MAX_TIPS = 12;
const toAmount = (value) => (value === '' || value === null || value === undefined ? null : Number(value));

function validate({ title, plan }) {
  if (!title.trim()) return 'Give the plan a title.';
  for (const day of plan.days) {
    if (!day.title.trim()) return `Day ${day.day} needs a title.`;
    if (day.activities.some((activity) => !activity.title.trim())) return `Every activity on day ${day.day} needs a title, or remove it.`;
  }
  const amounts = [
    ...BUDGET_LINES.map((line) => plan.budget[line.key]),
    ...plan.days.flatMap((day) => [day.stay?.costPerNight, day.meals.costPerPerson]),
  ];
  if (amounts.some((amount) => amount !== null && amount !== undefined && (!Number.isFinite(amount) || amount < 0))) {
    return 'Amounts must be zero or more.';
  }
  return null;
}

/** Edits a saved plan in place. The traveller's changes replace the AI text; costs stay labelled as estimates. */
export function PlanEditor({ saved, saving, onSave, onCancel }) {
  const [title, setTitle] = useState(saved.title);
  const [startDate, setStartDate] = useState(saved.startDate || '');
  const [plan, setPlan] = useState(() => structuredClone(saved.plan));
  const [tipsText, setTipsText] = useState(saved.plan.tips.join('\n'));
  const [problem, setProblem] = useState(null);

  const updateDay = (index, change) => setPlan((current) => ({ ...current, days: current.days.map((day, i) => (i === index ? change(day) : day)) }));
  const updateActivity = (dayIndex, activityIndex, field, value) =>
    updateDay(dayIndex, (day) => ({
      ...day,
      activities: day.activities.map((activity, i) => (i === activityIndex ? { ...activity, [field]: value } : activity)),
    }));

  function submit(event) {
    event.preventDefault();
    const tips = tipsText
      .split('\n')
      .map((tip) => tip.trim())
      .filter(Boolean)
      .slice(0, MAX_TIPS);
    const next = { title: title.trim(), startDate: startDate || null, plan: { ...plan, title: title.trim(), tips } };
    const message = validate(next);
    setProblem(message);
    if (!message) onSave(next);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div className="rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0] sm:p-6">
        <h2 className="text-lg font-extrabold text-[#012438]">Edit your plan</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_12rem]">
          <Field label="Title">
            <Input value={title} maxLength={PLANNER_LIMITS.titleChars} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field label="Start date" hint="Leave empty if you haven’t picked dates.">
            <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          </Field>
        </div>
        <Field label="Summary" className="mt-4">
          <Textarea rows={3} maxLength={1200} value={plan.summary} onChange={(event) => setPlan({ ...plan, summary: event.target.value })} />
        </Field>
      </div>

      {plan.days.map((day, dayIndex) => (
        <fieldset key={day.day} className="rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0] sm:p-6">
          <legend className="sr-only">Day {day.day}</legend>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0193E8]">Day {day.day}</p>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <Field label="Day title">
              <Input value={day.title} maxLength={160} onChange={(event) => updateDay(dayIndex, (current) => ({ ...current, title: event.target.value }))} />
            </Field>
            <Field label="Overnight in">
              <Input value={day.overnight} maxLength={120} onChange={(event) => updateDay(dayIndex, (current) => ({ ...current, overnight: event.target.value }))} />
            </Field>
          </div>

          <div className="mt-5 space-y-4">
            {day.activities.map((activity, activityIndex) => (
              <div key={activityIndex} className="rounded-2xl bg-[#F4F8FD] p-4">
                <div className="grid gap-3 sm:grid-cols-[9rem_1fr_auto] sm:items-end">
                  <Field label="When">
                    <Select value={activity.time} onChange={(event) => updateActivity(dayIndex, activityIndex, 'time', event.target.value)}>
                      {Object.entries(ACTIVITY_TIMES).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Activity">
                    <Input value={activity.title} maxLength={160} onChange={(event) => updateActivity(dayIndex, activityIndex, 'title', event.target.value)} />
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove “${activity.title || 'activity'}” from day ${day.day}`}
                    onClick={() => updateDay(dayIndex, (current) => ({ ...current, activities: current.activities.filter((_, i) => i !== activityIndex) }))}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <Field label="Details" className="mt-3">
                  <Textarea rows={2} maxLength={600} value={activity.details} onChange={(event) => updateActivity(dayIndex, activityIndex, 'details', event.target.value)} />
                </Field>
              </div>
            ))}
            {day.activities.length < MAX_ACTIVITIES ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => updateDay(dayIndex, (current) => ({ ...current, activities: [...current.activities, { time: 'morning', title: '', details: '' }] }))}
              >
                <Plus /> Add an activity
              </Button>
            ) : null}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_10rem]">
            <Field label="Where to stay">
              <Input
                value={day.stay?.suggestion || ''}
                maxLength={240}
                onChange={(event) =>
                  updateDay(dayIndex, (current) => ({
                    ...current,
                    stay: { tripzoHotelId: current.stay?.tripzoHotelId ?? null, costPerNight: current.stay?.costPerNight ?? null, suggestion: event.target.value },
                  }))
                }
              />
            </Field>
            <Field label={`Per night (${saved.currency})`}>
              <Input
                type="number"
                min={0}
                step="any"
                value={day.stay?.costPerNight ?? ''}
                onChange={(event) =>
                  updateDay(dayIndex, (current) => ({
                    ...current,
                    stay: { suggestion: current.stay?.suggestion || '', tripzoHotelId: current.stay?.tripzoHotelId ?? null, costPerNight: toAmount(event.target.value) },
                  }))
                }
              />
            </Field>
            <Field label="Meals">
              <Input
                value={day.meals.notes}
                maxLength={300}
                onChange={(event) => updateDay(dayIndex, (current) => ({ ...current, meals: { ...current.meals, notes: event.target.value } }))}
              />
            </Field>
            <Field label={`Per person (${saved.currency})`}>
              <Input
                type="number"
                min={0}
                step="any"
                value={day.meals.costPerPerson ?? ''}
                onChange={(event) => updateDay(dayIndex, (current) => ({ ...current, meals: { ...current.meals, costPerPerson: toAmount(event.target.value) } }))}
              />
            </Field>
          </div>
        </fieldset>
      ))}

      <fieldset className="rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0] sm:p-6">
        <legend className="sr-only">Budget</legend>
        <p className="text-lg font-extrabold text-[#012438]">Budget ({saved.currency}, whole group)</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {BUDGET_LINES.map((line) => (
            <Field key={line.key} label={line.label}>
              <Input
                type="number"
                min={0}
                step="any"
                value={plan.budget[line.key]}
                onChange={(event) => setPlan({ ...plan, budget: { ...plan.budget, [line.key]: toAmount(event.target.value) ?? 0 } })}
              />
            </Field>
          ))}
        </div>
        <p className="mt-4 text-sm font-bold text-[#012438]">Estimated total: {formatMoney(budgetTotal(plan.budget), saved.currency)}</p>
        <Field label="Budget notes" className="mt-4">
          <Textarea rows={2} maxLength={600} value={plan.budget.notes} onChange={(event) => setPlan({ ...plan, budget: { ...plan.budget, notes: event.target.value } })} />
        </Field>
        <Field label="Travel tips" hint={`One tip per line, up to ${MAX_TIPS}.`} className="mt-4">
          <Textarea rows={4} value={tipsText} onChange={(event) => setTipsText(event.target.value)} />
        </Field>
      </fieldset>

      {problem ? (
        <Notice tone="danger">
          <p role="alert">{problem}</p>
        </Notice>
      ) : null}

      <div className="sticky bottom-4 z-10 flex flex-wrap gap-3 rounded-2xl bg-white/95 p-3 shadow-lg ring-1 ring-[#E2E8F0] backdrop-blur">
        <Button type="submit" variant="accent" loading={saving}>
          <Save /> Save changes
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          <X /> Cancel
        </Button>
      </div>
    </form>
  );
}
