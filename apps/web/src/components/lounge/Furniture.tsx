import { findFurniture, type FurnitureCosmetic } from '@musicover/shared';
import type { CSSProperties, ReactNode } from 'react';

/**
 * Meubles et enseignes de « Ma salle » (étape 4, 02/12/2026). Petits dessins SVG (moins de 1 Ko
 * chacun), colorés par les deux couleurs du catalogue (--f0, --f1). Seuls le jukebox et les
 * néons ont une animation (opacité), mise en pause avec le reste de la scène.
 */

/** Largeur de chaque dessin au sol, pour une hauteur de 160. */
const FLOOR_WIDTH: Record<string, number> = { plant: 80, turntables: 140, guitar: 70, synth: 150, jukebox: 100, amp: 100, piano: 190 };

function FloorArt({ preset }: { preset: string }): ReactNode {
  switch (preset) {
    case 'plant':
      return (
        <>
          <path d="M40 112C20 90 6 70 12 46c14 12 22 34 26 60M40 112c-2-30 0-62 14-86 8 26 2 58-10 86M40 112c10-24 26-40 36-44-2 20-16 36-32 46" fill="var(--f0)" />
          <path d="M40 112C24 96 18 80 20 64M40 112c4-24 8-46 12-70" stroke="#14532d" strokeWidth="2" fill="none" opacity=".5" />
          <path d="M18 112h44l-6 46H24z" fill="var(--f1)" />
          <rect x="15" y="108" width="50" height="9" rx="3" fill="var(--f1)" stroke="#000" strokeOpacity=".25" />
        </>
      );
    case 'turntables':
      return (
        <>
          <rect x="8" y="96" width="124" height="62" rx="4" fill="var(--f0)" />
          <rect x="8" y="96" width="124" height="6" fill="#fff" opacity=".08" />
          <rect x="4" y="80" width="132" height="20" rx="3" fill="#18181b" />
          <ellipse cx="38" cy="86" rx="24" ry="6" fill="#0a0a0a" stroke="var(--f1)" strokeWidth="1.5" />
          <ellipse cx="102" cy="86" rx="24" ry="6" fill="#0a0a0a" stroke="var(--f1)" strokeWidth="1.5" />
          <ellipse cx="38" cy="86" rx="5" ry="1.6" fill="var(--f1)" />
          <ellipse cx="102" cy="86" rx="5" ry="1.6" fill="var(--f1)" />
          <rect x="62" y="83" width="16" height="10" rx="2" fill="#3f3f46" />
          <path d="M20 118h100M20 138h100" stroke="#000" strokeOpacity=".35" strokeWidth="2" />
        </>
      );
    case 'guitar':
      return (
        <>
          <path d="M18 158l14-30M52 158l-14-30M35 130v28" stroke="#3f3f46" strokeWidth="4" strokeLinecap="round" />
          <path d="M31 4h9l2 14h-13z" fill="#27272a" />
          <rect x="32" y="16" width="6" height="74" fill="#a16207" />
          <path d="M22 94c-5-7-3-15 4-15 5 0 6 5 8 9 2-5 5-12 12-12 7 0 8 9 3 16 9 7 11 18 9 29-3 15-13 25-23 25s-21-8-23-23c-2-13 3-23 10-29z" fill="var(--f0)" />
          <path d="M28 98c6-4 14-3 18 2l-4 30c-2 6-10 8-15 4-5-6-6-28 1-36z" fill="var(--f1)" opacity=".9" />
          <rect x="29" y="104" width="12" height="3" rx="1" fill="#27272a" />
          <rect x="29" y="114" width="12" height="3" rx="1" fill="#27272a" />
          <rect x="28" y="128" width="14" height="4" rx="1" fill="#52525b" />
          <path d="M35 18v112" stroke="#e5e7eb" strokeWidth=".8" opacity=".7" />
        </>
      );
    case 'synth':
      return (
        <>
          <path d="M30 158l45-62M120 158L75 96" stroke="#3f3f46" strokeWidth="5" strokeLinecap="round" />
          <rect x="6" y="70" width="138" height="34" rx="4" fill="var(--f0)" />
          <rect x="12" y="88" width="126" height="13" fill="#f8fafc" />
          {Array.from({ length: 17 }, (_, i) => (
            <rect key={i} x={14 + i * 7.3} y="88" width="1" height="13" fill="#94a3b8" />
          ))}
          {[0, 1, 2, 4, 5, 7, 8, 9, 11, 12, 14, 15].map((i) => (
            <rect key={`b${i}`} x={18.5 + i * 7.3} y="88" width="4.5" height="8" fill="#111827" />
          ))}
          {[20, 34, 48, 62].map((x) => (
            <circle key={x} cx={x} cy="79" r="3.2" fill="var(--f1)" />
          ))}
          <rect x="80" y="75" width="54" height="8" rx="2" fill="#0f172a" />
          <rect x="82" y="77" width="30" height="4" rx="1" fill="var(--f1)" opacity=".8" />
        </>
      );
    case 'jukebox':
      return (
        <>
          <path d="M8 158V60C8 26 26 6 50 6s42 20 42 54v98z" fill="var(--f0)" />
          <path d="M16 158V62c0-28 15-46 34-46s34 18 34 46v96z" fill="#000" opacity=".25" />
          <path className="lg-juke-glow" d="M14 60c0-28 16-48 36-48s36 20 36 48" fill="none" stroke="var(--f1)" strokeWidth="5" />
          <rect x="22" y="56" width="56" height="34" rx="4" fill="#fef3c7" opacity=".9" />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x="28" y={61 + i * 7} width="44" height="3" rx="1" fill="#92400e" opacity=".6" />
          ))}
          <rect x="22" y="98" width="56" height="30" rx="4" fill="#111" />
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x="26" y={102 + i * 5} width="48" height="2" fill="var(--f1)" opacity=".55" />
          ))}
          <rect className="lg-juke-glow" x="10" y="134" width="80" height="6" rx="3" fill="var(--f1)" />
        </>
      );
    case 'amp':
      return (
        <>
          <rect x="8" y="64" width="84" height="94" rx="6" fill="var(--f0)" />
          <rect x="16" y="84" width="68" height="66" rx="4" fill="var(--f1)" />
          <path d="M16 92h68M16 100h68M16 108h68M16 116h68M16 124h68M16 132h68M16 140h68" stroke="#000" strokeOpacity=".18" />
          <rect x="16" y="70" width="68" height="9" rx="2" fill="#d4af37" />
          {[26, 40, 54, 68].map((x) => (
            <circle key={x} cx={x} cy="74.5" r="2.6" fill="#1c1917" />
          ))}
          <rect x="34" y="56" width="32" height="10" rx="5" fill="none" stroke="#1c1917" strokeWidth="4" />
        </>
      );
    case 'piano':
      return (
        <>
          <path d="M30 120l-4 38M150 120l4 38M96 126v32" stroke="var(--f0)" strokeWidth="6" strokeLinecap="round" />
          <path d="M10 112c0-30 30-40 70-40h40c30 0 60 10 62 36v14H10z" fill="var(--f0)" />
          <path d="M60 74L176 30l4 6-110 42" fill="var(--f0)" />
          <path d="M60 74L176 30" stroke="var(--f1)" strokeWidth="2" />
          <rect x="8" y="112" width="176" height="12" rx="2" fill="var(--f1)" />
          <rect x="14" y="102" width="70" height="10" fill="#fafaf9" />
          {Array.from({ length: 10 }, (_, i) => (
            <rect key={i} x={17 + i * 7} y="102" width="3" height="6" fill="#111" />
          ))}
        </>
      );
    default:
      return null;
  }
}

