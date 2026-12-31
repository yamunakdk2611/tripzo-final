'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Field, Input, Select, Textarea } from '@/components/common/form';
import { Modal } from '@/components/common/Modal';
import { EmptyState, ErrorState, LoadingState, Notice } from '@/components/common/states';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { adminService } from '@/features/admin/services/admin';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney } from '@/lib/format';
import { errorMessage } from '@/services/api';

const EMPTY_DRIVER = {
  fullName: '', email: '', password: '', phone: '', licenseNumber: '', licenseExpiry: '',
  vehicleTypeId: '', vehicleNumber: '', vehicleModel: '', vehicleColor: '',
};

function CreateDriverForm({ vehicleTypes, onCancel, onCreated }) {
  const [values, setValues] = useState(EMPTY_DRIVER);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (name) => (event) => setValues((current) => ({ ...current, [name]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onCreated({ ...values, vehicleTypeId: Number(values.vehicleTypeId) });
    } catch (requestError) {
      setError(errorMessage(requestError));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Notice tone="info" title="New driver accounts start pending">
        The driver must sign in, upload a licence and vehicle registration, and wait for admin approval before going online.
        Share the temporary password with the driver through a secure channel.
      </Notice>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name"><Input required maxLength={180} autoComplete="name" value={values.fullName} onChange={set('fullName')} /></Field>
        <Field label="Email"><Input required type="email" maxLength={254} autoComplete="email" value={values.email} onChange={set('email')} /></Field>
        <Field label="Temporary password" hint="At least 12 characters. The driver can change it after sign-in.">
          <Input required type="password" minLength={12} maxLength={200} autoComplete="new-password" value={values.password} onChange={set('password')} />
        </Field>
        <Field label="Phone"><Input required type="tel" autoComplete="tel" value={values.phone} onChange={set('phone')} /></Field>
        <Field label="Driving licence number"><Input required minLength={4} maxLength={40} value={values.licenseNumber} onChange={set('licenseNumber')} /></Field>
        <Field label="Licence expiry"><Input required type="date" value={values.licenseExpiry} onChange={set('licenseExpiry')} /></Field>
        <Field label="Taxi service / vehicle type">
          <Select required value={values.vehicleTypeId} onChange={set('vehicleTypeId')}>
            <option value="">Choose a service</option>
            {vehicleTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
        </Field>
        <Field label="Vehicle registration"><Input required maxLength={40} value={values.vehicleNumber} onChange={set('vehicleNumber')} /></Field>
        <Field label="Vehicle model"><Input maxLength={100} value={values.vehicleModel} onChange={set('vehicleModel')} /></Field>
        <Field label="Vehicle colour"><Input maxLength={40} value={values.vehicleColor} onChange={set('vehicleColor')} /></Field>
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" variant="accent" loading={saving} disabled={!vehicleTypes.length}>Create pending driver</Button>
      </div>
    </form>
  );
}

function DriverDetails({ id, vehicleTypes, onChanged }) {
  const detail = useRequest(() => adminService.driver(id), [id]);
  const [decision, setDecision] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [docNotes, setDocNotes] = useState({});
  const driver = detail.data;

  async function saveDecision(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await adminService.reviewDriver(id, { decision, note });
      toast.success('Driver review saved');
      setDecision('');
      setNote('');
      await onChanged();
      detail.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function assignService(event) {
    const vehicleTypeId = Number(event.target.value);
    if (!vehicleTypeId || vehicleTypeId === Number(driver?.vehicleTypeId)) return;
    setSaving(true);
    try {
      await adminService.assignDriverService(id, vehicleTypeId);
      toast.success('Taxi service assignment updated; driver is offline pending review');
      await onChanged();
      detail.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(status) {
    setSaving(true);
    try {
      await adminService.setDriverStatus(id, status);
      toast.success(`Driver account set to ${status}`);
      await onChanged();
      detail.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function reviewDocument(document, status) {
    const reviewNote = String(docNotes[document.id] || '').trim();
    if (status === 'rejected' && !reviewNote) {
      toast.error('Add a note explaining why this document needs to be uploaded again.');
      return;
    }
    setSaving(true);
    try {
      await adminService.reviewDriverDocument(document.id, { status, note: reviewNote });
      toast.success('Document review saved');
      await onChanged();
      detail.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  if (detail.loading) return <LoadingState rows={2} label="Loading driver" />;
  if (detail.error) return <ErrorState message={errorMessage(detail.error)} onRetry={detail.reload} />;
  if (!driver) return null;

  const decisions = driver.approvalStatus === 'pending'
    ? ['approve', 'reject']
    : driver.approvalStatus === 'rejected'
      ? ['approve']
      : driver.approvalStatus === 'approved'
        ? ['suspend']
        : driver.approvalStatus === 'suspended' ? ['reinstate'] : [];

  return (
    <div className="space-y-6">
      <section className="grid gap-3 rounded-xl bg-mist p-4 text-sm sm:grid-cols-2">
        <p><strong>Account:</strong> {driver.email}</p>
        <p><strong>Phone:</strong> {driver.phone}</p>
        <p><strong>Licence:</strong> {driver.licenseNumber} · expires {formatDate(driver.licenseExpiry)}</p>
        <p><strong>Vehicle:</strong> {driver.vehicleNumber} {driver.vehicleModel || ''} {driver.vehicleColor || ''}</p>
        <p><strong>Approval:</strong> <StatusBadge status={driver.approvalStatus} /></p>
        <p><strong>Availability:</strong> <StatusBadge status={driver.availability} /></p>
      </section>

      <section>
        <h3 className="font-bold text-navy">Taxi service assignment</h3>
        <Field label="Vehicle type" hint="Changing a service takes the driver offline and returns an approved account to review.">
          <Select disabled={saving} value={driver.vehicleTypeId || ''} onChange={assignService}>
            {vehicleTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
        </Field>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-navy">Driver documents</h3>
          <span className="text-xs text-ink/60">A licence and vehicle registration must be accepted before approval.</span>
        </div>
        {!driver.documents?.length ? <p className="mt-2 text-sm text-ink/60">No documents uploaded yet.</p> : null}
        <div className="mt-3 space-y-3">
          {driver.documents?.map((document) => (
            <article key={document.id} className="rounded-xl border border-line p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <a className="font-semibold text-leaf-strong underline" href={`/api/admin/driver-documents/${document.id}/file`} target="_blank" rel="noreferrer">{document.originalName}</a>
                  <p className="mt-1 text-xs text-ink/60">{document.documentType.replaceAll('_', ' ')} · {document.reviewStatus}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={saving || document.reviewStatus === 'accepted'} onClick={() => reviewDocument(document, 'accepted')}>Accept</Button>
                  <Button size="sm" variant="outline" disabled={saving || document.reviewStatus === 'rejected'} onClick={() => reviewDocument(document, 'rejected')}>Request re-upload</Button>
                </div>
              </div>
              {document.reviewStatus !== 'accepted' ? (
                <Field label="Review note" className="mt-3">
                  <Textarea maxLength={500} value={docNotes[document.id] || ''} onChange={(event) => setDocNotes((current) => ({ ...current, [document.id]: event.target.value }))} />
                </Field>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-3 border-t border-line pt-5">
        <h3 className="font-bold text-navy">Account review and status</h3>
        <div className="flex flex-wrap gap-2">
          {decisions.map((next) => (
            <Button key={next} size="sm" variant={next === 'suspend' || next === 'reject' ? 'outline' : 'default'} disabled={saving} onClick={() => setDecision(next)}>
              {next[0].toUpperCase() + next.slice(1)}
            </Button>
          ))}
          {driver.status === 'active' ? (
            <Button size="sm" variant="outline" disabled={saving} onClick={() => setStatus('inactive')}>Deactivate account</Button>
          ) : (
            <Button size="sm" disabled={saving || driver.approvalStatus !== 'approved'} onClick={() => setStatus('active')}>Activate account</Button>
          )}
        </div>
        {decision ? (
          <form onSubmit={saveDecision} className="space-y-3 rounded-xl bg-mist p-4">
            <p className="text-sm font-semibold text-navy">Confirm {decision}?</p>
            {['reject', 'suspend'].includes(decision) ? (
              <Field label="Reason for the driver">
                <Textarea required maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
              </Field>
            ) : null}
            <div className="flex gap-2">
              <Button type="submit" size="sm" loading={saving}>Save review</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setDecision('')} disabled={saving}>Cancel</Button>
            </div>
          </form>
        ) : null}
      </section>
    </div>
  );
}

function DispatchCard({ ride, onChanged }) {
  const [open, setOpen] = useState(false);
  const [driverId, setDriverId] = useState('');
  const [saving, setSaving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const candidates = useRequest(() => adminService.list(`admin/dispatch/${ride.id}/drivers`), [ride.id, open], { enabled: open });

  async function assign() {
    if (!driverId) return;
    setSaving(true);
    try {
      await adminService.save('POST', `admin/dispatch/${ride.id}/assign`, { driverId: Number(driverId) });
      toast.success('Ride request sent to the driver for acceptance');
      setOpen(false);
      await onChanged();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function redispatch() {
    setRetrying(true);
    try {
      await adminService.save('POST', `admin/dispatch/${ride.id}/redispatch`, {});
      toast.success('Driver search restarted');
      await onChanged();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRetrying(false);
    }
  }

  return (
    <article className="rounded-xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-bold text-navy">{ride.pickupLocation} → {ride.destination}</p>
          <p className="mt-1 text-sm text-ink/65">{ride.customerName} · {ride.customerPhone} · {formatDate(ride.pickupDate)} {ride.pickupTime}</p>
          <p className="mt-1 text-xs text-ink/60">{ride.reference} · {ride.vehicleType} · {ride.offers} driver offer(s)</p>
        </div>
        <StatusBadge status={ride.status} />
      </div>
      {['REQUESTED', 'SEARCHING_DRIVER', 'NO_DRIVER_FOUND'].includes(ride.status) ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setOpen((value) => !value)}>{open ? 'Close driver list' : 'Assign a driver'}</Button>
          {ride.status === 'NO_DRIVER_FOUND' ? <Button size="sm" loading={retrying} onClick={redispatch}>Search again</Button> : null}
        </div>
      ) : null}
      {open ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          {candidates.loading ? <LoadingState rows={1} label="Finding available drivers" /> : candidates.error ? <ErrorState message={errorMessage(candidates.error)} onRetry={candidates.reload} /> : (
            <Select value={driverId} onChange={(event) => setDriverId(event.target.value)} disabled={!candidates.data?.length}>
              <option value="">{candidates.data?.length ? 'Choose online driver' : 'No eligible drivers available'}</option>
              {candidates.data?.map((driver) => <option key={driver.id} value={driver.id}>{driver.fullName} · {driver.vehicleType} · {driver.distanceKm} km · {driver.vehicleNumber}</option>)}
            </Select>
          )}
          <Button size="sm" disabled={!driverId} loading={saving} onClick={assign}>Send request</Button>
        </div>
      ) : null}
    </article>
  );
}

export default function TaxiAdminPage() {
  const drivers = useRequest(() => adminService.list('admin/drivers'), []);
  const vehicleRequest = useRequest(() => adminService.list('admin/catalog/taxi-vehicles'), []);
  const dispatch = useRequest(() => adminService.list('admin/dispatch?scope=active'), []);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState(null);
  const vehicleTypes = (vehicleRequest.data || []).filter((item) => item.status === 'active');

  async function refresh() {
    drivers.reload();
    dispatch.reload();
  }

  async function createDriver(body) {
    await adminService.createDriver(body);
    toast.success('Driver account created and awaiting review');
    setCreateOpen(false);
    drivers.reload();
  }

  return (
    <div className="space-y-12">
      <section>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-navy">Taxi drivers</h1>
            <p className="mt-1 max-w-2xl text-sm text-ink/65">Create driver accounts, assign an active taxi service, review documents, and manage approval and availability.</p>
          </div>
          <Button variant="accent" onClick={() => setCreateOpen(true)} disabled={vehicleRequest.loading || !vehicleTypes.length}>Create driver</Button>
        </div>
        {vehicleRequest.error ? <ErrorState className="mt-4" message={errorMessage(vehicleRequest.error)} onRetry={vehicleRequest.reload} /> : null}
        {!vehicleRequest.loading && !vehicleRequest.error && !vehicleTypes.length ? <Notice className="mt-4" title="Add an active vehicle type first">Driver service assignments use the vehicle types managed on the Taxi vehicle types page.</Notice> : null}
        <div className="mt-5">
          {drivers.loading ? <LoadingState rows={3} /> : null}
          {drivers.error ? <ErrorState message={errorMessage(drivers.error)} onRetry={drivers.reload} /> : null}
          {!drivers.loading && !drivers.error && !drivers.data?.length ? <EmptyState title="No driver accounts yet" description="Create a pending driver account here. Drivers must upload their documents before approval." /> : null}
          {drivers.data?.length ? (
            <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-line">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-line bg-mist text-xs font-bold text-navy"><tr><th className="px-4 py-3">Driver</th><th className="px-4 py-3">Taxi service</th><th className="px-4 py-3">Vehicle</th><th className="px-4 py-3">Availability</th><th className="px-4 py-3">Approval</th><th className="px-4 py-3">Actions</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {drivers.data.map((driver) => (
                    <tr key={driver.id}>
                      <td className="px-4 py-3"><p className="font-bold text-navy">{driver.fullName}</p><p className="text-xs text-ink/60">{driver.email} · {driver.phone}</p></td>
                      <td className="px-4 py-3">{driver.vehicleType || '—'}</td>
                      <td className="px-4 py-3">{driver.vehicleNumber}</td>
                      <td className="px-4 py-3"><StatusBadge status={driver.availability} /></td>
                      <td className="px-4 py-3"><StatusBadge status={driver.approvalStatus} /></td>
                      <td className="px-4 py-3"><Button size="sm" variant="outline" onClick={() => setSelectedDriver(driver)}>Manage</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><h2 className="text-2xl font-bold tracking-tight text-navy">Taxi dispatch</h2><p className="mt-1 text-sm text-ink/65">Review active ride requests and manually offer a ride to an eligible online driver.</p></div>
          <Button variant="outline" onClick={refresh}>Refresh</Button>
        </div>
        <div className="mt-5 space-y-3">
          {dispatch.loading ? <LoadingState rows={2} label="Loading taxi requests" /> : null}
          {dispatch.error ? <ErrorState message={errorMessage(dispatch.error)} onRetry={dispatch.reload} /> : null}
          {!dispatch.loading && !dispatch.error && !dispatch.data?.length ? <EmptyState title="No active taxi requests" /> : null}
          {dispatch.data?.map((ride) => <DispatchCard key={ride.id} ride={ride} onChanged={dispatch.reload} />)}
        </div>
      </section>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create a taxi driver account" description="Driver accounts are pending until required documents are reviewed." size="lg">
        <CreateDriverForm vehicleTypes={vehicleTypes} onCancel={() => setCreateOpen(false)} onCreated={createDriver} />
      </Modal>
      <Modal open={Boolean(selectedDriver)} onClose={() => setSelectedDriver(null)} title={selectedDriver ? `Manage ${selectedDriver.fullName}` : 'Manage driver'} size="lg">
        {selectedDriver ? <DriverDetails id={selectedDriver.id} vehicleTypes={vehicleTypes} onChanged={refresh} /> : null}
      </Modal>
    </div>
  );
}
