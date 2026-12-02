import { CARD_RARITY_DEFS, cardRarityRank, musicStyleLabel, popularityBars, type CardRarity, type CardView, type HiddenCard } from '@musicover/shared';
import { useRef, type CSSProperties, type PointerEvent } from 'react';
import { prefersReducedMotion } from '../../lib/motion.js';

function Fallback({ seed }: { seed: string }) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 360;
  return (
    <div
      className="h-full w-full"
      style={{ background: `linear-gradient(135deg, hsl(${h} 70% 55%), hsl(${(h + 60) % 360} 70% 30%))` }}
      aria-hidden
    />
  );
}

/**
 * Carte de collection (style cartes à collectionner). Plus la rareté est haute, plus le cadre est
 * travaillé. Les effets animés (Classique, Légende) ne tournent que si `animated` est vrai :
 * révélation, carte agrandie ou survol, jamais toute une grille à la fois (pas de ralentissement).
 */
export function TrackCard({
  card,
  count = 1,
  size = 'md',
  animated = false,
  reveal = false,
  className = '',
}: {
  card: CardView;
  count?: number;
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
  /** Joue l'animation de découverte (intensité selon la rareté). */
  reveal?: boolean;
  className?: string;
}) {
  const def = CARD_RARITY_DEFS[card.rarity];
  const bars = popularityBars(card.popularity);
  const rank = cardRarityRank(card.rarity);
  const ref = useRef<HTMLElement>(null);
  // Inclinaison et reflets qui suivent le doigt / la souris (cartes agrandies seulement).
  const tilt = animated && size !== 'sm' && !prefersReducedMotion();
  function onMove(e: PointerEvent<HTMLElement>) {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--gv-rx', `${(x - 0.5) * 14}deg`);
    el.style.setProperty('--gv-ry', `${(0.5 - y) * 14}deg`);
    el.style.setProperty('--gv-mx', `${Math.round(x * 100)}%`);
    el.style.setProperty('--gv-my', `${Math.round(y * 100)}%`);
  }
  function onLeave() {
    const el = ref.current;
    if (!el) return;
    for (const v of ['--gv-rx', '--gv-ry', '--gv-mx', '--gv-my']) el.style.removeProperty(v);
  }
  return (
    <article
      ref={ref}
      onPointerMove={tilt ? onMove : undefined}
      onPointerLeave={tilt ? onLeave : undefined}
      className={`gv-card gv-card-${size} gv-r-${card.rarity} ${animated ? 'gv-animated' : ''} ${reveal ? `gv-reveal gv-reveal-${rank}` : ''} ${className}`}
      style={{ '--gv-c': def.color } as CSSProperties}
      aria-label={`${card.title}, ${card.artist}, carte ${def.label}${count > 1 ? `, ${count} exemplaires` : ''}`}
    >
      <div className="gv-card-inner">
        <div className="gv-card-head">
          <span className="gv-rarity">
            <span className="gv-gem" aria-hidden>
              {Array.from({ length: rank + 1 }, (_, i) => (
                <i key={i} />
              ))}
            </span>
            {def.label}
          </span>
          {count > 1 && <span className="gv-count">x{count}</span>}
        </div>
        <div className="gv-art">
          {card.artworkUrl ? (
            <img src={card.artworkUrl} alt="" loading="lazy" decoding="async" draggable={false} />
          ) : (
            <Fallback seed={card.trackId} />
          )}
          <span className="gv-holo" aria-hidden />
        </div>
        <div className="gv-card-body">
          <p className="gv-title">{card.title}</p>
          <p className="gv-artist">{card.artist || 'Artiste à trouver…'}</p>
          {size === 'sm' && (
            <div className="gv-sm-foot">
              <span>{card.releaseYear ?? ''}</span>
              <span className="gv-pop" aria-label={`Popularité ${bars} sur 5`}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <span key={i} className={i <= bars ? 'on' : ''} />
                ))}
              </span>
            </div>
          )}
          {size !== 'sm' && (
            <dl className="gv-facts">
              {card.album && (
                <div>
                  <dt>Album</dt>
                  <dd>{card.album}</dd>
                </div>
              )}
              {card.releaseYear && (
                <div>
                  <dt>Sortie</dt>
                  <dd>{card.releaseYear}</dd>
                </div>
              )}
              {card.style !== 'autres' && (
                <div>
                  <dt>Style</dt>
                  <dd>{musicStyleLabel(card.style)}</dd>
                </div>
              )}
              <div>
                <dt>Écoutes</dt>
                <dd className="gv-pop" aria-label={`Popularité ${bars} sur 5`}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span key={i} className={i <= bars ? 'on' : ''} />
                  ))}
                </dd>
              </div>
            </dl>
          )}
        </div>
        <span className="gv-shine" aria-hidden />
        <span className="gv-sparkles" aria-hidden />
      </div>
    </article>
  );
}

/** Morceau pas encore découvert : silhouette, seule la rareté est visible (aucun indice). */
export function SilhouetteCard({ card, size = 'sm' }: { card: HiddenCard; size?: 'sm' | 'md' }) {
  const def = CARD_RARITY_DEFS[card.rarity as CardRarity];
  return (
    <article
      className={`gv-card gv-card-${size} gv-silhouette`}
      style={{ '--gv-c': def.color } as CSSProperties}
      aria-label={`Carte ${def.label} pas encore découverte`}
    >
      <div className="gv-card-inner">
        <div className="gv-card-head">
          <span className="gv-rarity">
            <span className="gv-gem" aria-hidden>
              {Array.from({ length: cardRarityRank(card.rarity as CardRarity) + 1 }, (_, i) => (
                <i key={i} />
              ))}
            </span>
            {def.label}
          </span>
        </div>
        <div className="gv-art gv-art-hidden">
          <span aria-hidden>?</span>
        </div>
        <div className="gv-card-body">
          <p className="gv-title">???</p>
          {/* Indices VIP (choix de Tim, 02/12/2026) : style et année, jamais le titre ni l'artiste. */}
          {card.style && (
            <p className="gv-artist">
              {musicStyleLabel(card.style)}
              {card.releaseYear ? ` · ${card.releaseYear}` : ''}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
