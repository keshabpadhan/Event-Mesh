import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Layers, LocateFixed } from 'lucide-react';
import { OccupancyBand } from '../lib/enums';
import styles from './ZoneLeafletMap.module.css';

export interface MapZoneItem {
  zoneId: string;
  zoneName: string;
  zoneType: string;
  capacity: number;
  count: number;
  occupancyPct: number;
  band: OccupancyBand;
  lat: number | null;
  lng: number | null;
}

export interface MapIncidentItem {
  id: string;
  zoneId: string;
  severity: 'SEV1' | 'SEV2' | 'SEV3';
  status: string;
  title: string;
}

interface ZoneLeafletMapProps {
  zones: MapZoneItem[];
  incidents?: MapIncidentItem[];
  selectedZoneId?: string | null;
  onSelectZone?: (zoneId: string) => void;
  onMapClick?: (lat: number, lng: number) => void;
  draftPin?: { lat: number; lng: number } | null;
  height?: number;
}

const BAND_COLORS: Record<OccupancyBand, string> = {
  NORMAL: '#22C55E', // Healthy Emerald
  WARN: '#F97316', // Alert Orange
  CRITICAL: '#EF4444', // Emergency Crimson
  STALE: '#737373', // Neutral Gray
};

type MapStyleKey = 'dark' | 'satellite' | 'street';

const TILE_LAYERS: Record<
  MapStyleKey,
  { label: string; url: string; attribution: string; maxNativeZoom: number }
> = {
  dark: {
    label: 'Dark Tactical',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
    maxNativeZoom: 16,
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
    maxNativeZoom: 18,
  },
  street: {
    label: 'Street Map',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap contributors',
    maxNativeZoom: 18,
  },
};

