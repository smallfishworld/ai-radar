export function RadarLogo({ size = 26, animated = true }: { size?: number; animated?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="radar-sweep" x1="16" y1="16" x2="16" y2="2" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="13.25" stroke="var(--line-strong)" strokeWidth="1.4" />
      <circle cx="16" cy="16" r="8.6" stroke="var(--line)" strokeWidth="1" />
      <circle cx="16" cy="16" r="4.1" stroke="var(--line)" strokeWidth="1" />
      <g
        className={animated ? 'animate-sweep' : undefined}
        style={{ transformOrigin: '16px 16px' }}
      >
        <path d="M16 16 L16 3.2 A12.8 12.8 0 0 1 25.2 6.8 Z" fill="url(#radar-sweep)" />
        <line x1="16" y1="16" x2="16" y2="3.2" stroke="var(--accent)" strokeWidth="1.3" strokeLinecap="round" />
      </g>
      <circle cx="22.6" cy="10.2" r="1.7" fill="var(--accent)" className="animate-pulseDot" />
      <circle cx="10.4" cy="21.2" r="1.2" fill="var(--accent)" opacity="0.55" />
      <circle cx="19" cy="22.4" r="0.9" fill="var(--accent)" opacity="0.32" />
    </svg>
  );
}

export function LogoWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <RadarLogo />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[14.5px] font-semibold tracking-[-0.02em] text-ink">AI Radar</span>
          <span className="mt-[3px] hidden text-[10px] tracking-[0.02em] text-faint sm:block">Less Noise. More Signal.</span>
        </span>
      )}
    </span>
  );
}
