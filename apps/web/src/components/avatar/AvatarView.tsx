import { AVATAR_ASSET_BASE, AVATAR_CANVAS, AVATAR_HEAD_BOX, avatarDrawList, gradientTables, hairFilterTables, layerGradient, type AvatarConfig } from '@musicover/shared';
import { useId, type CSSProperties } from 'react';

/**
 * Avatar illustré affiché dans la page (aperçu immédiat de l'éditeur, boutique) : les couches WebP
 * sont empilées, les cheveux recolorés par un filtre SVG (même dégradé que l'image du serveur).
 * Rien d'animé ; les images sont communes à tous les avatars donc en cache après la première vue.
 * Ailleurs (listes, podium…), on affiche l'image composée par le serveur (avatarUrl).
 */
export function AvatarView({
  config,
  crop = 'full',
  className,
  label,
  animated = false,
}: {
  config: AvatarConfig;
  crop?: 'full' | 'head';
  className?: string;
  label?: string;
  /** Respiration et léger balancement (CSS, transform seulement ; coupé si l'utilisateur réduit les animations). */
  animated?: boolean;
}) {
  const baseId = `gv-av-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const layers = avatarDrawList(config);
  // Un filtre par couleur à appliquer : cheveux (h) et zones de vêtements (t0, t5…).
  const filterOf = (l: (typeof layers)[number]) => (l.hair ? `${baseId}-h` : l.tint !== undefined ? `${baseId}-t${l.tint}` : null);
  const filters = new Map<string, [string, string, string]>();
  for (const l of layers) {
    const id = filterOf(l);
    const grad = layerGradient(l, config);
    if (id && grad && !filters.has(id)) filters.set(id, gradientTables(grad));
  }
  const { width, height } = AVATAR_CANVAS;
  const { x, y, size } = AVATAR_HEAD_BOX;
  // Cadrage : on agrandit la toile pour ne montrer que la tête en pastille.
  const inner: CSSProperties =
    crop === 'head'
      ? { position: 'absolute', width: `${(width / size) * 100}%`, height: `${(height / size) * 100}%`, left: `${(-x / size) * 100}%`, top: `${(-y / size) * 100}%` }
      : { position: 'absolute', inset: 0 };
  return (
    <div
      role="img"
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={className}
      style={{ position: 'relative', overflow: 'hidden', aspectRatio: crop === 'head' ? '1 / 1' : `${width} / ${height}` }}
    >
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
        {[...filters].map(([id, [r, g, b]]) => (
          <filter key={id} id={id} colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncR type="table" tableValues={r} />
              <feFuncG type="table" tableValues={g} />
              <feFuncB type="table" tableValues={b} />
            </feComponentTransfer>
          </filter>
        ))}
      </svg>
      <div style={inner} className={animated ? 'gv-avatar-idle' : undefined}>
        {layers.map((l) => {
          const style: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' };
          const fid = filterOf(l);
          if (fid) style.filter = `url(#${fid})`;
          if (l.mask) {
            const m = `url(${AVATAR_ASSET_BASE}/${l.mask}.png)`;
            style.maskImage = m;
            style.WebkitMaskImage = m;
            style.maskSize = '100% 100%';
            style.WebkitMaskSize = '100% 100%';
          }
          return <img key={l.file} src={`${AVATAR_ASSET_BASE}/${l.file}.webp`} alt="" draggable={false} decoding="async" style={style} />;
        })}
      </div>
    </div>
  );
}

/** Vignette d'une pièce seule (choix dans l'éditeur) : cadrée sur la pièce. */
export function AvatarPieceThumb({ file, bbox, hairColor, className }: { file: string; bbox: [number, number, number, number]; hairColor?: number; className?: string }) {
  const filterId = `gv-thumb-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [x1, y1, x2, y2] = bbox;
  const side = Math.max(x2 - x1, y2 - y1) * 1.12;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const { width, height } = AVATAR_CANVAS;
  const tables = hairColor === undefined ? null : hairFilterTables(hairColor);
  return (
    <div aria-hidden="true" className={className} style={{ position: 'relative', overflow: 'hidden', aspectRatio: '1 / 1' }}>
      {tables && (
        <svg width="0" height="0" style={{ position: 'absolute' }} focusable="false">
          <filter id={filterId} colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncR type="table" tableValues={tables[0]} />
              <feFuncG type="table" tableValues={tables[1]} />
              <feFuncB type="table" tableValues={tables[2]} />
            </feComponentTransfer>
          </filter>
        </svg>
      )}
      <img
        src={`${AVATAR_ASSET_BASE}/${file}.webp`}
        alt=""
        draggable={false}
        loading="lazy"
        decoding="async"
        style={{
          position: 'absolute',
          maxWidth: 'none',
          width: `${(width / side) * 100}%`,
          height: `${(height / side) * 100}%`,
          left: `${((side / 2 - cx) / side) * 100}%`,
          top: `${((side / 2 - cy) / side) * 100}%`,
          filter: tables ? `url(#${filterId})` : undefined,
        }}
      />
    </div>
  );
}
