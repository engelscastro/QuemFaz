import { useState, useRef, useCallback, useEffect } from 'react';

/**
 * Hook de geolocalização real do dispositivo (navegador/celular).
 * - getOnce(): posição única (cliente informando onde está)
 * - startWatch()/stopWatch(): rastreamento contínuo (prestador em deslocamento)
 * Requer HTTPS ou localhost e permissão do usuário.
 */

export interface GeoFix {
  lat: number;
  lng: number;
  accuracy: number;       // metros
  speedKmh: number | null;
  heading: number | null;
  timestamp: number;
}

interface GeolocationState {
  fix: GeoFix | null;
  watching: boolean;
  error: string | null;
  updates: number;
  supported: boolean;
}

function toFix(pos: GeolocationPosition): GeoFix {
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracy: Math.round(pos.coords.accuracy),
    speedKmh: pos.coords.speed != null ? Math.round(pos.coords.speed * 3.6 * 10) / 10 : null,
    heading: pos.coords.heading != null && !Number.isNaN(pos.coords.heading) ? Math.round(pos.coords.heading) : null,
    timestamp: pos.timestamp,
  };
}

function describeError(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Permissão de localização negada. Autorize o acesso nas configurações do navegador.';
    case err.POSITION_UNAVAILABLE:
      return 'Localização indisponível no momento (sem sinal de GPS/rede).';
    case err.TIMEOUT:
      return 'Tempo esgotado ao obter a localização. Tente novamente.';
    default:
      return 'Erro desconhecido ao acessar o GPS.';
  }
}

const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15000,
  maximumAge: 5000,
};

export function useGeolocation(onUpdate?: (fix: GeoFix) => void) {
  const supported = typeof navigator !== 'undefined' && 'geolocation' in navigator;
  const [state, setState] = useState<GeolocationState>({
    fix: null, watching: false, error: null, updates: 0, supported,
  });
  const watchIdRef = useRef<number | null>(null);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const getOnce = useCallback(() => {
    if (!supported) return;
    setState(s => ({ ...s, error: null }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const fix = toFix(pos);
        setState(s => ({ ...s, fix, updates: s.updates + 1, error: null }));
        onUpdateRef.current?.(fix);
      },
      (err) => setState(s => ({ ...s, error: describeError(err) })),
      GEO_OPTIONS
    );
  }, [supported]);

  const startWatch = useCallback(() => {
    if (!supported || watchIdRef.current != null) return;
    setState(s => ({ ...s, watching: true, error: null }));
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const fix = toFix(pos);
        setState(s => ({ ...s, fix, updates: s.updates + 1, error: null }));
        onUpdateRef.current?.(fix);
      },
      (err) => setState(s => ({ ...s, error: describeError(err), watching: false })),
      GEO_OPTIONS
    );
  }, [supported]);

  const stopWatch = useCallback(() => {
    if (watchIdRef.current != null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setState(s => ({ ...s, watching: false }));
  }, []);

  useEffect(() => () => {
    if (watchIdRef.current != null) navigator.geolocation.clearWatch(watchIdRef.current);
  }, []);

  return { ...state, getOnce, startWatch, stopWatch };
}
