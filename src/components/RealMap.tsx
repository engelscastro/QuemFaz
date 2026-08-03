import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

/**
 * Mapa real (Leaflet + OpenStreetMap — gratuito, sem chave de API).
 * - Pin do cliente (casa, verde) e do prestador (navegação, laranja)
 * - Linha tracejada entre os dois + ajuste automático de enquadramento
 * - Clique para escolher o local (quando onSelect é passado)
 */

export interface LatLng {
  lat: number;
  lng: number;
}

interface RealMapProps {
  center: LatLng;
  client?: LatLng | null;
  provider?: LatLng | null;
  onSelect?: (pos: LatLng) => void;
  heightClass?: string;
  /** Rótulo do HUD (ex.: "GPS AO VIVO"). */
  hudLabel?: string;
  /**
   * Geometria da melhor rota (ruas reais), calculada no servidor via OSRM.
   * Sem essa prop, cai de volta para uma linha reta tracejada entre os pontos.
   */
  routeGeometry?: LatLng[] | null;
  /** Distância e tempo estimado da rota, exibidos como selo no mapa. */
  routeInfo?: { distanceKm: number; durationMin: number } | null;
}

// Ícones (mesmo desenho do lucide-react "home"/"wrench"), como SVG estático — o divIcon do
// Leaflet só aceita uma string de HTML, então não dá para renderizar um componente React aqui.
const homeIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5 12 3l9 6.5"/><path d="M5 10v10a1 1 0 0 0 1 1h3v-6h6v6h3a1 1 0 0 0 1-1V10"/></svg>`;
const wrenchIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`;

const clientIcon = L.divIcon({
  className: '',
  html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-4px)">
    <div style="background:#10b981;border:2.5px solid #fff;border-radius:9999px;width:30px;height:30px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.35)">${homeIconSvg}</div>
    <div style="background:rgba(2,6,23,.9);color:#fff;font-size:9px;font-weight:700;padding:2px 6px;border-radius:5px;margin-top:3px;white-space:nowrap;font-family:Inter,sans-serif">Cliente</div>
  </div>`,
  iconSize: [30, 48],
  iconAnchor: [15, 15],
});

