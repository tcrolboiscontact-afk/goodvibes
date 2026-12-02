/**
 * Coffre dessiné en SVG (moins de 2 Ko, aucune image à télécharger). Le couvercle est un groupe
 * à part : l'ouverture n'anime que sa transformation (chests.css).
 */
export function ChestArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 170" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ch-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9a5a2b" />
          <stop offset="1" stopColor="#5e3216" />
        </linearGradient>
        <linearGradient id="ch-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset=".5" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="162" rx="78" ry="7" fill="#000" opacity=".35" />
      {/* Intérieur, visible couvercle ouvert */}
      <rect x="26" y="74" width="148" height="14" rx="3" fill="#2a1408" />
      <g className="ch-body">
        <rect x="22" y="80" width="156" height="78" rx="8" fill="url(#ch-wood)" />
        <path d="M22 104h156M22 132h156" stroke="#3f200b" strokeWidth="2" opacity=".5" />
        <rect x="22" y="80" width="14" height="78" rx="4" fill="url(#ch-gold)" />
        <rect x="164" y="80" width="14" height="78" rx="4" fill="url(#ch-gold)" />
        <rect x="88" y="80" width="24" height="78" fill="url(#ch-gold)" opacity=".9" />
        <rect x="86" y="92" width="28" height="30" rx="5" fill="#fef3c7" stroke="#b45309" strokeWidth="3" />
        <circle cx="100" cy="103" r="4" fill="#78350f" />
        <path d="M100 106v8" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g className="ch-lid">
        <path d="M22 82V60c0-22 35-36 78-36s78 14 78 36v22z" fill="url(#ch-wood)" />
        <path d="M30 56c10-16 40-24 70-24s60 8 70 24" stroke="#f8c37b" strokeWidth="3" fill="none" opacity=".45" />
        <path d="M22 82V60c0-6 3-11 8-16h6c-5 5-8 10-8 16v22z" fill="url(#ch-gold)" />
        <path d="M178 82V60c0-6-3-11-8-16h-6c5 5 8 10 8 16v22z" fill="url(#ch-gold)" />
        <path d="M88 82V26.5c4-.3 8-.5 12-.5s8 .2 12 .5V82z" fill="url(#ch-gold)" />
        <rect x="20" y="76" width="160" height="9" rx="4" fill="url(#ch-gold)" />
      </g>
    </svg>
  );
}
