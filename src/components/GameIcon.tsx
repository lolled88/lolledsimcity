'use client';

// ---------------------------------------------------------------------------
// Icone pittografiche in stile SimCity 3000 per la barra degli strumenti e le
// sottopalette annidate: SVG nitidi, colorati, leggibili a colpo d'occhio.
// ---------------------------------------------------------------------------

export default function GameIcon({ name, className = '' }: { name: string; className?: string }) {
  const c = `shrink-0 ${className}`;
  switch (name) {
    case 'view':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <path d="M8 12V6.2a1.3 1.3 0 0 1 2.6 0V10h.6V4.8a1.3 1.3 0 0 1 2.6 0V10h.6V5.8a1.3 1.3 0 0 1 2.6 0V11h.6V7.8a1.3 1.3 0 0 1 2.6 0v7.4c0 3.4-2.4 5.6-5.8 5.6h-1.2c-2.4 0-4.2-1.2-5.4-3.4L4.8 13a1.4 1.4 0 0 1 2.4-1.4l.8.4Z" fill="#eaf3ff" stroke="#23406b" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 'land':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect width="24" height="24" rx="4" fill="#3f7fb0" />
          <circle cx="18" cy="6.5" r="2.4" fill="#ffe37a" />
          <path d="M1 20 9 8l4.5 6.5L16.5 11 23 20Z" fill="#6f9a62" />
          <path d="M9 8 12.5 13.2 10.6 16 7.4 19.5 3.5 19.5Z" fill="#8ab576" />
          <path d="M16.5 11 20 15.6 18 20 14.2 20 12.6 16.6Z" fill="#4e7b52" />
          <path d="M9 8 6.6 11.4 9.6 13.2 11.2 10.8Z" fill="#e9eef2" />
        </svg>
      );
    case 'zones':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect width="24" height="24" rx="4" fill="#2f5f86" />
          <path d="M2 18 12 22l10-4v2l-10 4L2 20Z" fill="#4d7d54" />
          <path d="M4 15.5 8.5 13v6L4 17Z" fill="#dfe9a2" />
          <path d="M8.5 13 13 15.5 8.5 18Z" fill="#9dbb6a" />
          <path d="M9.8 8.6 14.6 6v5.6L9.8 14Z" fill="#a6dcf2" />
          <path d="M14.6 6 19.4 8.6 14.6 11.2Z" fill="#63a8cc" />
          <path d="M15.4 12.8 19 10.8v5.4L15.4 18.4Z" fill="#f3cf7e" />
          <path d="M19 10.8 22 12.4 19 14Z" fill="#c49a4a" />
          <rect x="11.6" y="10.6" width="1.2" height="1.4" fill="#2a4c66" />
          <rect x="17" y="14" width="1.2" height="1.4" fill="#6a4f22" />
        </svg>
      );
    case 'transport':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect width="24" height="24" rx="4" fill="#326a86" />
          <path d="M3 20 10 6h11L14 20Z" fill="#4a4f58" />
          <path d="M6.6 20 12.4 8.6h4.2L11 20Z" fill="#e9dfae" opacity="0.9" />
          <path d="M12.8 6.5 21 6.5 20 9.5 12 9.5Z" fill="#d94f43" />
          <circle cx="7.2" cy="17.6" r="1.3" fill="#1b2632" />
          <circle cx="10.6" cy="11.2" r="1.2" fill="#1b2632" />
        </svg>
      );
    case 'utilities':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect width="24" height="24" rx="4" fill="#2f5f86" />
          <path d="M13.6 2.4 6.4 12.6h4l-1 9 8.2-11.2h-4.4Z" fill="#ffd84a" stroke="#8a6410" strokeWidth="1" strokeLinejoin="round" />
          <path d="M7 13.2c0 2.1-1.6 3.4-1.6 5.2a1.9 1.9 0 0 0 3.8 0c0-1.8-1.6-3.1-1.6-5.2Z" fill="#7fd8ff" />
          <circle cx="4.2" cy="13.6" r="1.2" fill="#d6eefc" />
        </svg>
      );
    case 'civic':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect width="24" height="24" rx="4" fill="#2f5f86" />
          <path d="M12 2.6 20.4 7.4H3.6Z" fill="#e8e2d2" />
          <path d="M3.6 7.4h16.8v2H3.6Z" fill="#c9c1ae" />
          <rect x="5" y="9.4" width="2.2" height="8" fill="#f1ecdf" />
          <rect x="8.8" y="9.4" width="2.2" height="8" fill="#f1ecdf" />
          <rect x="12.8" y="9.4" width="2.2" height="8" fill="#f1ecdf" />
          <rect x="16.6" y="9.4" width="2.2" height="8" fill="#f1ecdf" />
          <path d="M3.6 17.4h16.8v3H3.6Z" fill="#a8a08e" />
          <path d="M12 4.6 15 6.4h-6Z" fill="#d94f43" />
        </svg>
      );
    case 'specials':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect width="24" height="24" rx="4" fill="#3f5f86" />
          <path d="M7 4h10v4.4a5 5 0 0 1-10 0Z" fill="#ffd84a" />
          <path d="M7 5.6H4.6c0 2.6 1 4 2.6 4.4M17 5.6h2.4c0 2.6-1 4-2.6 4.4" fill="none" stroke="#ffd84a" strokeWidth="1.5" />
          <rect x="10.8" y="13" width="2.4" height="4" fill="#e8b63a" />
          <path d="M7.6 17h8.8l1 3H6.6Z" fill="#c99a2e" />
          <circle cx="12" cy="8.4" r="1.7" fill="#fff3b8" />
        </svg>
      );
    case 'dispatch':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect width="24" height="24" rx="4" fill="#7a2a2a" />
          <path d="M5 14.5a7 7 0 0 1 14 0Z" fill="#e0503f" />
          <path d="M12 4.5v2.6" stroke="#ffd8d0" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="4" y="15" width="16" height="3" rx="1" fill="#f0e6d6" />
          <circle cx="12" cy="12.2" r="1.6" fill="#ffe27a" />
        </svg>
      );
    case 'demolish':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect width="24" height="24" rx="4" fill="#5a5a3a" />
          <path d="M3 15h13l2.4-4.4h2.6v4.4H21v3H3Z" fill="#f1c64a" stroke="#6b4e14" strokeWidth="1" strokeLinejoin="round" />
          <path d="M5 11h7l-1.4-3H6.4Z" fill="#e9b83a" />
          <rect x="6.6" y="8" width="3.4" height="3" fill="#bcd8e6" opacity="0.85" />
          <circle cx="6.4" cy="19" r="2.1" fill="#3a3a32" />
          <circle cx="17.6" cy="19" r="2.1" fill="#3a3a32" />
          <path d="M18.6 12.6h4l-2 2.6h-2Z" fill="#c9c2b0" />
        </svg>
      );
    case 'water':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <path d="M12 2.6c4.2 5.2 7 8.6 7 12.4a7 7 0 0 1-14 0c0-3.8 2.8-7.2 7-12.4Z" fill="#55b9ef" stroke="#1c5f8f" strokeWidth="1.2" />
          <path d="M8.6 14.6c.3 1.9 1.7 3.2 3.6 3.4" fill="none" stroke="#d6f2ff" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'power':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <path d="M13.6 2.2 6 13h4.4l-1.2 8.8L17.8 9.8h-4.6Z" fill="#ffd84a" stroke="#8a6410" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'waste':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <path d="M7.4 9.2A5.4 5.4 0 0 1 16 6.4l1.8 1.8h-3.2l-1-1A3.8 3.8 0 0 0 8.6 10Z" fill="#5fc28a" stroke="#1f6a44" strokeWidth="1" />
          <path d="M17 14.6A5.4 5.4 0 0 1 8.4 17.6L6.6 15.8h3.2l1 1a3.8 3.8 0 0 0 4.8-3.2Z" fill="#7fd6a2" stroke="#1f6a44" strokeWidth="1" />
          <path d="M13.8 4.2v3.4l-2.6-1.7Z" fill="#e9c25a" />
          <path d="M10.2 19.8v-3.4l2.6 1.7Z" fill="#e9c25a" />
        </svg>
      );
    case 'rail':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect x="5" y="4" width="14" height="14" rx="2.4" fill="#d9dfe6" stroke="#324a66" strokeWidth="1.2" />
          <rect x="7.4" y="6.6" width="9.2" height="5" rx="1" fill="#4d7fb0" />
          <rect x="7.4" y="13.4" width="3.6" height="2.4" rx="0.6" fill="#ffe27a" />
          <circle cx="8.2" cy="19.2" r="1.6" fill="#2c323a" />
          <circle cx="15.8" cy="19.2" r="1.6" fill="#2c323a" />
          <path d="M4 20.6h16" stroke="#6b5a44" strokeWidth="1.6" />
        </svg>
      );
    case 'air':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <path d="M2 13.4 13.6 9l2.6-5.4c.5-.9 1.9-.8 2.2.2l.4 3.6 1.9-.4 1.1 1.6-2.6 1.6-.6 3.2-2.2.6-1.6-2.4L4.6 15.4Z" fill="#e6edf3" stroke="#34506b" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M13.6 9 9 5.6l1.6-1L15 7Z" fill="#b9c8d6" />
        </svg>
      );
    case 'safety':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <path d="M12 2.6 20 5.6v6.2c0 5-3.2 8.2-8 9.6-4.8-1.4-8-4.6-8-9.6V5.6Z" fill="#5b74c8" stroke="#263a7a" strokeWidth="1.2" />
          <path d="M12 7.2 13.2 10l3 .3-2.3 1.9.7 2.9L12 13.4 9.4 15.1l.7-2.9L7.8 10.3l3-.3Z" fill="#ffe27a" />
        </svg>
      );
    case 'health':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3" fill="#f3f6fa" stroke="#5f78a8" strokeWidth="1.2" />
          <path d="M10.4 7h3.2v3.4H17v3.2h-3.4V17h-3.2v-3.4H7v-3.2h3.4Z" fill="#e05050" />
        </svg>
      );
    case 'education':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <path d="M12 4 22 8.6 12 13.2 2 8.6Z" fill="#f3cf7e" stroke="#7a5c22" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M6 11.4v4.2c1.6 1.6 3.8 2.4 6 2.4s4.4-.8 6-2.4v-4.2L12 14.6Z" fill="#d9a94a" />
          <path d="M20.4 9.6v5.6" stroke="#f3cf7e" strokeWidth="1.4" />
          <circle cx="20.4" cy="16" r="1.2" fill="#f3cf7e" />
        </svg>
      );
    case 'parks':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect x="11" y="14" width="2" height="6" fill="#7a5a36" />
          <circle cx="12" cy="9.4" r="5.6" fill="#4d9a5c" />
          <circle cx="8.4" cy="11" r="3.6" fill="#63b274" />
          <circle cx="15.6" cy="11" r="3.6" fill="#3f8650" />
          <circle cx="10.4" cy="6.8" r="2" fill="#8fd096" opacity="0.8" />
        </svg>
      );
    case 'terrain':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <path d="M2 20 8.6 7.4l4 6.4 2.4-3 5 9.2Z" fill="#8a7a62" />
          <path d="M8.6 7.4 10.8 11.4 8.8 13.4 6.4 17.4 4 20 2 20Z" fill="#a8987c" />
          <path d="M8.6 7.4 7 10.2l2 1.4 1.4-2Z" fill="#f0f4f8" />
          <path d="M2 20h20v1.6H2Z" fill="#4d8a56" />
        </svg>
      );
    case 'greenery':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <path d="M12 21v-8" stroke="#7a5a36" strokeWidth="2" strokeLinecap="round" />
          <path d="M12 13c-4 0-6-2.4-6-5 2.8 0 4.8 1 6 3 1.2-2 3.2-3 6-3 0 2.6-2 5-6 5Z" fill="#5cb06c" />
          <path d="M12 10c-1.6-2.6-1.2-5.2 0-7 1.2 1.8 1.6 4.4 0 7Z" fill="#7fd08e" />
          <path d="M7 21h10" stroke="#4d8a56" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'landmarks':
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <path d="M4 20 12 3l8 17Z" fill="#bfe0e8" stroke="#3f6f86" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M12 3v17" stroke="#7fb6c8" strokeWidth="1" />
          <path d="M7.6 13h8.8" stroke="#7fb6c8" strokeWidth="1" />
          <path d="M6 20h12v1.6H6Z" fill="#e9c25a" />
          <circle cx="12" cy="2.4" r="1.2" fill="#ffe27a" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={c} aria-hidden="true">
          <rect width="24" height="24" rx="4" fill="#3f6f98" />
          <circle cx="12" cy="12" r="5" fill="#ffe27a" />
        </svg>
      );
  }
}
