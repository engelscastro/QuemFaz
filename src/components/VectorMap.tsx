import React, { useEffect, useState } from 'react';
import { MapPin, Navigation, Home, ShieldCheck } from 'lucide-react';

interface VectorMapProps {
  clientLoc: { x: number; y: number };
  providerLoc: { x: number; y: number } | null;
  status: string;
  onSelectLocation?: (loc: { x: number; y: number }) => void;
}

export const VectorMap: React.FC<VectorMapProps> = ({
  clientLoc,
  providerLoc,
  status,
  onSelectLocation
}) => {
  const [animatedProviderLoc, setAnimatedProviderLoc] = useState<{ x: number; y: number } | null>(null);

  // Smooth animation logic towards client location when status is 'accepted' or 'arrived'
  useEffect(() => {
    if (!providerLoc) {
      setAnimatedProviderLoc(null);
      return;
    }

    setAnimatedProviderLoc(providerLoc);

    if (status === 'accepted') {
      const interval = setInterval(() => {
        setAnimatedProviderLoc((curr) => {
          if (!curr) return null;
          
          // Distance to client
          const dx = clientLoc.x - curr.x;
          const dy = clientLoc.y - curr.y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          // If close enough, we are 'arrived'
          if (distance < 2) {
            clearInterval(interval);
            return clientLoc;
          }

          // Step size
          const step = 2; 
          return {
            x: curr.x + (dx / distance) * step,
            y: curr.y + (dy / distance) * step
          };
        });
      }, 500);

      return () => clearInterval(interval);
    } else if (status === 'arrived' || status === 'in_progress' || status === 'completed') {
      setAnimatedProviderLoc(clientLoc);
    }
  }, [providerLoc, status, clientLoc]);

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onSelectLocation) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    onSelectLocation({ x: Math.round(x), y: Math.round(y) });
  };

  return (
    <div className="relative w-full h-64 md:h-80 bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 shadow-inner">
      {/* City Map SVG Background */}
      <svg 
        className="w-full h-full cursor-crosshair select-none" 
        onClick={handleMapClick}
        viewBox="0 0 100 100" 
        preserveAspectRatio="none"
      >
        {/* Grids and Roads */}
        <defs>
          <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#grid)" />

        {/* Parks / Landmarks */}
        <rect x="10" y="15" width="20" height="15" rx="2" fill="rgba(34,197,94,0.08)" />
        <rect x="70" y="55" width="18" height="25" rx="3" fill="rgba(34,197,94,0.08)" />
        <circle cx="80" cy="20" r="8" fill="rgba(59,130,246,0.08)" />

        {/* Road Blocks / Buildings */}
        <g opacity="0.15">
          <rect x="5" y="40" width="12" height="12" rx="1" fill="#94a3b8" />
          <rect x="22" y="40" width="10" height="12" rx="1" fill="#94a3b8" />
          <rect x="45" y="10" width="15" height="12" rx="1" fill="#94a3b8" />
          <rect x="45" y="75" width="15" height="15" rx="1" fill="#94a3b8" />
          <rect x="15" y="75" width="10" height="15" rx="1" fill="#94a3b8" />
        </g>

        {/* Main Avenues (Vertical/Horizontal lines representing roads) */}
        <line x1="0" y1="35" x2="100" y2="35" stroke="rgba(255,255,255,0.12)" strokeWidth="3" />
        <line x1="0" y1="70" x2="100" y2="70" stroke="rgba(255,255,255,0.12)" strokeWidth="3" strokeDasharray="1,1" />
        <line x1="40" y1="0" x2="40" y2="100" stroke="rgba(255,255,255,0.12)" strokeWidth="3" />
        <line x1="68" y1="0" x2="68" y2="100" stroke="rgba(255,255,255,0.12)" strokeWidth="3" />

        {/* Active route path if provider is moving */}
        {animatedProviderLoc && status === 'accepted' && (
          <line 
            x1={animatedProviderLoc.x} 
            y1={animatedProviderLoc.y} 
            x2={clientLoc.x} 
            y2={clientLoc.y} 
            stroke="#f59e0b" 
            strokeWidth="0.8" 
            strokeDasharray="2,2" 
            className="animate-pulse"
          />
        )}
      </svg>

      {/* Floating HUD controls */}
      <div className="absolute top-3 left-3 bg-slate-950/90 border border-slate-800/85 px-3 py-1.5 rounded-lg text-[10px] text-zinc-400 font-mono flex items-center gap-1.5 backdrop-blur-sm shadow-md">
        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></span>
        <span>GPS ATIVO (MOCK)</span>
      </div>

      {onSelectLocation && (
        <div className="absolute bottom-3 left-3 bg-slate-950/80 border border-slate-800/80 px-2.5 py-1 rounded-md text-[10px] text-zinc-300 font-sans backdrop-blur-sm pointer-events-none">
          Clique no mapa para alterar seu endereço
        </div>
      )}

      {/* UI Pins (Overlay positions matched perfectly via simple Tailwind style percentages) */}
      
      {/* Client Pin */}
      <div 
        className="absolute transition-all duration-300 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
        style={{ left: `${clientLoc.x}%`, top: `${clientLoc.y}%` }}
      >
        <div className="bg-emerald-500 text-white p-1.5 rounded-full shadow-lg border border-white flex items-center justify-center animate-bounce">
          <Home className="w-4 h-4" />
        </div>
        <span className="mt-1 bg-slate-950/90 text-white text-[9px] font-semibold px-1.5 py-0.5 rounded border border-slate-800 backdrop-blur-sm">
          Sua Casa
        </span>
      </div>

      {/* Provider Scooter/Vehicle Pin */}
      {animatedProviderLoc && (
        <div 
          className="absolute transition-all duration-300 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
          style={{ left: `${animatedProviderLoc.x}%`, top: `${animatedProviderLoc.y}%` }}
        >
          <div className="bg-amber-500 text-white p-1.5 rounded-full shadow-lg border border-white flex items-center justify-center">
            <Navigation className="w-4 h-4 rotate-45 text-slate-950" />
          </div>
          <span className="mt-1 bg-slate-950/90 text-amber-400 text-[9px] font-semibold px-1.5 py-0.5 rounded border border-amber-500/30 backdrop-blur-sm flex items-center gap-1">
            <ShieldCheck className="w-2.5 h-2.5 text-amber-400" />
            <span>Prestador</span>
          </span>
        </div>
      )}
    </div>
  );
};
