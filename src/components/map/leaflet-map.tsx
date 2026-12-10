'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Map as LMap, LayerGroup, Marker } from 'leaflet';
import { publicEnv } from '@/lib/public-env';

export interface MapMarker { id: string; lat: number; lng: number; label: string; href?: string; html?: string }

function pinIcon(L: typeof import('leaflet'), active = false) {
  return L.divIcon({
    className: 'bt-pin',
    html: `<span style="display:block;width:18px;height:18px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${active ? '#8e3413' : '#b0431b'};border:2px solid #fffdf9;box-shadow:0 1px 4px rgba(0,0,0,.35)"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 18],
    popupAnchor: [0, -18],
  });
}

/**
 * Thin Leaflet wrapper. Tiles come from NEXT_PUBLIC_MAP_TILE_URL (OSM-compatible).
 * - markers: static pins with optional popups
 * - picker: a draggable pin; click or drag to choose a point
 * - onBoundsChange: for map discovery (debounced by caller)
 */
export function LeafletMap({
  center, zoom = 15, markers = [], picker, onPick, onBoundsChange, className, interactive = true, label, fitMarkers,
}: {
  center: { lat: number; lng: number };
  zoom?: number;
  markers?: MapMarker[];
  picker?: { lat: number; lng: number } | null;
  onPick?: (p: { lat: number; lng: number }) => void;
  onBoundsChange?: (b: [number, number, number, number], zoom: number) => void;
  className?: string;
  interactive?: boolean;
  label: string;
  fitMarkers?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const pickerRef = useRef<Marker | null>(null);
  const LRef = useRef<typeof import('leaflet') | null>(null);
  const cbs = useRef({ onPick, onBoundsChange });
  useEffect(() => { cbs.current = { onPick, onBoundsChange }; });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(el.current, {
        center: [center.lat, center.lng], zoom, zoomControl: interactive, dragging: interactive, scrollWheelZoom: false,
        touchZoom: interactive, doubleClickZoom: interactive, boxZoom: interactive, keyboard: interactive, attributionControl: true,
      });
      L.tileLayer(publicEnv.tileUrl, { attribution: publicEnv.tileAttribution, maxZoom: 19, subdomains: 'abcd', detectRetina: true }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      if (cbs.current.onPick) {
        map.on('click', (e) => cbs.current.onPick?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      }
      const emit = () => {
        const b = map.getBounds();
        cbs.current.onBoundsChange?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], map.getZoom());
      };
      map.on('moveend', emit);
      emit();
      // Trigger the marker effect now that the map exists.
      el.current.dispatchEvent(new Event('bt-map-ready'));
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Markers
  useEffect(() => {
    const draw = () => {
      const L = LRef.current; const layer = layerRef.current; const map = mapRef.current;
      if (!L || !layer || !map) return;
      layer.clearLayers();
      for (const m of markers) {
        const marker = L.marker([m.lat, m.lng], { icon: pinIcon(L), title: m.label, alt: m.label, keyboard: true });
        if (m.html) marker.bindPopup(m.html, { maxWidth: 240, minWidth: 200 });
        marker.addTo(layer);
      }
      if (fitMarkers && markers.length > 1) map.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lng])), { padding: [30, 30], maxZoom: 15 });
    };
    draw();
    const node = el.current;
    node?.addEventListener('bt-map-ready', draw);
    return () => node?.removeEventListener('bt-map-ready', draw);
  }, [markers, fitMarkers]);

  // Picker pin
  useEffect(() => {
    const sync = () => {
      const L = LRef.current; const map = mapRef.current;
      if (!L || !map) return;
      if (!picker) { pickerRef.current?.remove(); pickerRef.current = null; return; }
      if (!pickerRef.current) {
        pickerRef.current = L.marker([picker.lat, picker.lng], { icon: pinIcon(L, true), draggable: true, title: 'Selected location', alt: 'Selected location' }).addTo(map);
        pickerRef.current.on('dragend', () => {
          const p = pickerRef.current!.getLatLng();
          cbs.current.onPick?.({ lat: p.lat, lng: p.lng });
        });
      } else {
        pickerRef.current.setLatLng([picker.lat, picker.lng]);
      }
      if (!map.getBounds().contains([picker.lat, picker.lng])) map.setView([picker.lat, picker.lng], Math.max(map.getZoom(), 16));
    };
    sync();
    const node = el.current;
    node?.addEventListener('bt-map-ready', sync);
    return () => node?.removeEventListener('bt-map-ready', sync);
  }, [picker]);

  // Re-centre when the requested centre changes (e.g. city switch)
  useEffect(() => {
    mapRef.current?.setView([center.lat, center.lng], zoom);
  }, [center.lat, center.lng, zoom]);

  return <div ref={el} role="region" aria-label={label} className={className} />;
}
