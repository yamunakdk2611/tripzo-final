'use client';

import { CircleMarker, MapContainer, Popup, TileLayer, Polyline, useMap, useMapEvents } from 'react-leaflet';
import { useEffect } from 'react';

const NEPAL_CENTER = [28.3949, 84.124];

function decodePolyline(encoded) {
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    const values = [];
    for (let coordinate = 0; coordinate < 2; coordinate += 1) {
      let result = 0;
      let shift = 0;
      let byte;
      do {
        if (index >= encoded.length) return points;
        byte = encoded.charCodeAt(index) - 63;
        index += 1;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      values.push(result & 1 ? ~(result >> 1) : result >> 1);
    }
    lat += values[0];
    lng += values[1];
    points.push([lat / 1e5, lng / 1e5]);
  }

  return points;
}

function MapClick({ enabled, onPick }) {
  useMapEvents({
    click(event) {
      if (enabled) onPick({ lat: event.latlng.lat, lng: event.latlng.lng });
    },
  });
  return null;
}

function FitLocations({ pickup, dropoff }) {
  const map = useMap();
  const pickupLat = pickup?.lat;
  const pickupLng = pickup?.lng;
  const dropoffLat = dropoff?.lat;
  const dropoffLng = dropoff?.lng;

  useEffect(() => {
    const points = [
      pickupLat !== undefined && pickupLng !== undefined ? [pickupLat, pickupLng] : null,
      dropoffLat !== undefined && dropoffLng !== undefined ? [dropoffLat, dropoffLng] : null,
    ].filter(Boolean);
    if (points.length === 2) map.fitBounds(points, { padding: [32, 32] });
    else if (points.length === 1) map.setView(points[0], 13);
  }, [map, pickupLat, pickupLng, dropoffLat, dropoffLng]);

  return null;
}

export default function TaxiMapCanvas({
  pickup,
  dropoff,
  driverLocation,
  routePolyline,
  pickTarget,
  onMapPick,
}) {
  const route = routePolyline ? decodePolyline(routePolyline) : [];
  const canPick = Boolean(pickTarget && onMapPick);

  return (
    <MapContainer
      center={pickup ? [pickup.lat, pickup.lng] : NEPAL_CENTER}
      zoom={7}
      scrollWheelZoom
      className={`h-80 w-full rounded-xl ${canPick ? 'cursor-crosshair' : ''}`}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapClick enabled={canPick} onPick={onMapPick} />
      <FitLocations pickup={pickup} dropoff={dropoff} />
      {route.length > 1 ? <Polyline positions={route} pathOptions={{ color: '#12853a', weight: 5 }} /> : null}
      {pickup ? (
        <CircleMarker center={[pickup.lat, pickup.lng]} radius={9} pathOptions={{ color: '#08214c', fillColor: '#0c7399', fillOpacity: 1 }}>
          <Popup>Pickup: {pickup.label || 'Pickup location'}</Popup>
        </CircleMarker>
      ) : null}
      {dropoff ? (
        <CircleMarker center={[dropoff.lat, dropoff.lng]} radius={9} pathOptions={{ color: '#08214c', fillColor: '#f7d88c', fillOpacity: 1 }}>
          <Popup>Destination: {dropoff.label || 'Drop-off location'}</Popup>
        </CircleMarker>
      ) : null}
      {driverLocation ? (
        <CircleMarker center={[driverLocation.lat, driverLocation.lng]} radius={8} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#dc2626', fillOpacity: 1 }}>
          <Popup>Driver location</Popup>
        </CircleMarker>
      ) : null}
    </MapContainer>
  );
}
