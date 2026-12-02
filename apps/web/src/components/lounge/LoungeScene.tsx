import {
  CARD_RARITY_DEFS,
  decorLayout,
  findDecor,
  DEFAULT_DECOR,
  type CardView,
  type DecorPreset,
  type LoungeCard,
  type LoungeFurniture,
  type WallSlot,
} from '@musicover/shared';
import { FloorFurniture, NeonSign } from './Furniture.js';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useInView } from '../../lib/inView.js';

/**
 * Scène de « Ma salle » (demande de Tim, 02/12/2026), en 2,5D dessinée en CSS : aucune
 * bibliothèque 3D, aucune image à télécharger pour le décor. Budget de fluidité (docs/MA_SALLE.md) :
 * moins de 15 animations continues, uniquement `transform` et `opacity`, toutes en pause quand
 * la scène est hors écran ou l'onglet caché, et coupées avec « réduire les animations ».
 */

export interface LoungeSceneProps {
  decor: string;
  cards: LoungeCard[];
  /** Meubles posés (étape 4). */
  furniture?: LoungeFurniture | null;
  /** Emplacements VIP utilisables. */
  vip: boolean;
  /** Mode décoration : emplacements vides visibles et cliquables. */
  editing?: boolean;
  /** Aperçu figé (vignette de boutique) : aucune animation, aucun emplacement. */
  still?: boolean;
  onSlot?: (slot: WallSlot, card: CardView | null) => void;
  /** Contenu posé au sol, au premier plan (avatar, plus tard). */
  children?: ReactNode;
  className?: string;
}

/** Pause des animations quand l'onglet est caché. */
function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const on = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return visible;
}

export function LoungeScene({ decor, cards, furniture, vip, editing = false, still = false, onSlot, children, className = '' }: LoungeSceneProps) {
  const def = findDecor(decor) ?? findDecor(DEFAULT_DECOR)!;
  const [ref, inView] = useInView<HTMLDivElement>();
  const pageVisible = usePageVisible();
  const paused = still || !inView || !pageVisible;
  const byslot = new Map(cards.map((c) => [c.slot, c.card]));
  const style = Object.fromEntries(def.colors.map((c, i) => [`--c${i}`, c])) as CSSProperties;
  return (
    <div
      ref={ref}
      className={`lg-scene lg-${def.preset} ${still ? 'lg-still' : ''} ${className}`}
      data-paused={paused ? '' : undefined}
      style={style}
      role="img"
      aria-label={`Décor ${def.label}${cards.length ? `, ${cards.length} carte${cards.length > 1 ? 's' : ''} au mur` : ''}`}
    >
      <div className="lg-wall" aria-hidden />
      <div className="lg-floor" aria-hidden>
        <div className="lg-floor-plane" />
      </div>
      <Ornaments preset={def.preset} neon={furniture?.sign ?? null} />
      {!still &&
        decorLayout(def.key).slots.map((s) => (
          <Slot key={s.id} slot={s} card={byslot.get(s.id) ?? null} locked={!!s.vip && !vip} editing={editing} onSlot={onSlot} />
        ))}
      {furniture?.left && <FloorFurniture itemKey={furniture.left} side="left" />}
      {furniture?.right && <FloorFurniture itemKey={furniture.right} side="right" />}
      {children && <div className="lg-front">{children}</div>}
    </div>
  );
}

