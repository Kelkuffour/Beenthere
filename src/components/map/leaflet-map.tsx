'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Map as LMap, LayerGroup, Marker } from 'leaflet';
import { publicEnv } from '@/lib/public-env';

export interface MapMarker { id: string; lat: number; lng: number; label: string; href?: string; html?: string }

// Map colours mirror the design tokens (Leaflet markers are raw HTML, outside Tailwind).
const INK = '#191919';
const ACCENT = '#315c45';
const SURFACE = '#ffffff';

function pinIcon(L: typeof import('leaflet'), active = false) {
  const size = active ? 26 : 20;
  return L.divIcon({
    className: 'bt-pin',
    html: `<span style="display:grid;place-items:center;width:${size}px;height:${size}px;border-radius:50%;background:${active ? ACCENT : INK};border:2.5px solid ${SURFACE};box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform 150ms"><span style="width:6px;height:6px;border-radius:50%;background:${SURFACE}"></span></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function clusterIcon(L: typeof import('leaflet'), count: number) {
  const size = count < 10 ? 34 : count < 50 ? 40 : 48;
  return L.divIcon({
    className: 'bt-cluster',
    html: `<span style="display:grid;place-items:center;width:${size}px;height:${size}px;border-radius:50%;background:${INK};color:${SURFACE};font:600 13px/1 var(--font-sans);border:3px solid ${SURFACE};box-shadow:0 1px 4px rgba(0,0,0,.3)">${count}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

/** Greedy screen-space clustering: markers within one cell (in pixels) at this zoom are grouped. */
function clusterMarkers(map: LMap, markers: MapMarker[], cell = 52) {
  const groups = new Map<string, MapMarker[]>();
  for (const m of markers) {
    const pt = map.latLngToLayerPoint([m.lat, m.lng]);
    const key = `${Math.floor(pt.x / cell)}:${Math.floor(pt.y / cell)}`;
    const g = groups.get(key);
    if (g) g.push(m); else groups.set(key, [m]);
  }
  return [...groups.values()];
}

/**
 * Thin Leaflet wrapper. Tiles come from NEXT_PUBLIC_MAP_TILE_URL (OSM-compatible).
 * - markers: static pins with optional popups
 * - picker: a draggable pin; click or drag to choose a point
 * - onBoundsChange: for map discovery (debounced by caller)
 */
export function LeafletMap({
  center, zoom = 15, markers = [], picker, onPick, onBoundsChange, className, interactive = true, label, fitMarkers, cluster, selectedId, onSelect,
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
  /** Group nearby markers into numbered clusters that zoom in when tapped. */
  cluster?: boolean;
  selectedId?: string | null;
  /** When set, tapping a marker selects it instead of opening a popup. */
  onSelect?: (id: string | null) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const pickerRef = useRef<Marker | null>(null);
  const LRef = useRef<typeof import('leaflet') | null>(null);
  const cbs = useRef({ onPick, onBoundsChange, onSelect });
  useEffect(() => { cbs.current = { onPick, onBoundsChange, onSelect }; });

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
      if (cbs.current.onSelect) map.on('click', () => cbs.current.onSelect?.(null));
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
      const groups = cluster ? clusterMarkers(map, markers) : markers.map((m) => [m]);
      for (const g of groups) {
        if (g.length > 1 && !g.some((m) => m.id === selectedId)) {
          const bounds = L.latLngBounds(g.map((m) => [m.lat, m.lng]));
          const c = L.marker(bounds.getCenter(), { icon: clusterIcon(L, g.length), title: `${g.length} places`, alt: `${g.length} places, zoom in`, keyboard: true });
          c.on('click', () => map.flyToBounds(bounds.pad(0.4), { maxZoom: Math.min(map.getZoom() + 3, 18), duration: 0.35 }));
          c.addTo(layer);
          continue;
        }
        for (const m of g) {
          const active = m.id === selectedId;
          const marker = L.marker([m.lat, m.lng], { icon: pinIcon(L, active), title: m.label, alt: m.label, keyboard: true, zIndexOffset: active ? 1000 : 0 });
          if (cbs.current.onSelect) marker.on('click', () => cbs.current.onSelect?.(m.id));
          else if (m.html) marker.bindPopup(m.html, { maxWidth: 240, minWidth: 200 });
          marker.addTo(layer);
        }
      }
      if (fitMarkers && markers.length > 1) map.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lng])), { padding: [30, 30], maxZoom: 15 });
    };
    draw();
    const node = el.current;
    const map = mapRef.current;
    node?.addEventListener('bt-map-ready', draw);
    if (cluster) map?.on('zoomend', draw);
    return () => { node?.removeEventListener('bt-map-ready', draw); if (cluster) map?.off('zoomend', draw); };
  }, [markers, fitMarkers, cluster, selectedId]);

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
