import { memo } from 'react';

// Geography in the same units as world-genesis. The camera moves roads, walls and terrain together.
// Uses semantic CSS variables (--map-*) so Dark Obsidian and Light Parchment themes stay crisp.
const Realm = memo(function Realm({ nodes, scale, height }) {
  const towns = nodes.filter(n => n.environment === 'town' || n.environment === 'scifi');
  return (
    <g transform={`translate(210 ${height / 2}) scale(${scale})`} pointerEvents="none">
      <rect x="-1400" y="-1400" width="2800" height="2800" fill="var(--map-land, #24362e)" />
      <path d="M-440 -380L-120 -330 Q-85 -180 80 -151T440 -90V-510H-440Z" fill="var(--map-highland, #364245)" />
      <path d="M-440 -190 Q-80 -226 -43 -93 T-290 53L-440 43Z" fill="var(--map-forest, #18352d)" />
      <path d="M-450 96 Q-275 68 -165 138 T-76 310L-115 700H-450Z" fill="var(--map-sea, #123142)" stroke="var(--map-coast, #5c8a91)" strokeWidth="3" />
      <path d="M-88 320 Q20 91 89 73T371 105L450 700Z" fill="var(--map-marsh, #223f3c)" />
      <path d="M16 -360 Q-67 -195 3 -90T18 16 Q-15 90 -140 115" fill="none" stroke="var(--map-river, #54838d)" strokeWidth="9" />
      <path
        d="M-200 -400L-95 -230 -49 -128 -73 -63 -52 1 -118 72 -126 108 M-49 -128L38 -117 89 -68 82 22 159 84 235 262 M82 22L327 -98"
        fill="none"
        stroke="var(--map-road, #d8c99a)"
        strokeOpacity=".7"
        strokeWidth="2"
        strokeDasharray="9 5"
      />
      {Array.from({ length: 19 }, (_, i) => (
        <g key={i} transform={`translate(${i * 30 - 278} ${-195 + Math.sin(i * 3) * 25})`}>
          <path d="M-30 20L0 -27 30 20Z" fill="var(--map-peak, #67736e)" stroke="var(--map-peak-stroke, #283838)" strokeWidth="2" />
          <path d="M0 -27L30 20 7 11Z" fill="var(--map-peak-shade, #3c4b47)" />
          <path d="M-12 -8L0 -27 12 -8 3 -13 -3 -7Z" fill="var(--map-snow, #c6d2c9)" />
        </g>
      ))}
      {Array.from({ length: 65 }, (_, i) => (
        <path
          key={i}
          transform={`translate(${-164 + Math.cos(i * 2.4) * Math.sqrt(i) * 14} ${-74 + Math.sin(i * 2.4) * Math.sqrt(i) * 11})`}
          d="M0 -12L-9 5H-2V10H2V5H9Z"
          fill="var(--map-tree, #3f6a52)"
          stroke="var(--map-tree-stroke, #14322b)"
          strokeWidth="2"
        />
      ))}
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
      {towns.map(n => (
        n.environment === 'scifi' ? (
          <g key={n.name} transform={`translate(${n.x} ${n.y}) scale(0.82)`}>
            <polygon points="0,-42 36,-21 36,21 0,42 -36,21 -36,-21" fill="var(--map-scifi-fill, #102736)" stroke="#5cd6ff" strokeWidth="3.5" />
            <polygon points="0,-24 21,-12 21,12 0,24 -21,12 -21,-12" fill="none" stroke="#8de4ff" strokeWidth="1.8" opacity="0.85" />
            <circle cx="0" cy="0" r="7" fill="#5cd6ff" opacity="0.9" />
          </g>
        ) : (
          <g key={n.name} transform={`translate(${n.x} ${n.y}) scale(${n.name === 'Aurelia Crossing' ? 1 : 0.65})`}>
            <path d="M-43 -16L-15 -39 31 -32 45 4 22 35 -23 40 -44 18Z" fill="var(--map-town-fill, #5c4e3b)" stroke="var(--map-town-wall, #e2c28e)" strokeWidth="4" />
            <path d="M-43 5H45 M0 -36V38 M-33 -23L25 29" fill="none" stroke="var(--map-town-road, #b9996b)" strokeWidth="3" />
            {[-1, 1].flatMap(x => [-1, 1].map(y => (
              <rect key={`${x},${y}`} x={x * 21 - 7} y={y * 16 - 7} width="14" height="14" fill="var(--map-roof, #9a704e)" stroke="var(--map-town-wall, #d5ba89)" />
            )))}
          </g>
        )
      ))}
      <g fontSize="15" fontWeight="bold" letterSpacing="3" fill="var(--map-label, #dbe0c6)" opacity=".82" textAnchor="middle">
        <text y="-248">HIGHLANDS</text>
        <text x="-170" y="-132">WOODS</text>
        <text x="146" y="146">MARSH</text>
        <text x="-199" y="221">COAST</text>
      </g>
    </g>
  );
});

export { Realm };
