import { memo } from 'react';

// Geography in the same units as world-genesis. The camera moves roads, walls and terrain together.
// Uses semantic CSS variables (--map-*) so Dark Obsidian and Light Parchment themes stay crisp.
const Realm = memo(function Realm({ nodes, scale, height }) {
  const towns = nodes.filter(n => n.environment === 'town' || n.environment === 'scifi');
  const rifts = nodes.filter(n => n.environment === 'scifi' || /rift|nexus|spire|void/i.test(n.name || ''));

  return (
    <g transform={`translate(210 ${height / 2}) scale(${scale})`} pointerEvents="none">
      {/* Base landmass */}
      <rect x="-1400" y="-1400" width="2800" height="2800" fill="var(--map-land, #24362e)" />

      {/* Subtle cartographic graticule */}
      <g stroke="var(--map-grid, rgba(232, 206, 152, 0.07))" strokeWidth="1" fill="none">
        {[-360, -240, -120, 0, 120, 240, 360].map(x => (
          <line key={`gx-${x}`} x1={x} y1="-520" x2={x} y2="620" />
        ))}
        {[-360, -240, -120, 0, 120, 240, 360].map(y => (
          <line key={`gy-${y}`} x1="-460" y1={y} x2="460" y2={y} />
        ))}
      </g>

      {/* Biome landmasses */}
      <path d="M-440 -380L-120 -330 Q-85 -180 80 -151T440 -90V-510H-440Z" fill="var(--map-highland, #364245)" />
      <path d="M-440 -190 Q-80 -226 -43 -93 T-290 53L-440 43Z" fill="var(--map-forest, #18352d)" />
      <path d="M-450 96 Q-275 68 -165 138 T-76 310L-115 700H-450Z" fill="var(--map-sea, #123142)" stroke="var(--map-coast, #5c8a91)" strokeWidth="3.5" />
      <path d="M-88 320 Q20 91 89 73T371 105L450 700Z" fill="var(--map-marsh, #223f3c)" />

      {/* Topographic elevation contours */}
      <g fill="none" stroke="var(--map-contour, rgba(232, 206, 152, 0.13))" strokeWidth="1.2">
        <path d="M-410 -340 Q-140 -290 60 -175 T410 -120" strokeDasharray="6 4" />
        <path d="M-380 -270 Q-120 -230 95 -135 T390 -65" />
        <path d="M-370 -140 Q-120 -170 -75 -70 T-270 25" strokeDasharray="4 4" />
        <path d="M-40 270 Q45 135 125 110 T345 140" />
      </g>

      {/* Coastline wave ripples */}
      <g fill="none" stroke="var(--map-coast, #5c8a91)" strokeOpacity="0.45" strokeWidth="1.5">
        <path d="M-430 112 Q-275 88 -178 152 T-96 312" />
        <path d="M-415 130 Q-280 110 -195 170 T-122 325" strokeOpacity="0.28" strokeDasharray="10 6" />
        <path d="M-350 265 Q-325 256 -300 265 T-250 265" strokeOpacity="0.4" />
        <path d="M-290 330 Q-265 322 -240 330 T-190 330" strokeOpacity="0.35" />
      </g>

      {/* River with soft banks */}
      <path d="M16 -360 Q-67 -195 3 -90T18 16 Q-15 90 -140 115" fill="none" stroke="var(--map-coast, #5c8a91)" strokeOpacity="0.32" strokeWidth="15" strokeLinecap="round" />
      <path d="M16 -360 Q-67 -195 3 -90T18 16 Q-15 90 -140 115" fill="none" stroke="var(--map-river, #54838d)" strokeWidth="8.5" strokeLinecap="round" />
      <path d="M16 -360 Q-67 -195 3 -90T18 16 Q-15 90 -140 115" fill="none" stroke="rgba(215, 240, 245, 0.28)" strokeWidth="1.8" strokeDasharray="14 10" />

      {/* Ancient realm trade roads */}
      <path
        d="M-200 -400L-95 -230 -49 -128 -73 -63 -52 1 -118 72 -126 108 M-49 -128L38 -117 89 -68 82 22 159 84 235 262 M82 22L327 -98"
        fill="none"
        stroke="var(--map-road, #d8c99a)"
        strokeOpacity=".58"
        strokeWidth="2.2"
        strokeDasharray="8 5"
      />

      {/* Mountain range */}
      {Array.from({ length: 19 }, (_, i) => (
        <g key={i} transform={`translate(${i * 30 - 278} ${-195 + Math.sin(i * 3) * 25})`}>
          <path d="M-30 20L0 -27 30 20Z" fill="var(--map-peak, #67736e)" stroke="var(--map-peak-stroke, #283838)" strokeWidth="2" />
          <path d="M0 -27L30 20 7 11Z" fill="var(--map-peak-shade, #3c4b47)" />
          <path d="M-12 -8L0 -27 12 -8 3 -13 -3 -7Z" fill="var(--map-snow, #c6d2c9)" />
        </g>
      ))}

      {/* Forest canopy clusters */}
      {Array.from({ length: 65 }, (_, i) => (
        <path
          key={i}
          transform={`translate(${-164 + Math.cos(i * 2.4) * Math.sqrt(i) * 14} ${-74 + Math.sin(i * 2.4) * Math.sqrt(i) * 11})`}
          d="M0 -12L-9 5H-2V10H2V5H9Z"
          fill="var(--map-tree, #3f6a52)"
          stroke="var(--map-tree-stroke, #14322b)"
          strokeWidth="1.8"
        />
      ))}

      {/* Marsh reeds */}
      {Array.from({ length: 30 }, (_, i) => (
        <path
          key={i}
          transform={`translate(${87 + (i % 6) * 29} ${82 + Math.floor(i / 6) * 32 + 8 * Math.sin(i)})`}
          d="M-10 0Q-5 -4 0 0T10 0 M-4 5H11"
          stroke="var(--map-reed, #658a88)"
          strokeWidth="2"
          fill="none"
        />
      ))}

      {/* Rift & arcane anomaly halos */}
      {rifts.map(r => (
        <g key={`rift-${r.name}`} transform={`translate(${r.x} ${r.y})`} opacity="0.5">
          <circle r="54" fill="none" stroke="#5cd6ff" strokeWidth="1.4" strokeDasharray="5 5" />
          <circle r="68" fill="none" stroke="#9b7bff" strokeWidth="1" strokeDasharray="2 7" />
        </g>
      ))}

      {/* Settlements & Arcologies */}
      {towns.map(n => (
        n.environment === 'scifi' ? (
          <g key={n.name} transform={`translate(${n.x} ${n.y}) scale(0.84)`}>
            <polygon points="0,-42 36,-21 36,21 0,42 -36,21 -36,-21" fill="var(--map-scifi-fill, #102736)" stroke="#5cd6ff" strokeWidth="3.5" />
            <polygon points="0,-24 21,-12 21,12 0,24 -21,12 -21,-12" fill="none" stroke="#8de4ff" strokeWidth="1.8" opacity="0.88" />
            <line x1="-36" y1="0" x2="36" y2="0" stroke="#5cd6ff" strokeWidth="1.2" opacity="0.45" />
            <line x1="0" y1="-42" x2="0" y2="42" stroke="#5cd6ff" strokeWidth="1.2" opacity="0.45" />
            <circle cx="0" cy="0" r="7" fill="#5cd6ff" opacity="0.92" />
          </g>
        ) : (
          <g key={n.name} transform={`translate(${n.x} ${n.y}) scale(${n.name === 'Aurelia Crossing' ? 1.04 : 0.68})`}>
            <path d="M-43 -16L-15 -39 31 -32 45 4 22 35 -23 40 -44 18Z" fill="var(--map-town-fill, #5c4e3b)" stroke="var(--map-town-wall, #e2c28e)" strokeWidth="4" />
            <path d="M-43 5H45 M0 -36V38 M-33 -23L25 29" fill="none" stroke="var(--map-town-road, #b9996b)" strokeWidth="3" />
            {[-1, 1].flatMap(x => [-1, 1].map(y => (
              <rect key={`${x},${y}`} x={x * 21 - 7} y={y * 16 - 7} width="14" height="14" rx="1.5" fill="var(--map-roof, #9a704e)" stroke="var(--map-town-wall, #d5ba89)" />
            )))}
            <circle cx="0" cy="0" r="6" fill="var(--map-town-wall, #e2c28e)" opacity="0.7" />
          </g>
        )
      ))}

      {/* Region cartouche labels */}
      <g fontSize="14" fontWeight="bold" letterSpacing="3.4" fill="var(--map-label, #dbe0c6)" opacity=".78" textAnchor="middle">
        <text y="-248">HIGHLANDS</text>
        <text x="-170" y="-132">DEEPWOOD</text>
        <text x="148" y="148">FENMARSH</text>
        <text x="-200" y="224">SHATTERED COAST</text>
      </g>
    </g>
  );
});

export { Realm };
