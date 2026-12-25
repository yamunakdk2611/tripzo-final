'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Field, Input, Select, Textarea } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { RemoteImage } from '@/components/common/RemoteImage';
import { PAGE_BANNER_PAGES } from '@/lib/banner-pages';
import { PageBannerVisual } from '@/features/content/components/PageBannerVisual';
import { adminService } from '@/features/admin/services/admin';
import { errorMessage } from '@/services/api';

const EMPTY_BANNER = {
  pageKey: 'home',
  title: '',
  subtitle: '',
  backgroundImage: '',
  foregroundImage: '',
  backgroundImageCredit: '',
  backgroundImageSourceUrl: '',
  buttonText: '',
  buttonLink: '',
  secondaryButtonText: '',
  secondaryButtonLink: '',
  isActive: true,
  displayOrder: 0,
  startAt: '',
  endAt: '',
};

function localDateTime(value) {
  return value ? String(value).replace(' ', 'T').slice(0, 16) : '';
}

function fieldValues(banner) {
  if (!banner) return EMPTY_BANNER;
  return {
    ...EMPTY_BANNER,
    ...banner,
    startAt: localDateTime(banner.startAt),
    endAt: localDateTime(banner.endAt),
  };
}

function ImageUploadField({ label, value, onUploaded, onUploadingChange, disabled }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function upload(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setUploading(true);
    onUploadingChange(true);
    setError('');
    try {
      const { imageUrl } = await adminService.uploadBannerImage(file);
      onUploaded(imageUrl);
      toast.success(`${label} uploaded`);
    } catch (uploadError) {
      const message = errorMessage(uploadError);
      setError(message);
      toast.error(message);
    } finally {
      setUploading(false);
      onUploadingChange(false);
      input.value = '';
    }
  }

  return (
    <Field label={label} hint="JPG, PNG or WebP, up to 5 MB.">
      <div className="space-y-3">
        <Input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={upload}
          disabled={disabled || uploading}
          aria-label={label}
          className="h-auto min-h-11 py-2"
        />
        {value ? (
          <div className="flex items-center gap-3">
            <div className="size-16 overflow-hidden rounded-lg bg-mist">
              <RemoteImage src={value} alt="" className="size-full" />
            </div>
            <p className="break-all text-xs text-ink/60">{value}</p>
            <Button type="button" variant="ghost" size="sm" onClick={() => onUploaded('')} disabled={disabled || uploading}>
              Remove
            </Button>
          </div>
        ) : null}
        {uploading ? <p role="status" className="text-xs font-semibold text-leaf-strong">Uploading image…</p> : null}
        {error ? <p role="alert" className="text-xs font-semibold text-navy">{error}</p> : null}
      </div>
    </Field>
  );
}

export function BannerEditor({ banner, onCancel, onSave }) {
  const [values, setValues] = useState(() => fieldValues(banner));
  const [saving, setSaving] = useState(false);
  const [uploadsInProgress, setUploadsInProgress] = useState(0);
  const [error, setError] = useState('');
  const set = (name, value) => setValues((current) => ({ ...current, [name]: value }));
  const trackUpload = (uploading) =>
    setUploadsInProgress((current) => Math.max(0, current + (uploading ? 1 : -1)));

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!values.backgroundImage) {
      setError('Upload or select a background image before saving.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        ...values,
        displayOrder: Number(values.displayOrder),
        startAt: values.startAt || null,
        endAt: values.endAt || null,
      });
    } catch (saveError) {
      const message = errorMessage(saveError);
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const preview = { ...values, id: banner?.id || 'preview' };

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Page">
          <Select value={values.pageKey} onChange={(event) => set('pageKey', event.target.value)}>
            {PAGE_BANNER_PAGES.map((page) => (
              <option key={page.key} value={page.key}>{page.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Display order" hint="Stored for ordered banner listings; each page currently has one banner.">
          <Input type="number" min="0" max="100000" value={values.displayOrder} onChange={(event) => set('displayOrder', event.target.value)} />
        </Field>
        <Field label="Title">
          <Input required maxLength={180} value={values.title} onChange={(event) => set('title', event.target.value)} />
        </Field>
        <label className="flex items-center gap-3 self-end rounded-xl border border-line px-4 py-3 text-sm font-bold text-navy">
          <input type="checkbox" checked={Boolean(values.isActive)} onChange={(event) => set('isActive', event.target.checked)} className="size-4 accent-navy" />
          Active
        </label>
        <Field label="Description" className="sm:col-span-2">
          <Textarea maxLength={600} rows={3} value={values.subtitle || ''} onChange={(event) => set('subtitle', event.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          <ImageUploadField
            label="Background image"
            value={values.backgroundImage}
            onUploaded={(value) => set('backgroundImage', value)}
            onUploadingChange={trackUpload}
            disabled={saving || uploadsInProgress > 0}
          />
        </div>
        <div className="sm:col-span-2">
          <ImageUploadField
            label="Foreground image (optional)"
            value={values.foregroundImage}
            onUploaded={(value) => set('foregroundImage', value)}
            onUploadingChange={trackUpload}
            disabled={saving || uploadsInProgress > 0}
          />
        </div>
        <Field label="Image credit (optional)">
          <Input maxLength={255} value={values.backgroundImageCredit || ''} onChange={(event) => set('backgroundImageCredit', event.target.value)} placeholder="Photographer · licence" />
        </Field>
        <Field label="Image source URL (optional)">
          <Input type="url" maxLength={1000} value={values.backgroundImageSourceUrl || ''} onChange={(event) => set('backgroundImageSourceUrl', event.target.value)} placeholder="https://…" />
        </Field>
        <Field label="Primary button text (optional)">
          <Input maxLength={80} value={values.buttonText || ''} onChange={(event) => set('buttonText', event.target.value)} />
        </Field>
        <Field label="Primary button link (optional)" hint="Use a site path such as /planner or an http(s) URL.">
          <Input maxLength={1000} value={values.buttonLink || ''} onChange={(event) => set('buttonLink', event.target.value)} placeholder="/planner" />
        </Field>
        <Field label="Secondary button text (optional)">
          <Input maxLength={80} value={values.secondaryButtonText || ''} onChange={(event) => set('secondaryButtonText', event.target.value)} />
        </Field>
        <Field label="Secondary button link (optional)">
          <Input maxLength={1000} value={values.secondaryButtonLink || ''} onChange={(event) => set('secondaryButtonLink', event.target.value)} placeholder="/stays" />
        </Field>
        <Field label="Start date (optional)" hint="Uses Nepal time (NPT).">
          <Input type="datetime-local" value={values.startAt || ''} onChange={(event) => set('startAt', event.target.value)} />
        </Field>
        <Field label="End date (optional)" hint="Uses Nepal time (NPT).">
          <Input type="datetime-local" value={values.endAt || ''} onChange={(event) => set('endAt', event.target.value)} />
        </Field>
      </div>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      <section aria-label="Banner preview" className="space-y-3">
        <h3 className="font-bold text-navy">Preview</h3>
        {values.backgroundImage ? (
          <PageBannerVisual banner={preview} />
        ) : (
          <p className="rounded-xl border border-dashed border-haze p-5 text-sm text-ink/65">
            Upload a background image to preview this banner.
          </p>
        )}
      </section>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" variant="accent" loading={saving} disabled={uploadsInProgress > 0}>Save banner</Button>
      </div>
    </form>
  );
}
