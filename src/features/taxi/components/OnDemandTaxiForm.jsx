'use client';

import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';

import { Field, Input, Select } from '@/components/common/form';
import { Notice } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { TaxiMap } from '@/features/taxi/components/TaxiMap';
import { taxiService } from '@/features/taxi/services/taxi';
import { formatMoney, nowTimeInNepal, todayInNepal } from '@/lib/format';
import { errorMessage } from '@/services/api';

function PlaceField({ label, value, onChange }) {
  const listId = useId();
  const [text, setText] = useState('');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (text.trim().length < 3) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setBusy(true); setError('');
      try { setItems(await taxiService.searchPlaces(text, controller.signal)); }
      catch (e) { if (e.name !== 'AbortError') setError(errorMessage(e)); }
      finally { if (!controller.signal.aborted) setBusy(false); }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [text]);
  return <Field label={label} hint={error || (busy ? 'Searching Nepal locations…' : !value && text.trim().length >= 3 && !items.length ? 'No matching places found. Try a nearby landmark or city.' : '')}>
    <Input
      value={value?.label || text}
      placeholder="Search a place in Nepal"
      role="combobox"
      aria-autocomplete="list"
      aria-expanded={!value && items.length > 0}
      aria-controls={listId}
      onChange={(event) => {
        const nextText = event.target.value;
        setText(nextText);
        setItems([]);
        setError('');
        setBusy(nextText.trim().length >= 3);
        onChange(null);
      }}
    />
    {!value && text.trim().length >= 3 && items.length > 0 ? <ul id={listId} className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-line bg-white shadow-lg" role="listbox">{items.map((place) => <li key={`${place.lat},${place.lng}`} role="option" aria-selected="false"><button type="button" className="min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-mist focus-visible:bg-mist focus-visible:outline-none" onClick={() => { onChange(place); setText(''); setItems([]); }}>{place.label}</button></li>)}</ul> : null}
  </Field>;
}

export function OnDemandTaxiForm({ customer, onBooked }) {
  const [pickup, setPickup] = useState(null); const [dropoff, setDropoff] = useState(null);
  const [quote, setQuote] = useState(null); const [vehicleId, setVehicleId] = useState('');
  const [date, setDate] = useState(todayInNepal()); const [time, setTime] = useState('');
  const [passengers, setPassengers] = useState(1); const [phone, setPhone] = useState(customer.phone || '');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [attempt, setAttempt] = useState(null);
  const [pickTarget, setPickTarget] = useState('');

  async function getQuote(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try { const result = await taxiService.quote({ pickup, dropoff }); setQuote(result); setVehicleId(String(result.options[0]?.vehicleTypeId || '')); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function book(event) {
    event.preventDefault(); setBusy(true); setError('');
    const payload = { pickup, dropoff, vehicleTypeId: Number(vehicleId), when: 'later', pickupDate: date, pickupTime: time, passengers: Number(passengers), contactPhone: phone, paymentMethod };
    const fingerprint = JSON.stringify(payload); const key = attempt?.fingerprint === fingerprint ? attempt.key : crypto.randomUUID();
    setAttempt({ fingerprint, key });
    try { const result = await taxiService.request(payload, key); toast.success(paymentMethod === 'online' ? 'Taxi request created. Continue to online payment.' : 'Taxi request created. Pay the driver in cash.'); onBooked(result.bookingReference); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function setMapPoint(point) {
    const target = pickTarget;
    if (!target) return;
    setPickTarget('');
    setError('');
    setBusy(true);
    try {
      const place = await taxiService.reversePlace(point.lat, point.lng);
      if (!place) throw new Error('The selected map point could not be identified. Choose another point.');
      if (target === 'pickup') setPickup(place);
      else setDropoff(place);
      setQuote(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return <div className="space-y-5">
    <form className="space-y-3" onSubmit={getQuote}>
      <PlaceField label="Pickup location" value={pickup} onChange={(place) => { setPickup(place); setQuote(null); }} />
      <PlaceField label="Destination" value={dropoff} onChange={(place) => { setDropoff(place); setQuote(null); }} />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={pickTarget === 'pickup' ? 'default' : 'outline'} size="sm" disabled={busy} onClick={() => setPickTarget(pickTarget === 'pickup' ? '' : 'pickup')}>Pin pickup on map</Button>
          <Button type="button" variant={pickTarget === 'dropoff' ? 'default' : 'outline'} size="sm" disabled={busy} onClick={() => setPickTarget(pickTarget === 'dropoff' ? '' : 'dropoff')}>Pin destination on map</Button>
        </div>
        {pickTarget ? <p className="text-sm text-ink/65">Select a point on the map for the {pickTarget === 'pickup' ? 'pickup' : 'destination'}.</p> : null}
        <TaxiMap pickup={pickup} dropoff={dropoff} routePolyline={quote?.polyline} pickTarget={pickTarget} onMapPick={setMapPoint} />
      </div>
      <Button type="submit" variant="outline" disabled={!pickup || !dropoff || busy} loading={busy}>Get distance and fares</Button>
    </form>
    {error ? <Notice tone="danger">{error}</Notice> : null}
    {quote ? <>
      <p className="text-sm text-ink/70">Estimated driving distance: {quote.distanceKm} km · about {quote.minutes} minutes</p>
      {quote.options.length ? (
        <form className="space-y-3" onSubmit={book}>
          <Field label="Taxi type"><Select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>{quote.options.map((o) => <option key={o.vehicleTypeId} value={o.vehicleTypeId}>{o.name} · {formatMoney(o.total, o.currency)} · {o.driversNearby} nearby</option>)}</Select></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Pickup date"><Input type="date" min={todayInNepal()} value={date} onChange={(e) => setDate(e.target.value)} /></Field><Field label="Pickup time"><Input type="time" min={date === todayInNepal() ? nowTimeInNepal() : undefined} value={time} onChange={(e) => setTime(e.target.value)} /></Field></div>
          <Field label="Passengers"><Input type="number" min="1" max={quote.options.find((o) => String(o.vehicleTypeId) === vehicleId)?.passengerCapacity || 1} value={passengers} onChange={(e) => setPassengers(e.target.value)} /></Field>
          <Field label="Phone"><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required /></Field>
          <Field label="Payment method"><Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}><option value="cash">Cash to the driver</option><option value="online">Pay online with eSewa or Khalti</option></Select></Field>
          <p className="border-t border-line pt-3 font-semibold">Estimated total: {formatMoney(quote.options.find((o) => String(o.vehicleTypeId) === vehicleId)?.total || 0, quote.options[0]?.currency)}</p>
          <Button type="submit" variant="accent" disabled={!vehicleId || !time || !phone || busy} loading={busy} className="w-full">Request this taxi</Button>
        </form>
      ) : <Notice tone="warn">No taxi types are available for these locations right now.</Notice>}
    </> : null}
  </div>;
}
