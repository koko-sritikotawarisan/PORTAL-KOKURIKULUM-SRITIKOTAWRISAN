import { Bike, Dumbbell, Footprints, Goal, Medal, Timer, Trophy, Volleyball } from 'lucide-react';

/**
 * Latar belakang tema sukan: stadium waktu malam, trek larian, garisan padang,
 * lampu limpah dan jalur kelajuan. Dilukis dengan SVG/CSS (tiada imej luar).
 */
export default function SportsBackdrop() {
  const icons = [
    { I: Trophy, cls: 'left-[6%] top-[18%] h-28 w-28', r: '-12deg', d: '0s' },
    { I: Volleyball, cls: 'right-[8%] top-[12%] h-24 w-24', r: '10deg', d: '1.5s' },
    { I: Medal, cls: 'left-[42%] top-[6%] h-16 w-16', r: '6deg', d: '3s' },
    { I: Timer, cls: 'right-[22%] top-[44%] h-20 w-20', r: '-8deg', d: '2s' },
    { I: Dumbbell, cls: 'left-[18%] top-[56%] h-24 w-24', r: '24deg', d: '4s' },
    { I: Goal, cls: 'right-[4%] top-[70%] h-28 w-28', r: '-4deg', d: '2.5s' },
    { I: Bike, cls: 'left-[58%] top-[30%] h-20 w-20', r: '0deg', d: '5s' },
    { I: Footprints, cls: 'left-[3%] top-[82%] h-20 w-20', r: '-20deg', d: '1s' },
  ];
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#020805]">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="sb-base" cx="50%" cy="105%" r="85%">
            <stop offset="0%" stopColor="#11492f" />
            <stop offset="45%" stopColor="#072519" />
            <stop offset="100%" stopColor="#020805" />
          </radialGradient>
          <linearGradient id="sb-track" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff6a2b" stopOpacity="0.15" />
            <stop offset="60%" stopColor="#e8430b" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#c0330c" stopOpacity="0.8" />
          </linearGradient>
          <radialGradient id="sb-field" cx="50%" cy="100%" r="70%">
            <stop offset="0%" stopColor="#1f9a5e" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#0a3323" stopOpacity="0.2" />
          </radialGradient>
          <radialGradient id="sb-flood" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
            <stop offset="18%" stopColor="#efffc4" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#c3ea2f" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sb-beam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f4ffd6" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#f4ffd6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="sb-streak-volt" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#c3ea2f" stopOpacity="0" />
            <stop offset="70%" stopColor="#c3ea2f" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#efffc4" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="sb-streak-flame" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ff5a1f" stopOpacity="0" />
            <stop offset="100%" stopColor="#ff9a70" stopOpacity="0.75" />
          </linearGradient>
          <filter id="sb-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6" /></filter>
          <filter id="sb-grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
            <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0" />
          </filter>
        </defs>

        <rect width="1600" height="1000" fill="url(#sb-base)" />

        {/* Pancaran lampu limpah */}
        <polygon points="160,40 230,40 760,1000 -200,1000" fill="url(#sb-beam)" />
        <polygon points="1370,40 1440,40 1800,1000 840,1000" fill="url(#sb-beam)" />
        <polygon points="780,0 820,0 1000,1000 600,1000" fill="url(#sb-beam)" opacity="0.6" />

        {/* Padang & garisan */}
        <ellipse cx="800" cy="1180" rx="780" ry="430" fill="url(#sb-field)" />
        <g fill="none" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="2">
          <ellipse cx="800" cy="1040" rx="170" ry="70" />
          <line x1="800" y1="830" x2="800" y2="1000" />
          <rect x="560" y="860" width="480" height="200" rx="2" />
        </g>

        {/* Trek larian (lorong) */}
        <ellipse cx="800" cy="1180" rx="1000" ry="560" fill="none" stroke="url(#sb-track)" strokeWidth="210" />
        <g fill="none" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="2">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <ellipse key={i} cx="800" cy="1180" rx={895 + i * 30} ry={455 + i * 30} />
          ))}
        </g>
        {/* Garisan mula */}
        <g stroke="#ffffff" strokeOpacity="0.5" strokeWidth="3">
          <line x1="1300" y1="760" x2="1345" y2="640" />
          <line x1="300" y1="760" x2="255" y2="640" />
        </g>

        {/* Jalur kelajuan */}
        <g filter="url(#sb-blur)" transform="rotate(-16 800 500)">
          <rect x="-200" y="250" width="1100" height="6" rx="3" fill="url(#sb-streak-volt)" />
          <rect x="300" y="330" width="900" height="3" rx="2" fill="url(#sb-streak-flame)" />
          <rect x="700" y="610" width="1100" height="5" rx="3" fill="url(#sb-streak-volt)" opacity="0.7" />
          <rect x="-100" y="700" width="700" height="3" rx="2" fill="url(#sb-streak-flame)" opacity="0.8" />
        </g>

        {/* Lampu limpah */}
        <circle cx="195" cy="40" r="210" fill="url(#sb-flood)" />
        <circle cx="1405" cy="40" r="210" fill="url(#sb-flood)" />
        <circle cx="800" cy="-20" r="160" fill="url(#sb-flood)" opacity="0.55" />
        <g fill="#ffffff">
          {[0, 1, 2, 3].map((i) => <rect key={`l${i}`} x={160 + i * 18} y="32" width="12" height="10" rx="2" opacity="0.9" />)}
          {[0, 1, 2, 3].map((i) => <rect key={`r${i}`} x={1370 + i * 18} y="32" width="12" height="10" rx="2" opacity="0.9" />)}
        </g>

        <rect width="1600" height="1000" filter="url(#sb-grain)" opacity="0.05" />
      </svg>

      {/* Cahaya bergerak */}
      <div className="absolute -left-40 top-1/3 h-[28rem] w-[28rem] rounded-full bg-volt-400/20 blur-3xl motion-safe:animate-drift" />
      <div className="absolute -right-32 bottom-0 h-[32rem] w-[32rem] rounded-full bg-flame-500/20 blur-3xl motion-safe:animate-drift [animation-delay:-11s]" />
      <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent motion-safe:animate-sweep" />

      {/* Ikon sukan terapung */}
      {icons.map(({ I, cls, r, d }, i) => (
        <I key={i} strokeWidth={1.2} className={`absolute text-white/[0.07] motion-safe:animate-float ${cls}`}
          style={{ ['--r' as string]: r, animationDelay: d }} />
      ))}

      {/* Vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.55)_100%)]" />
    </div>
  );
}