function Slot({
  slot,
  card,
  locked,
  editing,
  onSlot,
}: {
  slot: WallSlot;
  card: CardView | null;
  locked: boolean;
  editing: boolean;
  onSlot?: (slot: WallSlot, card: CardView | null) => void;
}) {
  // Emplacement vide : visible seulement en décoration (ou en contour discret pour le propriétaire).
  if (!card && !editing) return null;
  if (locked && !editing) return null;
  const pos: CSSProperties = {
    left: `${slot.x}%`,
    top: `${slot.y}%`,
    width: `${slot.w}%`,
    transform: `translate(-50%, -50%) rotate(${slot.tilt ?? 0}deg)`,
    ...(card ? ({ '--rc': CARD_RARITY_DEFS[card.rarity].color } as CSSProperties) : {}),
  };
  const label = locked
    ? 'Emplacement réservé aux VIP'
    : card
      ? `${card.title}, ${card.artist}, carte ${CARD_RARITY_DEFS[card.rarity].label}`
      : 'Emplacement libre : poser une carte';
  const content = card ? (
    <>
      {card.artworkUrl ? (
        <img src={card.artworkUrl} alt="" loading="lazy" decoding="async" draggable={false} />
      ) : (
        <span className="lg-art-fallback" style={{ '--h': hue(card.trackId) } as CSSProperties} />
      )}
      {(card.rarity === 'classique' || card.rarity === 'legende') && <span className="lg-shine" aria-hidden />}
    </>
  ) : (
    <span className="lg-empty" aria-hidden>
      {locked ? 'VIP' : '+'}
    </span>
  );
  const cls = `lg-slot lg-slot-${slot.style} ${card ? `lg-r-${card.rarity}` : 'lg-slot-free'} ${locked ? 'lg-slot-locked' : ''}`;
  if (!onSlot || (locked && !card)) {
    return (
      <div className={cls} style={pos} aria-label={label}>
        {content}
      </div>
    );
  }
  return (
    <button type="button" className={cls} style={pos} aria-label={label} onClick={() => onSlot(slot, card)}>
      {content}
    </button>
  );
}

function hue(seed: string): number {
  let h = 0;
  for (const ch of seed) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 360;
  return h;
}

/** Éléments de décor propres à chaque rendu (dessinés dans lounge.css). */
function Ornaments({ preset, neon }: { preset: DecorPreset; neon: string | null }) {
  // Enseigne choisie par le joueur (meuble « sign ») à la place de celle du décor.
  const sign = (text: string) => (neon ? <NeonSign itemKey={neon} /> : <span className="lg-sign">{text}</span>);
  switch (preset) {
    case 'club':
      return (
        <div className="lg-ornaments" aria-hidden>
          <span className="lg-neon-line" />
          <span className="lg-beam lg-beam-l" />
          <span className="lg-beam lg-beam-r" />
          <span className="lg-disco">
            <span className="lg-disco-facets" />
          </span>
          {sign('GOODVIBES')}
          <span className="lg-speaker lg-speaker-l">
            <i />
            <i />
          </span>
          <span className="lg-speaker lg-speaker-r">
            <i />
            <i />
          </span>
          <span className="lg-booth">
            <span className="lg-deck lg-deck-l" />
            <span className="lg-deck lg-deck-r" />
            <span className="lg-mixer" />
          </span>
        </div>
      );
    case 'vinyl_shop':
      return (
        <div className="lg-ornaments" aria-hidden>
          {sign('DISQUAIRE')}
          <span className="lg-lamp lg-lamp-l" />
          <span className="lg-lamp lg-lamp-r" />
          <span className="lg-shelf lg-shelf-l" />
          <span className="lg-shelf lg-shelf-r" />
          <span className="lg-crate lg-crate-l" />
          <span className="lg-crate lg-crate-r" />
          <span className="lg-counter">
            <span className="lg-deck" />
          </span>
        </div>
      );
    case 'vip_lounge':
      return (
        <div className="lg-ornaments" aria-hidden>
          <span className="lg-curtain lg-curtain-l" />
          <span className="lg-curtain lg-curtain-r" />
          <span className="lg-molding" />
          <span className="lg-chandelier">
            <span className="lg-chandelier-glow" />
          </span>
          {sign('VIP')}
          <span className="lg-stage" />
          <span className="lg-post lg-post-l" />
          <span className="lg-post lg-post-r" />
          <span className="lg-rope" />
        </div>
      );
  }
}
