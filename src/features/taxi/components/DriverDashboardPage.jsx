'use client';

import { useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { toast } from 'sonner';

import { Container } from '@/components/common/Container';
import { Field, Input, Select, Textarea } from '@/components/common/form';
import { Notice, ErrorState, LoadingState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { accountService } from '@/features/account/services/account';
import { driverService } from '@/features/taxi/services/driver';
import { useRequest } from '@/hooks/useRequest';
import { formatDate, formatMoney } from '@/lib/format';
import { errorMessage } from '@/services/api';

function DriverSignIn({ onSignedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const user = await accountService.login({ email, password });
      if (user.role !== 'driver') {
        await accountService.logout().catch(() => null);
        throw new Error('Use a driver account to open this dashboard.');
      }
      await onSignedIn();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-line sm:p-8">
      <Field label="Email"><Input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
      <Field label="Password"><Input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button type="submit" variant="accent" size="lg" className="w-full" loading={saving}>Sign in as driver</Button>
    </form>
  );
}

function UploadDocuments({ onUploaded }) {
  const [documentType, setDocumentType] = useState('driving_license');
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!file) return;
    setSaving(true);
    try {
      await driverService.uploadDocument(documentType, file);
      setFile(null);
      form.reset();
      toast.success('Document uploaded for review');
      onUploaded();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
      <Field label="Document type">
        <Select value={documentType} onChange={(event) => setDocumentType(event.target.value)}>
          <option value="driving_license">Driving licence</option>
          <option value="vehicle_registration">Vehicle registration</option>
          <option value="insurance">Insurance</option>
          <option value="identity">Identity</option>
          <option value="vehicle_photo">Vehicle photo</option>
          <option value="other">Other</option>
        </Select>
      </Field>
      <Field label="File"><Input required type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} /></Field>
      <Button type="submit" disabled={!file} loading={saving}>Upload</Button>
    </form>
  );
}

