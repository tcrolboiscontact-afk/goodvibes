import { cosmeticGlyph, type CompositionItem } from '@musicover/shared';

interface AvatarProps {
  nickname: string;
  photoUrl: string | null;
  composition?: CompositionItem[];
  size?: number;
  className?: string;
}

/** Photo du joueur avec ses accessoires superposés (coordonnées relatives). */
export function Avatar({ nickname, photoUrl, composition = [], size = 48, className = '' }: AvatarProps) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full bg-line ${className}`}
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