const providerIcon = L.divIcon({
  className: '',
  html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-4px)">
    <div style="background:#f97316;border:2.5px solid #fff;border-radius:9999px;width:30px;height:30px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.35)">${wrenchIconSvg}</div>
    <div style="background:rgba(2,6,23,.9);color:#fdba74;font-size:9px;font-weight:700;padding:2px 6px;border-radius:5px;margin-top:3px;white-space:nowrap;font-family:Inter,sans-serif">Prestador</div>
  </div>`,
  iconSize: [30, 48],
  iconAnchor: [15, 15],
});

export const RealMap: React.FC<RealMapProps> = ({
  center,
  client,
  provider,
  onSelect,
  heightClass = 'h-64 md:h-80',
  hudLabel,
  routeGeometry,
  routeInfo,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clientMarkerRef = useRef<L.Marker | null>(null);
  const providerMarkerRef = useRef<L.Marker | null>(null);
  const routeRef = useRef<L.Polyline | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const userInteractedRef = useRef(false);

  // Criação do mapa (uma única vez)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // Estilo minimalista (CartoDB Positron, sem rótulos/POIs) — foca na malha viária
    // (ruas, avenidas, ciclovias) em vez de prédios, parques e pontos de interesse.
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
      subdomains: 'abcd',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      onSelectRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    // Se o usuário mexer no mapa, paramos de recentralizar automaticamente
    map.on('dragstart zoomstart', () => { userInteractedRef.current = true; });

    mapRef.current = map;

    // Dentro de contêineres flexíveis (frames de celular), o Leaflet precisa
    // recalcular o tamanho após o layout estabilizar
    const invalidate = () => map.invalidateSize();
    const t1 = setTimeout(invalidate, 100);
    const t2 = setTimeout(invalidate, 500);
    const observer = new ResizeObserver(invalidate);
    observer.observe(containerRef.current);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      clientMarkerRef.current = null;
      providerMarkerRef.current = null;
      routeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Atualização de pins, rota e enquadramento
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Pin do cliente
    if (client) {
      if (!clientMarkerRef.current) {
        clientMarkerRef.current = L.marker([client.lat, client.lng], { icon: clientIcon }).addTo(map);
      } else {
        clientMarkerRef.current.setLatLng([client.lat, client.lng]);
      }
    } else if (clientMarkerRef.current) {
      clientMarkerRef.current.remove();
      clientMarkerRef.current = null;
    }

    // Pin do prestador
    if (provider) {
      if (!providerMarkerRef.current) {
        providerMarkerRef.current = L.marker([provider.lat, provider.lng], { icon: providerIcon }).addTo(map);
      } else {
        providerMarkerRef.current.setLatLng([provider.lat, provider.lng]);
      }
    } else if (providerMarkerRef.current) {
      providerMarkerRef.current.remove();
      providerMarkerRef.current = null;
    }

    // Rota entre os dois: usa a geometria real (ruas), calculada no servidor via OSRM;
    // sem ela (ainda carregando ou indisponível), cai de volta para uma linha reta tracejada.
    if (client && provider) {
      const hasRealRoute = routeGeometry && routeGeometry.length > 1;
      const points: [number, number][] = hasRealRoute
        ? routeGeometry!.map((p) => [p.lat, p.lng] as [number, number])
        : [[provider.lat, provider.lng], [client.lat, client.lng]];

      if (!routeRef.current) {
        routeRef.current = L.polyline(points, hasRealRoute
          ? { color: '#f59e0b', weight: 4, opacity: 0.9 }
          : { color: '#f59e0b', weight: 3, dashArray: '8 8', opacity: 0.85 }
        ).addTo(map);
      } else {
        routeRef.current.setLatLngs(points);
        routeRef.current.setStyle(hasRealRoute
          ? { weight: 4, dashArray: undefined, opacity: 0.9 }
          : { weight: 3, dashArray: '8 8', opacity: 0.85 }
        );
      }
    } else if (routeRef.current) {
      routeRef.current.remove();
      routeRef.current = null;
    }

    // Enquadramento automático (respeita interação manual do usuário)
    if (!userInteractedRef.current) {
      if (client && provider) {
        map.fitBounds(L.latLngBounds([client.lat, client.lng], [provider.lat, provider.lng]), {
          padding: [48, 48], maxZoom: 16,
        });
      } else if (client) {
        map.setView([client.lat, client.lng], map.getZoom() < 13 ? 15 : map.getZoom());
      } else {
        map.setView([center.lat, center.lng], map.getZoom());
      }
    }
  }, [client?.lat, client?.lng, provider?.lat, provider?.lng, center.lat, center.lng, routeGeometry]);

  return (
    <div className={`relative isolate w-full ${heightClass} bg-slate-200 rounded-2xl overflow-hidden border border-slate-300 shadow-inner`}>
      <div ref={containerRef} className="absolute inset-0 z-0" />

      {hudLabel && (
        <div className="absolute top-3 left-3 z-[500] bg-slate-950/90 border border-slate-800/85 px-3 py-1.5 rounded-lg text-[10px] text-zinc-300 font-mono flex items-center gap-1.5 backdrop-blur-sm shadow-md pointer-events-none">
          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></span>
          <span>{hudLabel}</span>
        </div>
      )}

      {onSelect && (
        <div className="absolute bottom-3 left-3 z-[500] bg-slate-950/80 border border-slate-800/80 px-2.5 py-1 rounded-md text-[10px] text-zinc-300 backdrop-blur-sm pointer-events-none">
          Toque no mapa para marcar o local do serviço
        </div>
      )}

      {routeInfo && (
        <div className="absolute top-3 right-3 z-[500] bg-slate-950/90 border border-slate-800/85 px-3 py-1.5 rounded-lg text-[10px] text-white font-bold backdrop-blur-sm shadow-md pointer-events-none flex items-center gap-1.5">
          <span className="text-amber-400">{routeInfo.distanceKm} km</span>
          <span className="text-zinc-500">•</span>
          <span>{routeInfo.durationMin} min</span>
        </div>
      )}
    </div>
  );
};