const STYLE_ORDER: MapStyleKey[] = ['dark', 'satellite', 'street'];

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export default function ZoneLeafletMap({
  zones,
  incidents = [],
  selectedZoneId = null,
  onSelectZone,
  onMapClick,
  draftPin = null,
  height = 420,
}: ZoneLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const zoneLayerRef = useRef<L.LayerGroup | null>(null);
  const draftLayerRef = useRef<L.LayerGroup | null>(null);
  const hasFittedRef = useRef(false);

  const onSelectZoneRef = useRef(onSelectZone);
  onSelectZoneRef.current = onSelectZone;

  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  const [mapStyle, setMapStyle] = useState<MapStyleKey>('dark');

  const fitAllZones = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const coords = zones
      .filter((z) => z.lat !== null && z.lng !== null)
      .map((z) => [z.lat!, z.lng!] as [number, number]);

    if (coords.length > 1) {
      map.fitBounds(coords, { padding: [46, 46], maxZoom: 16 });
    } else if (coords.length === 1) {
      map.setView(coords[0], 16);
    }
  }, [zones]);

  // Initialize Leaflet map once
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const coordsZones = zones.filter((z) => z.lat !== null && z.lng !== null);
    const center: [number, number] =
      coordsZones.length > 0
        ? [coordsZones[0].lat!, coordsZones[0].lng!]
        : [20.2961, 85.8245];

    const map = L.map(container, {
      center,
      zoom: 15,
      scrollWheelZoom: true,
      zoomControl: true,
      attributionControl: false,
    });

    const zoneGroup = L.layerGroup().addTo(map);
    const draftGroup = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onMapClickRef.current) {
        onMapClickRef.current(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
    });

    mapRef.current = map;
    zoneLayerRef.current = zoneGroup;
    draftLayerRef.current = draftGroup;

    // Ensure Leaflet recalculates tile bounds cleanly after layout paint
    const rafId = requestAnimationFrame(() => map.invalidateSize());
    const timerId = window.setTimeout(() => map.invalidateSize(), 180);
    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      zoneLayerRef.current = null;
      draftLayerRef.current = null;
      hasFittedRef.current = false;
    };
  }, []);

  // Manage Esri basemap tile layer (Dark Tactical / Satellite / Street)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const cfg = TILE_LAYERS[mapStyle];
    const layer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxNativeZoom: cfg.maxNativeZoom,
      maxZoom: 19,
      crossOrigin: true,
    }).addTo(map);
    layer.bringToBack();
    tileLayerRef.current = layer;
  }, [mapStyle]);

  // Recalculate size whenever explicit height prop changes (e.g. Split <-> Map)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const id = requestAnimationFrame(() => map.invalidateSize());
    return () => cancelAnimationFrame(id);
  }, [height]);

  // Render venue zones, pulsing sonar halos, and live incident counters
  useEffect(() => {
    const map = mapRef.current;
    const group = zoneLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds: [number, number][] = [];

    const activeIncidentsByZone = new Map<
      string,
      { total: number; sev1: number; titles: string[] }
    >();
    for (const inc of incidents) {
      if (inc.status === 'RESOLVED' || inc.status === 'CLOSED') continue;
      const entry = activeIncidentsByZone.get(inc.zoneId) ?? {
        total: 0,
        sev1: 0,
        titles: [],
      };
      entry.total += 1;
      if (inc.severity === 'SEV1') entry.sev1 += 1;
      entry.titles.push(`${inc.severity}: ${inc.title}`);
      activeIncidentsByZone.set(inc.zoneId, entry);
    }

    for (const z of zones) {
      if (z.lat === null || z.lng === null) continue;
      bounds.push([z.lat, z.lng]);

      const color = BAND_COLORS[z.band] ?? '#737373';
      const isSelected = z.zoneId === selectedZoneId;
      const incStats = activeIncidentsByZone.get(z.zoneId);
      const hasSev1 = (incStats?.sev1 ?? 0) > 0;
      const hasIncidents = (incStats?.total ?? 0) > 0;
      const shouldPulse = z.band === 'CRITICAL' || hasSev1;

      const cs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
      const selectColor = cs?.getPropertyValue('--accent-primary').trim() || '#B81D55';
      const labelBg = cs?.getPropertyValue('--bg-elevated').trim() || '#181818';
      const labelBorder = cs?.getPropertyValue('--border-strong').trim() || '#363636';
      const labelText = cs?.getPropertyValue('--text-primary').trim() || '#F5F5F5';

      // Geographic tactical zone perimeter ring
      const perimeterMeters = Math.min(75, Math.max(28, Math.sqrt(z.capacity) * 1.1));
      L.circle([z.lat, z.lng], {
        radius: perimeterMeters,
        color: isSelected ? selectColor : color,
        fillColor: color,
        weight: isSelected ? 2.5 : 1.5,
        opacity: isSelected ? 0.95 : 0.6,
        fillOpacity: z.band === 'CRITICAL' ? 0.24 : z.band === 'WARN' ? 0.18 : 0.12,
        interactive: false,
      }).addTo(group);

      // Pulsing sonar marker for Critical occupancy or active SEV-1 incident
      if (shouldPulse) {
        const sonarColor = hasSev1 || z.band === 'CRITICAL' ? '#EF4444' : '#F97316';
        const sonarIcon = L.divIcon({
          className: 'kinetix-map-icon',
          iconSize: [36, 36],
          iconAnchor: [18, 18],
          html: `<div style="position:relative;width:36px;height:36px;pointer-events:none;">
            <span class="kinetix-sonar-ring" style="border:2px solid ${sonarColor};background:${sonarColor}33;"></span>
          </div>`,
        });
        L.marker([z.lat, z.lng], {
          icon: sonarIcon,
          interactive: false,
        }).addTo(group);
      }

      // Interactive core node
      const node = L.circleMarker([z.lat, z.lng], {
        radius: isSelected ? 11 : 8,
        fillColor: color,
        color: isSelected ? selectColor : labelBg,
        weight: isSelected ? 3 : 2,
        opacity: 1,
        fillOpacity: 0.96,
      });

      const pctText = z.band === 'STALE' ? 'STALE' : `${Math.round(z.occupancyPct)}%`;
      const safeName = escapeHtml(z.zoneName);
      const incHtml = hasIncidents
        ? `<div style="margin-top:4px;color:var(--sev-1-text);font-weight:600;">${incStats!.total} active incident${
            incStats!.total > 1 ? 's' : ''
          }${hasSev1 ? ` (${incStats!.sev1} SEV-1)` : ''}</div>`
        : '';

      node.bindTooltip(
        `<div style="min-width:155px;">
          <div style="font-weight:700;color:${labelText};">${safeName}</div>
          <div style="margin-top:2px;font-family:monospace;color:${color};font-weight:600;">
            ${z.count.toLocaleString()} / ${z.capacity.toLocaleString()} (${pctText})
          </div>
          ${incHtml}
        </div>`,
        {
          direction: 'top',
          offset: [0, -10],
        }
      );

      if (onSelectZoneRef.current) {
        node.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectZoneRef.current?.(z.zoneId);
        });
      }
      node.addTo(group);

      // Permanent tactical label below each zone node
      const badgeHtml = hasIncidents
        ? `<span style="margin-left:5px;padding:0 4px;border-radius:3px;background:${
            hasSev1 ? '#EF4444' : '#F97316'
          };color:#000000;font-weight:700;font-size:9px;">!${incStats!.total}</span>`
        : '';

      const labelIcon = L.divIcon({
        className: 'kinetix-map-icon',
        iconSize: [0, 0],
        iconAnchor: [0, -12],
        html: `<div style="
          transform:translateX(-50%);
          display:inline-flex;
          align-items:center;
          white-space:nowrap;
          padding:2px 6px;
          border-radius:4px;
          background:${labelBg};
          border:1px solid ${isSelected ? selectColor : labelBorder};
          color:${labelText};
          font-size:10px;
          font-weight:600;
          line-height:1.2;
          box-shadow:0 4px 12px rgba(0,0,0,0.32);
          cursor:pointer;
        ">
          <span>${safeName}</span>
          <span style="margin-left:5px;font-family:monospace;color:${color};">${pctText}</span>
          ${badgeHtml}
        </div>`,
      });

      const labelMarker = L.marker([z.lat, z.lng], {
        icon: labelIcon,
        interactive: Boolean(onSelectZoneRef.current),
      });
      if (onSelectZoneRef.current) {
        labelMarker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectZoneRef.current?.(z.zoneId);
        });
      }
      labelMarker.addTo(group);
    }

    if (bounds.length > 1 && !hasFittedRef.current) {
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 16 });
      hasFittedRef.current = true;
    } else if (bounds.length === 1 && !hasFittedRef.current) {
      map.setView(bounds[0], 16);
      hasFittedRef.current = true;
    }
  }, [zones, incidents, selectedZoneId]);

  // Render optional draft pin (used in Plan Board coordinate picker)
  useEffect(() => {
    const draftGroup = draftLayerRef.current;
    if (!draftGroup) return;
    draftGroup.clearLayers();
    if (!draftPin) return;

    const cs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
    const pinColor = cs?.getPropertyValue('--accent-primary').trim() || '#B81D55';
    const pinBg = cs?.getPropertyValue('--wash-primary').trim() || 'rgba(184, 29, 85, 0.16)';

    const pinIcon = L.divIcon({
      className: 'kinetix-map-icon',
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      html: `<div style="width:24px;height:24px;border-radius:9999px;border:2px solid ${pinColor};background:${pinBg};display:flex;align-items:center;justify-content:center;">
        <div style="width:6px;height:6px;border-radius:9999px;background:${pinColor};"></div>
      </div>`,
    });

    L.marker([draftPin.lat, draftPin.lng], { icon: pinIcon, interactive: false })
      .bindTooltip(`New Zone Pin (${draftPin.lat.toFixed(4)}, ${draftPin.lng.toFixed(4)})`, {
        direction: 'top',
        offset: [0, -10],
      })
      .addTo(draftGroup);
  }, [draftPin]);

  const cycleStyle = () => {
    setMapStyle((prev) => {
      const idx = STYLE_ORDER.indexOf(prev);
      return STYLE_ORDER[(idx + 1) % STYLE_ORDER.length];
    });
  };

  const mappedCount = zones.filter((z) => z.lat !== null && z.lng !== null).length;

  return (
    <div data-lenis-prevent className={styles.wrapper}>
      <div
        ref={containerRef}
        style={{ height: `${height}px`, minHeight: `${height}px`, width: '100%' }}
        className={`${styles.mapCanvas} ${onMapClick ? styles.crosshair : ''}`}
        aria-label="Interactive tactical venue zone map"
      />

      {/* Top-Right Tactical Map HUD Controls */}
      <div className={styles.hudControls}>
        <button
          type="button"
          onClick={cycleStyle}
          className={styles.hudBtn}
          title="Switch map basemap (Dark Tactical, Satellite, Street)"
        >
          <Layers size={14} aria-hidden="true" />
          <span>{TILE_LAYERS[mapStyle].label}</span>
        </button>

        <button
          type="button"
          onClick={fitAllZones}
          className={styles.hudBtn}
          title="Recenter map to fit all venue zones"
        >
          <LocateFixed size={14} aria-hidden="true" />
          <span>Fit Venue</span>
        </button>
      </div>

      {/* Bottom-Left Tactical Legend Overlay */}
      <div className={styles.legend}>
        <div className={styles.legendItems}>
          <span className={styles.legendItem}>
            <span className={`${styles.dot} ${styles.dotOk}`} />
            <span>Normal</span>
          </span>
          <span className={styles.legendItem}>
            <span className={`${styles.dot} ${styles.dotWarn}`} />
            <span>Warn 80%+</span>
          </span>
          <span className={styles.legendItem}>
            <span className={`${styles.dot} ${styles.dotCrit}`} />
            <span>Critical 95%+</span>
          </span>
          <span className={styles.legendItem}>
            <span className={`${styles.dot} ${styles.dotStale}`} />
            <span>Stale</span>
          </span>
          {onMapClick && (
            <span className={styles.coordHint}>
              <Crosshair size={12} aria-hidden="true" />
              <span>Click map to set coordinates</span>
            </span>
          )}
        </div>
        {mappedCount === 0 && (
          <div className={styles.emptyNote}>
            No zone coordinates configured yet.
          </div>
        )}
      </div>
    </div>
  );
}
