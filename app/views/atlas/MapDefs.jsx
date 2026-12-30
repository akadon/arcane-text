import { memo } from 'react';

export const MapDefs = memo(function MapDefs() {
  return (
    <defs>
      <radialGradient id="mapLandGrad" cx="48%" cy="46%" r="72%">
        <stop offset="0%" stopColor="var(--map-land-hi, #273c33)" />
        <stop offset="100%" stopColor="var(--map-land, #1d2d27)" />
      </radialGradient>
      <linearGradient id="mapSeaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="var(--map-sea-hi, #163b4e)" />
        <stop offset="100%" stopColor="var(--map-sea, #0d2230)" />
      </linearGradient>
      <linearGradient id="mapHighlandGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="var(--map-highland-hi, #3d4b4f)" />
        <stop offset="100%" stopColor="var(--map-highland, #2b363a)" />
      </linearGradient>
      <radialGradient id="mapVignette" cx="50%" cy="50%" r="66%">
        <stop offset="55%" stopColor="rgba(0,0,0,0)" />
        <stop offset="100%" stopColor="var(--map-vignette, rgba(6,10,16,0.48))" />
      </radialGradient>
      <radialGradient id="scifiRiftGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="rgba(92,214,255,0.34)" />
        <stop offset="60%" stopColor="rgba(145,105,255,0.12)" />
        <stop offset="100%" stopColor="rgba(6,12,24,0)" />
      </radialGradient>
      <filter id="pinShadow" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="1.5" stdDeviation="2" floodColor="#000000" floodOpacity="0.48" />
      </filter>
    </defs>
  );
});

export const MapChrome = memo(function MapChrome({ width, height, wide, zoom }) {
  const cx = width - 34;
  const cy = wide ? 36 : 42;
  const scaleMiles = Math.max(1, Math.round(12 / Math.max(0.5, zoom)));

  return (
    <g className="map-chrome" pointerEvents="none">
      {/* Subtle cartographic vignette & corner frame ticks */}
      <rect width={width} height={height} fill="url(#mapVignette)" />
      <g stroke="var(--map-frame, rgba(232,192,118,0.28))" strokeWidth="1" fill="none">
        <path d="M8 22 V8 H22" />
        <path d={`M${width - 22} 8 H${width - 8} V22`} />
        <path d={`M8 ${height - 22} V${height - 8} H22`} />
        <path d={`M${width - 22} ${height - 8} H${width - 8} V${height - 22}`} />
      </g>

      {/* 8-point Cartographer's Compass Rose */}
      <g className="map-compass" transform={`translate(${cx} ${cy})`}>
        <circle r="17" className="map-compass-ring" />
        <circle r="13.5" fill="none" stroke="rgba(232,192,118,0.32)" strokeWidth="0.7" strokeDasharray="2 2" />
        {/* Intercardinal diagonals */}
        <path d="M0 -8 L2.2 -2.2 L8 0 L2.2 2.2 L0 8 L-2.2 2.2 L-8 0 L-2.2 -2.2 Z" fill="rgba(232,192,118,0.24)" transform="rotate(45)" />
        {/* Cardinal points */}
        <path d="M0 -11.5 L3.2 1.8 L0 0 L-3.2 1.8 Z" className="map-compass-needle" />
        <path d="M0 11.5 L2.6 -1.5 L0 0 L-2.6 -1.5 Z" fill="rgba(232,192,118,0.42)" />
        <circle r="1.8" fill="var(--gold-bright)" />
        <text y="-20" className="map-compass-label">N</text>
      </g>

      {/* Distance scale bar */}
      <g className="map-scale-bar" transform={`translate(16 ${height - 18})`}>
        <rect x="-4" y="-11" width="66" height="16" rx="4" className="map-scale-bg" />
        <path d="M0 0 H48 M0 -3 V2 M24 -2 V2 M48 -3 V2" stroke="var(--gold-bright)" strokeWidth="1.2" fill="none" />
        <text x="24" y="-4" textAnchor="middle" className="map-scale-label">{scaleMiles} leagues</text>
      </g>
    </g>
  );
});
