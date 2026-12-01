import { cosmeticGlyph, type CompositionItem } from '@musicover/shared';
import { FrameOverlay } from './cosmetics/Frame.js';

interface AvatarProps {
  nickname: string;
  photoUrl: string | null;
  composition?: CompositionItem[];
  size?: number;
  className?: string;
  /** Contour de photo équipé (boutique). */
  frame?: string | null;
  /** Force l'anneau seul (listes très chargées). */
  liteFrame?: boolean;
}

/** Photo du joueur avec ses accessoires superposés (coordonnées relatives). */
export function Avatar({ nickname, photoUrl, composition = [], size = 48, className = '', frame, liteFrame }: AvatarProps) {
  const body = (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full bg-line ${frame ? '' : className}`}
      style={{ width: size, height: size }}
    >
      {photoUrl ? (
        <img src={photoUrl} alt={`Photo de ${nickname}`} className="h-full w-full object-cover" draggable={false} />
      ) : (
        <span
          className="flex h-full w-full items-center justify-center font-semibold text-muted"
          style={{ fontSize: size * 0.4 }}
          aria-label={`${nickname} (sans photo)`}
        >
          {nickname.slice(0, 1).toUpperCase()}
        </span>
      )}
      <CompositionLayer items={composition} size={size} />
    </div>
  );
  if (!frame) return body;
  return (
    <div className={`relative shrink-0 rounded-full ${className}`} style={{ width: size, height: size }}>
      {body}
      <FrameOverlay frameKey={frame} size={size} lite={liteFrame} />
    </div>
  );
}

export function CompositionLayer({ items, size }: { items: CompositionItem[]; size: number }) {
  return (
    <>
      {items.map((it, i) => (
        <span
          key={`${it.key}-${i}`}
          aria-hidden
          className="pointer-events-none absolute leading-none select-none"
          style={{
            left: `${it.x * 100}%`,
            top: `${it.y * 100}%`,
            fontSize: size * 0.32 * it.scale,
            transform: `translate(-50%, -50%) rotate(${it.rotation}deg)`,
          }}
        >
          {cosmeticGlyph(it.key)}
        </span>
      ))}
    </>
  );
}
