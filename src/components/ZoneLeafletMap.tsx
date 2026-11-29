import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { OccupancyBand } from '../lib/enums';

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

interface ZoneLeafletMapProps {
  zones: MapZoneItem[];
  selectedZoneId: string | null;
  onSelectZone: (zoneId: string) => void;
}

const BAND_COLORS: Record<OccupancyBand, string> = {
  NORMAL: '#16A34A',
  WARN: '#D97706',
  CRITICAL: '#DC2626',
  STALE: '#64748B',
};

export default function ZoneLeafletMap({
  zones,
  selectedZoneId,
  onSelectZone,
}: ZoneLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const coordsZones = zones.filter((z) => z.lat !== null && z.lng !== null);
    const center: [number, number] =
      coordsZones.length > 0
        ? [coordsZones[0].lat!, coordsZones[0].lng!]
        : [20.2961, 85.8245];

    const map = L.map(containerRef.current, {
      center,
      zoom: 16,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds: [number, number][] = [];

    for (const z of zones) {
      if (z.lat === null || z.lng === null) continue;
      bounds.push([z.lat, z.lng]);

      const color = BAND_COLORS[z.band] ?? '#64748B';
      const isSelected = z.zoneId === selectedZoneId;

      const circle = L.circleMarker([z.lat, z.lng], {
        radius: isSelected ? 18 : 14,
        fillColor: color,
        color: isSelected ? '#0F172A' : '#FFFFFF',
        weight: isSelected ? 3 : 2,
        opacity: 1,
        fillOpacity: 0.85,
      });

      const bandText = z.band === 'STALE' ? 'No data for 10 min' : `${z.occupancyPct}% (${z.band})`;
      circle.bindTooltip(`${z.zoneName}: ${bandText}`, {
        direction: 'top',
        offset: [0, -10],
      });
      circle.on('click', () => onSelectZone(z.zoneId));
      circle.addTo(group);
    }

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 17 });
    }
  }, [zones, selectedZoneId, onSelectZone]);

  return (
    <div
      ref={containerRef}
      className="w-full h-[380px] rounded-lg border border-slate-200 overflow-hidden bg-slate-100"
      aria-label="Interactive venue zone map"
    />
  );
}
