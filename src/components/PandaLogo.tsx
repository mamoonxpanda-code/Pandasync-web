import React from 'react';

interface PandaLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

export function PandaLogo({ size = 'md', showWordmark = true }: PandaLogoProps) {
  const iconDim = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 select-none shrink-0">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0 drop-shadow-[0_4px_14px_rgba(59,130,246,0.35)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="panda-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0E172E" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient id="panda-border" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="100%" stopColor="#818CF8" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#panda-bg)" />
        <rect x="1.5" y="1.5" width="61" height="61" rx="14.5" stroke="url(#panda-border)" strokeWidth="2" strokeOpacity="0.7" />
        <circle cx="19" cy="20" r="6.5" fill="#E2E8F0" />
        <circle cx="45" cy="20" r="6.5" fill="#E2E8F0" />
        <circle cx="19" cy="20" r="3.4" fill="#0B132B" />
        <circle cx="45" cy="20" r="3.4" fill="#0B132B" />
        <ellipse cx="32" cy="35" rx="16.5" ry="14.5" fill="#F8FAFC" />
        <ellipse cx="25" cy="34" rx="4.4" ry="5.3" transform="rotate(-14 25 34)" fill="#0F172A" />
        <ellipse cx="39" cy="34" rx="4.4" ry="5.3" transform="rotate(14 39 34)" fill="#0F172A" />
        <circle cx="25.5" cy="33.2" r="1.7" fill="#60A5FA" />
        <circle cx="38.5" cy="33.2" r="1.7" fill="#60A5FA" />
        <path d="M29.4 40.1C29.4 39.2 34.6 39.2 34.6 40.1C34.6 41.3 33.1 42.3 32 42.3C30.9 42.3 29.4 41.3 29.4 40.1Z" fill="#0F172A" />
      </svg>
      {showWordmark && (
        <span className={`${textSize} font-bold tracking-tight text-white whitespace-nowrap font-[var(--font-display)]`}>
          Panda<span className="bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">Sync</span>
        </span>
      )}
    </div>
  );
}

export function LoadingScreen() {
  return (
    <div className="fixed inset-0 z-50 bg-[#060A17] flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center gap-5">
        <div className="relative">
          <div className="absolute -inset-4 rounded-3xl bg-blue-500/20 blur-2xl" />
          <PandaLogo size="lg" showWordmark={false} />
        </div>
        <div className="text-center">
          <p className="text-xl font-bold tracking-tight text-white font-[var(--font-display)]">
            Panda<span className="text-blue-400">Sync</span>
          </p>
          <p className="text-xs text-slate-400 mt-1">Your Smart Learning Universe</p>
        </div>
        <div className="w-40 h-1 rounded-full bg-slate-800/90 overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-blue-500 to-indigo-400 animate-[pulse_1.2s_ease-in-out_infinite]" />
        </div>
      </div>
    </div>
  );
}