function SignArt({ item }: { item: FurnitureCosmetic }): ReactNode {
  const stroke = { fill: 'none', stroke: 'var(--f0)', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  const core = { fill: 'none', stroke: 'var(--f1)', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.85 } as const;
  const path = (d: string) => (
    <>
      <path d={d} {...stroke} />
      <path d={d} {...core} />
    </>
  );
  switch (item.preset) {
    case 'heart':
      return path('M60 52S30 36 30 20c0-8 6-14 14-14 7 0 12 4 16 10 4-6 9-10 16-10 8 0 14 6 14 14 0 16-30 32-30 32z');
    case 'note':
      return path('M48 46V12l34-6v34M48 46a7 6 0 1 1-1-1M82 40a7 6 0 1 1-1-1M48 20l34-6');
    case 'bolt':
      return path('M66 4L40 34h18l-6 22 28-32H62z');
    case 'diamond':
      return path('M38 20l10-12h24l10 12-22 32zM38 20h44M52 8l8 12 8-12M60 20v32');
    case 'text':
      return (
        <>
          <rect x="6" y="10" width="108" height="40" rx="8" {...stroke} />
          <text x="60" y="38" textAnchor="middle" fontSize="20" fontWeight="800" fontFamily="system-ui, sans-serif" fill="var(--f1)" stroke="var(--f0)" strokeWidth="1.2">
            {(item.text ?? '').slice(0, 12)}
          </text>
        </>
      );
    default:
      return null;
  }
}

const vars = (item: FurnitureCosmetic) => ({ '--f0': item.colors[0], '--f1': item.colors[1] }) as CSSProperties;

/** Meuble posé au sol, à gauche ou à droite de l'avatar. */
export function FloorFurniture({ itemKey, side }: { itemKey: string; side: 'left' | 'right' }) {
  const item = findFurniture(itemKey);
  if (!item || item.place !== 'floor') return null;
  const w = FLOOR_WIDTH[item.preset] ?? 100;
  return (
    <svg className={`lg-furn lg-furn-${side}`} viewBox={`0 0 ${w} 160`} style={{ ...vars(item), aspectRatio: `${w} / 160` }} aria-hidden>
      <FloorArt preset={item.preset} />
    </svg>
  );
}

/** Enseigne néon : remplace celle du décor. */
export function NeonSign({ itemKey }: { itemKey: string }) {
  const item = findFurniture(itemKey);
  if (!item || item.place !== 'sign') return null;
  return (
    <svg className="lg-sign lg-neon" viewBox="0 0 120 60" style={vars(item)} aria-hidden>
      <SignArt item={item} />
    </svg>
  );
}

/** Vignette (boutique, coffres, choix des meubles) : figée. */
export function FurnitureThumb({ item, className = '' }: { item: FurnitureCosmetic; className?: string }) {
  if (item.place === 'sign') {
    return (
      <svg viewBox="0 0 120 60" className={`lg-neon-thumb ${className}`} style={vars(item)} aria-hidden>
        <SignArt item={item} />
      </svg>
    );
  }
  const w = FLOOR_WIDTH[item.preset] ?? 100;
  return (
    <svg viewBox={`0 0 ${w} 160`} className={className} style={vars(item)} aria-hidden>
      <FloorArt preset={item.preset} />
    </svg>
  );
}
