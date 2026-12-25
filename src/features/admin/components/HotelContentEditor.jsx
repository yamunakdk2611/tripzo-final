'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Field, Textarea } from '@/components/common/form';
import { ErrorState, LoadingState, Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { adminService } from '@/features/admin/services/admin';
import { contentToText, textToContent } from '@/features/admin/utils/hotelContent';
import { useRequest } from '@/hooks/useRequest';
import { errorMessage } from '@/services/api';

function ContentForm({ hotelId, initial, onSaved }) {
  const [text, setText] = useState(initial);
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (name) => (event) => setText((current) => ({ ...current, [name]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setSubmitError('');
    try {
      await adminService.saveHotelContent(hotelId, textToContent(text));
      toast.success('Photos, facilities and nearby places saved');
      onSaved();
    } catch (error) {
      const message = errorMessage(error);
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Photos" hint="One per line: image address (https://… or /images/…) | description | primary (optional, on one line only).">
        <Textarea value={text.images} onChange={set('images')} rows={5} spellCheck={false} placeholder="https://example.com/lobby.jpg | Hotel lobby | primary" />
      </Field>
      <Field label="Facilities" hint="One per line, e.g. Free Wi-Fi.">
        <Textarea value={text.amenities} onChange={set('amenities')} rows={5} />
      </Field>
      <Field label="Nearby places" hint="One per line: name | category | distance in km | minutes.">
        <Textarea value={text.places} onChange={set('places')} rows={5} placeholder="Boudhanath Stupa | Landmark | 1.5 | 6" />
      </Field>
      {submitError ? <Notice tone="danger">{submitError}</Notice> : null}
      <Button type="submit" loading={saving}>
        Save content
      </Button>
    </form>
  );
}

export function HotelContentEditor({ hotelId }) {
  const { data, error, loading, reload } = useRequest(() => adminService.hotelContent(hotelId), [hotelId]);

  return (
    <section className="rounded-2xl bg-white p-6 ring-1 ring-line">
      <h2 className="text-lg font-bold text-navy">Photos, facilities and nearby places</h2>
      <p className="mb-5 mt-1 text-sm text-ink/65">Saving replaces the existing lists for this hotel.</p>
      {loading ? <LoadingState rows={2} /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {data ? <ContentForm hotelId={hotelId} initial={contentToText(data)} onSaved={reload} key={JSON.stringify(data)} /> : null}
    </section>
  );
}
