import React from 'react';

interface NationBadgeProps {
  code: string;
  compact?: boolean;
  variant?: 'dark' | 'light' | 'plain';
  codeFirst?: boolean;
  className?: string;
}

function renderFlagArt(code: string) {
  switch (code) {
    case 'CAN':
      return (
        <>
          <rect width="6" height="16" fill="#D52B1E" />
          <rect x="6" width="12" height="16" fill="#FFFFFF" />
          <rect x="18" width="6" height="16" fill="#D52B1E" />
          <path d="M12 4l1 2.8 2.4-.5-.9 2.2 1.5 1.3-2.5.4.1 1.5h-1.1l.2 2h-.9l.2-2H10.9l.1-1.5-2.5-.4 1.5-1.3-.9-2.2 2.4.5z" fill="#D52B1E" />
        </>
      );
    case 'USA':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect y="0" width="24" height="2.3" fill="#B22234" />
          <rect y="4.6" width="24" height="2.3" fill="#B22234" />
          <rect y="9.2" width="24" height="2.3" fill="#B22234" />
          <rect y="13.7" width="24" height="2.3" fill="#B22234" />
          <rect width="10" height="8.5" fill="#3C3B6E" />
        </>
      );
    case 'CZE':
      return (
        <>
          <rect width="24" height="8" fill="#FFFFFF" />
          <rect y="8" width="24" height="8" fill="#D7141A" />
          <path d="M0 0l11.5 8L0 16z" fill="#11457E" />
        </>
      );
    case 'SVK':
      return (
        <>
          <rect width="24" height="5.4" fill="#FFFFFF" />
          <rect y="5.3" width="24" height="5.4" fill="#0B4EA2" />
          <rect y="10.6" width="24" height="5.4" fill="#EE1C25" />
          <path d="M5 4h5v4.5c0 2-1.6 3.2-2.5 3.6C6.6 11.7 5 10.5 5 8.5z" fill="#EE1C25" stroke="#FFFFFF" strokeWidth="0.7" />
        </>
      );
    case 'SWE':
      return (
        <>
          <rect width="24" height="16" fill="#006AA7" />
          <rect x="7" width="3" height="16" fill="#FECC00" />
          <rect y="6.5" width="24" height="3" fill="#FECC00" />
        </>
      );
    case 'FIN':
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect x="6.5" width="3.5" height="16" fill="#003580" />
          <rect y="6.2" width="24" height="3.6" fill="#003580" />
        </>
      );
    case 'RUS':
      return (
        <>
          <rect width="24" height="5.4" fill="#FFFFFF" />
          <rect y="5.3" width="24" height="5.4" fill="#0039A6" />
          <rect y="10.6" width="24" height="5.4" fill="#D52B1E" />
        </>
      );
    case 'BLR':
      return (
        <>
          <rect width="24" height="10.5" fill="#C8313E" />
          <rect y="10.5" width="24" height="5.5" fill="#4AA657" />
          <rect width="3.2" height="16" fill="#FFFFFF" />
        </>
      );
    case 'SUI':
      return (
        <>
          <rect width="24" height="16" fill="#D52B1E" />
          <rect x="10.3" y="3.2" width="3.4" height="9.6" fill="#FFFFFF" />
          <rect x="7.2" y="6.3" width="9.6" height="3.4" fill="#FFFFFF" />
        </>
      );
    case 'GER':
      return (
        <>
          <rect width="24" height="5.4" fill="#111111" />
          <rect y="5.3" width="24" height="5.4" fill="#DD0000" />
          <rect y="10.6" width="24" height="5.4" fill="#FFCE00" />
        </>
      );
    case 'LAT':
      return (
        <>
          <rect width="24" height="16" fill="#9E3039" />
          <rect y="6.4" width="24" height="3.2" fill="#FFFFFF" />
        </>
      );
    case 'NOR':
      return (
        <>
          <rect width="24" height="16" fill="#BA0C2F" />
          <rect x="6.2" width="4.4" height="16" fill="#FFFFFF" />
          <rect y="5.8" width="24" height="4.4" fill="#FFFFFF" />
          <rect x="7.3" width="2.2" height="16" fill="#00205B" />
          <rect y="6.9" width="24" height="2.2" fill="#00205B" />
        </>
      );
    case 'DEN':
      return (
        <>
          <rect width="24" height="16" fill="#C60C30" />
          <rect x="7" width="2.8" height="16" fill="#FFFFFF" />
          <rect y="6.6" width="24" height="2.8" fill="#FFFFFF" />
        </>
      );
    case 'AUT':
      return (
        <>
          <rect width="24" height="5.4" fill="#ED2939" />
          <rect y="5.3" width="24" height="5.4" fill="#FFFFFF" />
          <rect y="10.6" width="24" height="5.4" fill="#ED2939" />
        </>
      );
    case 'FRA':
      return (
        <>
          <rect width="8" height="16" fill="#0055A4" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#EF4135" />
        </>
      );
    case 'SLO':
      return (
        <>
          <rect width="24" height="5.4" fill="#FFFFFF" />
          <rect y="5.3" width="24" height="5.4" fill="#005DA4" />
          <rect y="10.6" width="24" height="5.4" fill="#ED1C24" />
        </>
      );
    case 'AUS':
      return (
        <>
          <rect width="24" height="16" fill="#00008B" />
          <rect width="10" height="8" fill="#012169" />
          <path d="M0 4h10M5 0v8" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M0 4h10M5 0v8" stroke="#C8102E" strokeWidth="1" />
          <circle cx="17.5" cy="11" r="1.2" fill="#FFFFFF" />
          <circle cx="17" cy="4.5" r="1" fill="#FFFFFF" />
          <circle cx="20.5" cy="7" r="1" fill="#FFFFFF" />
        </>
      );
    default:
      return (
        <>
          <rect width="24" height="16" fill="#334155" />
          <circle cx="12" cy="8" r="3.5" fill="#94A3B8" />
        </>
      );
  }
}

export const NationBadge: React.FC<NationBadgeProps> = ({
  code,
  compact = false,
  variant = 'dark',
  codeFirst = false,
  className = '',
}) => {
  const norm = code.toUpperCase();
  const wrapperClass =
    variant === 'plain'
      ? `inline-flex items-center gap-1 ${className}`
      : variant === 'light'
      ? `inline-flex items-center gap-1 rounded bg-white/80 px-1 py-0.5 ring-1 ring-black/10 ${className}`
      : `inline-flex items-center gap-1 rounded bg-slate-950/70 px-1 py-0.5 ring-1 ring-white/10 ${className}`;
  const textClass =
    variant === 'plain'
      ? 'font-mono-num text-[9px] font-bold tracking-wider leading-none'
      : variant === 'light'
      ? 'font-display text-[10px] font-bold tracking-wider text-slate-800 leading-none'
      : 'font-display text-[10px] font-bold tracking-wider text-slate-200 leading-none';

  const flagEl = (
    <svg
      width={compact ? 12 : 14}
      height={compact ? 8 : 9.5}
      viewBox="0 0 24 16"
      className="rounded-[1.5px] shrink-0 overflow-hidden shadow-[0_0_0_0.5px_rgba(0,0,0,0.25)]"
      aria-hidden="true"
    >
      {renderFlagArt(norm)}
    </svg>
  );

  const labelEl = !compact ? <span className={textClass}>{norm}</span> : null;

  return (
    <span className={wrapperClass} title={norm}>
      {codeFirst ? (
        <>
          {labelEl}
          {flagEl}
        </>
      ) : (
        <>
          {flagEl}
          {labelEl}
        </>
      )}
    </span>
  );
};
