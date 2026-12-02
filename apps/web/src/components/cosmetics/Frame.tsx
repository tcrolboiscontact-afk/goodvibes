import { findFrame, rarityRank, type FrameCosmetic } from '@musicover/shared';
import type { CSSProperties } from 'react';
import { useInView } from '../../lib/inView.js';
import { assetUrl } from '../../lib/shop.js';
import { colorVars } from './Banner.js';

/** Sous cette taille (px), seul l'anneau est dessiné : pas de particules sur les petites photos. */
const LITE_BELOW = 44;

function conic(colors: readonly string[] | undefined): string {
  const c = colors && colors.length >= 2 ? colors : ['#a78bfa', '#38bdf8', '#a78bfa'];
  return `conic-gradient(from 0deg, ${c.join(', ')})`;
}

function Extras({ f, size }: { f: FrameCosmetic; size: number }) {
  const glyph = f.glyph ? String.fromCodePoint(...f.glyph) : '';
  switch (f.preset) {
    case 'pulse':
      return <span className="mc-f-glow" />;
    case 'flames':
      return (
        <>
          <span className="mc-f-flame mc-f-flame-a" />
          <span className="mc-f-flame mc-f-flame-b" />
          <span className="mc-f-embers">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <i key={i} style={{ '--i': i } as CSSProperties} />
            ))}
          </span>
        </>
      );
    case 'orbit':
      return (
        <span className="mc-f-orbit" style={{ '--r': `${Math.round(size * 0.58)}px` } as CSSProperties}>
          <span className="mc-f-trail" />
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ '--a': `${i * 120}deg`, fontSize: Math.max(10, size * 0.2) } as CSSProperties}>
              {glyph}
            </span>
          ))}
        </span>
      );
    case 'diamond':
      return (
        <>
          <span className="mc-f-glow mc-f-glow-strong" />
          <span className="mc-f-inner" style={{ background: conic([...(f.colors ?? [])].reverse()) }} />
          <span className="mc-f-orbit mc-f-orbit-fast" style={{ '--r': `${Math.round(size * 0.6)}px` } as CSSProperties}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="mc-f-spark" style={{ '--a': `${i * 90}deg` } as CSSProperties} />
            ))}
          </span>
        </>
      );
    case 'signal':
      return (
        <>
          <span className="mc-f-ping" />
          <span className="mc-f-ping mc-f-ping-2" />
        </>
      );
    case 'cards': {
      const colors = f.colors ?? [];
      const n = rarityRank(f.rarity) >= 3 ? 5 : 4;
      return (
        <span className="mc-f-orbit" style={{ '--r': `${Math.round(size * 0.6)}px` } as CSSProperties}>
          {Array.from({ length: n }, (_, i) => (
            <span
              key={i}
              className="mc-f-card"
              style={{ '--a': `${(i * 360) / n}deg`, '--cc': colors[i % Math.max(1, colors.length)] ?? '#fbbf24' } as CSSProperties}
            />
          ))}
        </span>
      );
    }
    default:
      return null;
  }
}

/** Contour décoratif autour d'une photo ronde (taille `size`). Hors écran : animations en pause. */
export function FrameOverlay({ frameKey, size, lite }: { frameKey: string | null | undefined; size: number; lite?: boolean }) {
  const f = findFrame(frameKey);
  const [ref, visible] = useInView<HTMLSpanElement>();
  if (!f) return null;
  const t = Math.max(2, Math.round(size * 0.07));
  const small = lite ?? size < LITE_BELOW;
  const ringBg =
    f.preset === 'ring' || f.preset === 'pulse' || f.preset === 'signal'
      ? 'linear-gradient(135deg, var(--c1), var(--c2))'
      : f.preset === 'vinyl'
        ? 'repeating-radial-gradient(circle, var(--c1) 0 1.5px, var(--c2) 1.5px 3px)'
        : f.preset === 'flames'
          ? 'linear-gradient(0deg, var(--c1), var(--c2), var(--c3))'
          : conic(f.colors);
  const spins = f.preset === 'spin' || f.preset === 'vinyl' || f.preset === 'orbit' || f.preset === 'diamond' || f.preset === 'cards';
  return (
    <span
      ref={ref}
      aria-hidden
      data-paused={visible ? undefined : ''}
      className={`mc-frame mc-frame-${f.preset}`}
      style={{ ...colorVars(f.colors), '--t': `${t}px`, inset: -t } as CSSProperties}
    >
      {f.preset === 'image' && f.asset ? (
        <img src={assetUrl(f.asset)} alt="" loading="lazy" decoding="async" className="mc-f-image" />
      ) : (
        <span className={`mc-f-ring ${spins ? 'mc-f-spin' : ''}`} style={{ background: ringBg }}>
          {f.preset === 'vinyl' && <span className="mc-f-label" />}
        </span>
      )}
      {!small && rarityRank(f.rarity) >= 2 && f.preset !== 'diamond' && <span className="mc-f-glow mc-f-aura" />}
      {!small && <Extras f={f} size={size} />}
      {!small && rarityRank(f.rarity) === 3 && f.preset !== 'orbit' && f.preset !== 'cards' && (
        <span className="mc-f-orbit mc-f-orbit-fast" style={{ '--r': `${Math.round(size * 0.6)}px` } as CSSProperties}>
          {[0, 1, 2].map((i) => (
            <span key={i} className="mc-f-spark" style={{ '--a': `${i * 120}deg` } as CSSProperties} />
          ))}
        </span>
      )}
    </span>
  );
}