function DriverOffer({ offer, reload }) {
  const [saving, setSaving] = useState(false);
  async function respond(accept) {
    setSaving(true);
    try {
      await (accept ? driverService.accept(offer.reference) : driverService.reject(offer.reference));
      toast.success(accept ? 'Ride accepted' : 'Ride declined');
      reload();
    } catch (error) {
      toast.error(errorMessage(error));
      reload();
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="rounded-2xl border-2 border-leaf/30 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-leaf-strong">New ride request · respond within 5 minutes</p><h2 className="mt-1 text-xl font-bold text-navy">{offer.pickupLocation} → {offer.destination}</h2></div><StatusBadge status="DRIVER_ASSIGNED" /></div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-ink/60">Pickup</dt><dd className="font-semibold">{formatDate(offer.pickupDate)} at {offer.pickupTime}</dd></div><div><dt className="text-ink/60">Passengers</dt><dd className="font-semibold">{offer.passengers}</dd></div><div><dt className="text-ink/60">Distance</dt><dd className="font-semibold">{offer.distanceKm ?? '—'} km</dd></div><div><dt className="text-ink/60">Fare</dt><dd className="font-semibold">{formatMoney(offer.fare, offer.currency)} · {offer.paymentMethod}</dd></div></dl>
      <div className="mt-5 flex gap-3"><Button variant="accent" loading={saving} onClick={() => respond(true)}>Accept ride</Button><Button variant="outline" disabled={saving} onClick={() => respond(false)}>Decline</Button><span className="ml-auto self-center text-sm text-ink/60">{Math.ceil(offer.secondsLeft / 60)} min left</span></div>
    </section>
  );
}

function ActiveRide({ ride, reload }) {
  const [saving, setSaving] = useState(false);
  const [cashCollected, setCashCollected] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const next = { ACCEPTED: ['DRIVER_ARRIVING', 'Heading to pickup'], DRIVER_ARRIVING: ['ARRIVED', 'I have arrived'], ARRIVED: ['IN_PROGRESS', 'Start trip'], IN_PROGRESS: ['COMPLETED', 'Complete trip'] }[ride.status];

  async function update(status) {
    setSaving(true);
    try {
      await driverService.updateRide(ride.reference, status, cashCollected);
      toast.success(status === 'COMPLETED' ? 'Trip completed' : 'Ride status updated');
      reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handBack() {
    if (reason.trim().length < 3) return toast.error('Add a short reason before handing the ride back.');
    setSaving(true);
    try {
      await driverService.handBack(ride.reference, reason);
      toast.success('Ride returned to driver search');
      reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function reportNoShow() {
    setSaving(true);
    try {
      await driverService.noShow(ride.reference, note);
      toast.success('No-show report sent to Tripzo support');
      reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-leaf-strong">Current ride</p><h2 className="mt-1 text-xl font-bold text-navy">{ride.pickupLocation} → {ride.destination}</h2></div><StatusBadge status={ride.status} /></div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-ink/60">Pickup</dt><dd className="font-semibold">{formatDate(ride.pickupDate)} at {ride.pickupTime}</dd></div><div><dt className="text-ink/60">Passengers</dt><dd className="font-semibold">{ride.passengers}</dd></div><div><dt className="text-ink/60">Customer</dt><dd className="font-semibold">{ride.customerName} · <a className="text-leaf-strong underline" href={`tel:${ride.customerPhone}`}><Phone className="inline size-3.5" /> {ride.customerPhone}</a></dd></div><div><dt className="text-ink/60">Pickup note</dt><dd className="font-semibold">{ride.pickupNote || 'None'}</dd></div><div><dt className="text-ink/60">Fare</dt><dd className="font-semibold">{formatMoney(ride.fare, ride.currency)} · {ride.paymentMethod}</dd></div></dl>
      {next ? <div className="mt-5 flex flex-wrap items-center gap-3">{ride.status === 'IN_PROGRESS' && ride.paymentMethod === 'cash' ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cashCollected} onChange={(event) => setCashCollected(event.target.checked)} /> Cash fare collected</label> : null}<Button variant="accent" disabled={ride.status === 'IN_PROGRESS' && ride.paymentMethod === 'cash' && !cashCollected} loading={saving} onClick={() => update(next[0])}>{next[1]}</Button></div> : null}
      {['ACCEPTED', 'DRIVER_ARRIVING'].includes(ride.status) ? <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4"><Field label="Reason to hand ride back"><Input maxLength={255} value={reason} onChange={(event) => setReason(event.target.value)} /></Field><Button variant="outline" disabled={saving || reason.trim().length < 3} onClick={handBack}>Hand back ride</Button></div> : null}
      {ride.status === 'ARRIVED' && ride.canReportNoShow ? <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4"><Field label="No-show note"><Input maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} /></Field><Button variant="outline" loading={saving} onClick={reportNoShow}>Report customer no-show</Button></div> : null}
    </section>
  );
}

function DriverWorkspace({ user, signOut }) {
  const dashboard = useRequest(() => driverService.dashboard(), [user.id]);
  const history = useRequest(() => driverService.history(), [user.id]);
  const [locationError, setLocationError] = useState('');
  const { reload: reloadDashboard } = dashboard;
  const data = dashboard.data;
  const driver = data?.driver;

  useEffect(() => {
    const timer = window.setInterval(reloadDashboard, 5000);
    return () => window.clearInterval(timer);
  }, [reloadDashboard]);

  useEffect(() => {
    if (driver?.availability !== 'online' || !navigator.geolocation) return undefined;
    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => driverService.location(coords.latitude, coords.longitude)
        .then(() => setLocationError(''))
        .catch((error) => setLocationError(errorMessage(error))),
      (error) => setLocationError(error.message || 'Allow location access to share your position with the customer.'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [driver?.availability]);

  async function refresh() {
    dashboard.reload();
    history.reload();
  }

  async function setAvailability(availability) {
    try {
      if (availability === 'online') {
        if (!navigator.geolocation) throw new Error('Location access is not available in this browser.');
        setLocationError('');
        const point = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
          ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
          () => reject(new Error('Allow location access before going online.')),
          { enableHighAccuracy: true, timeout: 15000 },
        ));
        await driverService.availability({ availability, ...point });
      } else {
        await driverService.availability({ availability });
        setLocationError('');
      }
      toast.success(availability === 'online' ? 'You are online for taxi requests' : 'You are offline');
      dashboard.reload();
    } catch (error) {
      if (availability === 'online') setLocationError(errorMessage(error));
      toast.error(errorMessage(error));
    }
  }

  async function upload(file, type) {
    await driverService.uploadDocument(type, file);
    dashboard.reload();
  }

  if (dashboard.loading) return <LoadingState rows={3} label="Loading driver dashboard" />;
  if (dashboard.error) return <ErrorState message={errorMessage(dashboard.error)} onRetry={dashboard.reload} />;
  if (!data?.registered) return <Notice tone="warn" title="Driver profile not found">Ask Tripzo admin to create a driver account for this sign-in.</Notice>;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line sm:p-7">
        <div><p className="text-sm text-ink/60">Driver dashboard</p><h1 className="text-2xl font-bold text-navy">Hello, {user.fullName.split(' ')[0]}</h1><p className="mt-1 text-sm text-ink/65">{driver.vehicleType} · {driver.vehicleNumber}</p></div>
        <div className="flex flex-wrap items-center gap-3"><StatusBadge status={driver.approvalStatus} /><StatusBadge status={driver.availability} /><Button variant="outline" size="sm" disabled={driver.approvalStatus !== 'approved' || driver.status !== 'active'} onClick={() => setAvailability(driver.availability === 'online' ? 'offline' : 'online')}>{driver.availability === 'online' ? 'Go offline' : 'Go online'}</Button><Button variant="ghost" size="sm" onClick={signOut}>Sign out</Button></div>
      </section>

      {driver.approvalStatus !== 'approved' ? <Notice tone="warn" title={driver.approvalStatus === 'rejected' ? 'Application needs changes' : driver.approvalStatus === 'suspended' ? 'Driver access is suspended' : 'Your account is awaiting review'}>{driver.reviewNote || 'Upload your driving licence and vehicle registration. Tripzo admin reviews documents before you can receive rides.'}</Notice> : null}
      {driver.status === 'inactive' ? <Notice tone="danger" title="Driver account is inactive">Contact Tripzo admin to restore access.</Notice> : null}
      {driver.availability === 'online' && (locationError || (!navigator.geolocation ? 'Location access is not available in this browser.' : '')) ? (
        <Notice tone="warn" title="Location isn’t updating">{locationError || 'Location access is not available in this browser.'}</Notice>
      ) : null}

      {driver.approvalStatus !== 'approved' ? <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line"><h2 className="mb-4 text-lg font-bold text-navy">Documents</h2><div className="mb-4 space-y-2">{data.documents.map((doc) => <p key={doc.id} className="text-sm">{doc.documentType.replaceAll('_', ' ')} · {doc.originalName} · <StatusBadge status={doc.reviewStatus} /></p>)}</div><UploadDocuments onUploaded={refresh} /></section> : null}

      {data.offer ? <DriverOffer offer={data.offer} reload={dashboard.reload} /> : null}
      {data.activeRide ? <ActiveRide ride={data.activeRide} reload={dashboard.reload} /> : null}

      <section className="grid gap-3 sm:grid-cols-4">
        {[['Completed trips', data.stats.trips], ['Completed fares', formatMoney(data.stats.fares, 'NPR')], ['Today’s earnings', formatMoney(data.stats.earningsToday, 'NPR')], ['Acceptance rate', data.stats.acceptanceRate == null ? '—' : `${data.stats.acceptanceRate}%`]].map(([label, value]) => <article key={label} className="rounded-xl bg-white p-4 ring-1 ring-line"><p className="text-xs font-bold text-ink/60">{label}</p><p className="mt-1 text-lg font-bold text-navy">{value}</p></article>)}
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line sm:p-7"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold text-navy">Ride history</h2><Button size="sm" variant="outline" onClick={history.reload}>Refresh history</Button></div>{history.loading ? <LoadingState rows={1} /> : history.error ? <ErrorState message={errorMessage(history.error)} onRetry={history.reload} /> : !history.data?.length ? <p className="mt-4 text-sm text-ink/60">Completed and cancelled rides will appear here.</p> : <div className="mt-4 divide-y divide-line">{history.data.map((ride) => <article key={ride.reference} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-bold text-navy">{ride.pickupLocation} → {ride.destination}</p><p className="text-ink/60">{ride.reference} · {formatDate(ride.pickupDate)}</p></div><div className="text-right"><StatusBadge status={ride.status} /><p className="mt-1 font-semibold">{formatMoney(ride.fare, ride.currency)}</p></div></article>)}</div>}</section>
    </div>
  );
}

export default function DriverDashboardPage() {
  const { customer, loading, refresh, signOut } = useCustomer();
  return <Container className="max-w-5xl py-8 sm:py-12">{loading ? <LoadingState rows={2} /> : !customer ? <><h1 className="mb-2 text-center text-3xl font-bold tracking-tight text-navy">Driver sign in</h1><p className="mb-7 text-center text-sm text-ink/65">Sign in to receive and manage Tripzo taxi requests.</p><DriverSignIn onSignedIn={refresh} /></> : customer.role !== 'driver' ? <Notice tone="warn" title="Driver account required">Sign out and use a driver account to continue.<div className="mt-3"><Button variant="outline" onClick={signOut}>Sign out</Button></div></Notice> : <DriverWorkspace user={customer} signOut={signOut} />}</Container>;
}
