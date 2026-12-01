import { useState } from 'react';

/** Pochette Apple à la taille voulue (les URL mzstatic acceptent n'importe quel « {n}x{n}bb »). */
export function artworkAt(url: string, px: number): string {
  return url.replace(/\/\d+x\d+(bb)?(\.\w+)$/, `/${px}x${px}bb$2`);
}

export function seedGradient(seed: string): string {
  let h = 0;
  for (const ch of seed) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 360;
  return `linear-gradient(135deg, hsl(${h} 75% 58%), hsl(${(h + 70) % 360} 70% 32%))`;
}

/**
 * Pochette ou photo qui remplit son conteneur (carré par défaut). Sans image, ou si elle ne
 * charge pas : dégradé coloré stable dérivé du titre, avec l'initiale.
 */
export function Cover({
  url,
  seed,
  alt,
  px = 300,
  round = false,
  className = '',
  initial,
}: {
  url: string | null;
  seed: string;
  alt: string;
  px?: number;
  round?: boolean;
  className?: string;
  initial?: string;
}) {
  const [failed, setFailed] = useState(false);
  const shape = round ? 'rounded-full' : 'rounded-lg';
  if (url && !failed) {
    return (
      <img
        src={artworkAt(url, px)}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={`aspect-square w-full bg-surface object-cover ${shape} ${className}`}
      />
    );
  }
  return (
    <div
      role="img"
      aria-label={alt}
      className={`@container flex aspect-square w-full items-center justify-center font-semibold text-white/85 ${shape} ${className}`}
      style={{ background: seedGradient(seed) }}
    >
      {initial && <span className="text-[38cqw] leading-none">{initial}</span>}
    </div>
  );
}

/** Visuel d'artiste : sa photo, sinon une mosaïque de ses pochettes, sinon un dégradé. */
export function ArtistImage({
  name,
  imageUrl,
  artworkUrls,
  px = 300,
}: {
  name: string;
  imageUrl: string | null;
  artworkUrls: string[];
  px?: number;
}) {
  if (imageUrl) return <Cover url={imageUrl} seed={name} alt={name} px={px} round />;
  if (artworkUrls.length >= 4) {
    return (
      <div role="img" aria-label={name} className="grid aspect-square w-full grid-cols-2 overflow-hidden rounded-full">
        {artworkUrls.slice(0, 4).map((u) => (
          <img key={u} src={artworkAt(u, Math.round(px / 2))} alt="" loading="lazy" className="aspect-square w-full object-cover" />
        ))}
      </div>
    );
  }
  return <Cover url={artworkUrls[0] ?? null} seed={name} alt={name} px={px} round initial={name.charAt(0).toUpperCase()} />;
}
