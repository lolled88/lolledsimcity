'use client';

import { useId } from 'react';

// ---------------------------------------------------------------------------
// Logo di Metropolis 3000: skyline isometrico dentro un badge con cielo al
// tramonto, sole, prato e grattacielo con finestre accese. Componente SVG puro.
// ---------------------------------------------------------------------------

export function LogoMark({ size = 40, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const sky = `sky${uid}`;
  const sun = `sun${uid}`;
  const left = `left${uid}`;
  const right = `right${uid}`;
  const wallL = `wallL${uid}`;
  const wallR = `wallR${uid}`;
  const gold = `gold${uid}`;
  const clip = `clip${uid}`;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f2342" />
          <stop offset="55%" stopColor="#1d4c7d" />
          <stop offset="100%" stopColor="#4a92c7" />
        </linearGradient>
        <linearGradient id={sun} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff0b8" />
          <stop offset="100%" stopColor="#f2a53c" />
        </linearGradient>
        <linearGradient id={left} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#eef6fc" />
          <stop offset="100%" stopColor="#b9d5ea" />
        </linearGradient>
        <linearGradient id={right} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7ea6cb" />
          <stop offset="100%" stopColor="#456f99" />
        </linearGradient>
        <linearGradient id={wallL} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f3e6c8" />
          <stop offset="100%" stopColor="#cdb58c" />
        </linearGradient>
        <linearGradient id={wallR} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b09873" />
          <stop offset="100%" stopColor="#7d6a4d" />
        </linearGradient>
        <linearGradient id={gold} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffe58a" />
          <stop offset="100%" stopColor="#e2a326" />
        </linearGradient>
        <clipPath id={clip}>
          <rect width="64" height="64" rx="15" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="64" height="64" fill={`url(#${sky})`} />
        {/* sole e bagliore */}
        <circle cx="48" cy="16" r="13" fill="#f6b64a" opacity="0.22" />
        <circle cx="48" cy="16" r="8" fill={`url(#${sun})`} />
        <circle cx="24" cy="10.5" r="0.9" fill="#e6f2fb" opacity="0.85" />
        <circle cx="32" cy="15" r="0.6" fill="#e6f2fb" opacity="0.55" />
        <circle cx="13" cy="17" r="0.7" fill="#e6f2fb" opacity="0.6" />
        {/* prato isometrico */}
        <polygon points="32,39 68,55 32,71 -4,55" fill="#3c8259" />
        <polygon points="32,39 -4,55 32,64 32,39" fill="#48966a" />
        {/* strada */}
        <polygon points="9,52 32,41 36,43 16,56" fill="#3a4450" />
        <line x1="13" y1="53.5" x2="32.5" y2="44.5" stroke="#e8d9a8" strokeWidth="1.1" strokeDasharray="2.4 2.2" strokeLinecap="round" />
        {/* edificio a sinistra */}
        <polygon points="11,46 17,43 17,34 11,37" fill={`url(#${wallL})`} />
        <polygon points="17,43 23,46 23,37 17,34" fill={`url(#${wallR})`} />
        <polygon points="17,31 23,34 17,37 11,34" fill="#f6f1e2" />
        <path d="M12.6 40.4l3.6-1.8M12.6 43.2l3.6-1.8" stroke="#f3c56a" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M18.4 38.6l3.2 1.6M18.4 41.4l3.2 1.6" stroke="#8a7350" strokeWidth="1.2" strokeLinecap="round" opacity="0.75" />
        {/* torre centrale */}
        <polygon points="22,49 32,44 32,21 22,26" fill={`url(#${left})`} />
        <polygon points="32,44 42,49 42,26 32,21" fill={`url(#${right})`} />
        <polygon points="32,16 42,21 32,26 22,21" fill="#f7fbff" />
        <path d="M24.2 29.5l5.4-2.6M24.2 33.2l5.4-2.6M24.2 36.9l5.4-2.6M24.2 40.6l5.4-2.6M24.2 44.3l5.4-2.6" stroke="#f6cc76" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M34.4 27.7l5.4 2.6M34.4 31.4l5.4 2.6M34.4 35.1l5.4 2.6M34.4 38.8l5.4 2.6M34.4 42.5l5.4 2.6" stroke="#ffe6a6" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
        <line x1="32" y1="16" x2="32" y2="10.5" stroke="#e8f2fa" strokeWidth="1.1" strokeLinecap="round" />
        <circle cx="32" cy="10.2" r="1.1" fill="#f2554a" />
        {/* edificio a destra */}
        <polygon points="41,49 46,46.5 46,35 41,37.5" fill={`url(#${wallL})`} />
        <polygon points="46,46.5 52,49 52,37.5 46,35" fill={`url(#${wallR})`} />
        <polygon points="46,32.5 52,35 46,37.5 41,35" fill="#f6f1e2" />
        <path d="M42.4 41l2.8-1.4M42.4 43.8l2.8-1.4M42.4 46.6l2.8-1.4" stroke="#f3c56a" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M47.4 40l3 1.5M47.4 42.8l3 1.5" stroke="#8a7350" strokeWidth="1.2" strokeLinecap="round" opacity="0.75" />
        {/* alberi */}
        <circle cx="8.5" cy="47.5" r="2" fill="#2c6b48" />
        <circle cx="8.5" cy="47.5" r="1.1" fill="#4b9a68" />
        <circle cx="55.5" cy="44" r="2.2" fill="#2c6b48" />
        <circle cx="55.5" cy="44" r="1.2" fill="#4b9a68" />
        {/* luce alta */}
        <rect x="0" y="0" width="64" height="64" fill={`url(#${gold})`} opacity="0.05" />
      </g>
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="14.25" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
    </svg>
  );
}

export default function Logo({ size = 40, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      <span className="flex flex-col leading-none">
        <span
          className="font-semibold uppercase tracking-[0.3em] text-sky-200/80"
          style={{ fontSize: `${Math.max(8, Math.round(size * 0.22))}px` }}
        >
          Metropolis
        </span>
        <span
          className="font-black tracking-tight text-white"
          style={{ fontSize: `${Math.max(15, Math.round(size * 0.56))}px`, lineHeight: 1.05 }}
        >
          3000
        </span>
      </span>
      <span className="sr-only">Metropolis 3000</span>
    </span>
  );
}
