import { CARD_RARITY_DEFS, cardRarityRank, type CardRarity, type CardView, type HiddenCard } from '@musicover/shared';
import type { CSSProperties } from 'react';

/** Popularité Deezer (0 à 1 000 000) en jauge de 0 à 5 barres. */
function popularityBars(p: number | null): number {
  if (!p) return 0;
  return Math.max(1, Math.min(5, Math.round((p / 1_000_000) * 5)));
}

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
  return (
    <article
      className={`gv-card gv-card-${size} gv-r-${card.rarity} ${animated ? 'gv-animated' : ''} ${reveal ? `gv-reveal gv-reveal-${cardRarityRank(card.rarity)}` : ''} ${className}`}
      style={{ '--gv-c': def.color } as CSSProperties}
      aria-label={`${card.title}, ${card.artist}, carte ${def.label}${count > 1 ? `, ${count} exemplaires` : ''}`}
    >
      <div className="gv-card-inner">
        <div className="gv-card-head">
          <span className="gv-rarity">{def.label}</span>
          {count > 1 && <span className="gv-count">x{count}</span>}
        </div>
        <div className="gv-art">
          {card.artworkUrl ? (
            <img src={card.artworkUrl} alt="" loading="lazy" decoding="async" draggable={false} />
          ) : (
            <Fallback seed={card.trackId} />
          )}
          <span className="gv-shine" aria-hidden />
        </div>
        <div className="gv-card-body">
          <p className="gv-title">{card.title}</p>
          <p className="gv-artist">{card.artist}</p>
          {size !== 'sm' && (
            <dl className="gv-facts">
              {card.album && (
                <div>
                  <dt>Album</dt>
                  <dd>{card.album}</dd>
                </div>
              )}
              {(card.releaseYear || card.genre) && (
                <div>
                  <dt>{card.releaseYear ? 'Sortie' : 'Genre'}</dt>
                  <dd>{[card.releaseYear, card.genre].filter(Boolean).join(' · ')}</dd>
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
          <span className="gv-rarity">{def.label}</span>
        </div>
        <div className="gv-art gv-art-hidden">
          <span aria-hidden>?</span>
        </div>
        <div className="gv-card-body">
          <p className="gv-title">???</p>
        </div>
      </div>
    </article>
  );
}
