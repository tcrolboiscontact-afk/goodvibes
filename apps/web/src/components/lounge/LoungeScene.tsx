import {
  CARD_RARITY_DEFS,
  DEFAULT_DECOR,
  FLOOR_SPOT_POS,
  LOUNGE_AVATAR,
  TROPHY_SHELF_ORDER,
  TROPHY_TIER_LABEL,
  VIP_TROPHY_SLOTS,
  decorArt,
  decorSlots,
  depthScale,
  findDecor,
  findFurniture,
  type CardView,
  type DecorArt,
  type DecorCosmetic,
  type LoungeCard,
  type LoungeFurniture,
  type LoungeTrophy,
  type Point,
  type TrophySlot,
  type WallSlot,
} from '@musicover/shared';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useInView } from '../../lib/inView.js';
import { quadMatrix } from '../../lib/quad.js';
import { LOUNGE_ASSETS, TrophyArt, furnitureRatio, furnitureSrc, neonSrc } from './Furniture.js';

/**
 * Scène de « Ma salle » (salles illustrées du 03/12/2026, docs/SALLES_ILLUSTREES.md). Des
 * calques d'images, sans 3D : le décor lumières éteintes, son calque « lumières » qui pulse, les
 * cartes déformées en perspective dans les cadres dessinés (matrix3d), l'étagère à trophées,
 * l'enseigne néon, les meubles à l'échelle de leur profondeur et l'avatar.
 *
 * Budget de fluidité : uniquement `transform` et `opacity` animés, effets regroupés en quelques
 * calques (points en box-shadow), tout en pause hors écran ou onglet caché, et rien avec
 * « réduire les animations ».
 */

export interface LoungeSceneProps {
  decor: string;
  cards: LoungeCard[];
  furniture?: LoungeFurniture | null;
  trophies?: LoungeTrophy[];
  /** Emplacements VIP utilisables. */
  vip: boolean;
  /** Mode décoration : emplacements vides visibles et cliquables. */
  editing?: boolean;
  /** Aperçu figé (vignette) : l'image du décor seule, lumières allumées. */
  still?: boolean;
  onSlot?: (slot: WallSlot, card: CardView | null) => void;
  onTrophy?: (slot: TrophySlot, trophy: LoungeTrophy | null) => void;
  /** Avatar, debout au centre. */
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

/** Taille de la scène en px (pour la perspective des cadres). */
function useSize(ref: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize((s) => (s && s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

const decorSrc = (key: string, suffix = '') => `${LOUNGE_ASSETS}/decor/${key}${suffix}.webp`;

/** Vignette d'un décor (boutique, choix du décor) : une seule petite image. */
export function DecorThumb({ decor, className = '' }: { decor: string; className?: string }) {
  const def = findDecor(decor) ?? findDecor(DEFAULT_DECOR)!;
  return <img src={decorSrc(def.key, '-thumb')} alt={`Décor ${def.label}`} loading="lazy" decoding="async" draggable={false} className={`lg-thumb ${className}`} />;
}

export function LoungeScene(props: LoungeSceneProps) {
  const { decor, cards, furniture, trophies = [], vip, editing = false, still = false, onSlot, onTrophy, children, className = '' } = props;
  const def = findDecor(decor) ?? findDecor(DEFAULT_DECOR)!;
  if (still) return <DecorThumb decor={def.key} className={className} />;
  return (
    <LiveScene
      def={def}
      art={decorArt(def.key)}
      cards={cards}
      furniture={furniture ?? null}
      trophies={trophies}
      vip={vip}
      editing={editing}
      onSlot={onSlot}
      onTrophy={onTrophy}
      className={className}
    >
      {children}
    </LiveScene>
  );
}

function LiveScene({
  def,
  art,
  cards,
  furniture,
  trophies,
  vip,
  editing,
  onSlot,
  onTrophy,
  children,
  className,
}: {
  def: DecorCosmetic;
  art: DecorArt;
  cards: LoungeCard[];
  furniture: LoungeFurniture | null;
  trophies: LoungeTrophy[];
  vip: boolean;
  editing: boolean;
  onSlot?: LoungeSceneProps['onSlot'];
  onTrophy?: LoungeSceneProps['onTrophy'];
  children?: ReactNode;
  className: string;
}) {
  const [inViewRef, inView] = useInView<HTMLDivElement>();
  const box = useRef<HTMLDivElement | null>(null);
  const size = useSize(box);
  const pageVisible = usePageVisible();
  const paused = !inView || !pageVisible;
  const byslot = new Map(cards.map((c) => [c.slot, c.card]));
  const setRef = (el: HTMLDivElement | null) => {
    box.current = el;
    (inViewRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
  };
  const floor = art.spots.flatMap((spot) => {
    const item = findFurniture(furniture?.[spot]);
    return item && item.place === 'floor' ? [{ spot, item }] : [];
  });
  const sign = findFurniture(furniture?.sign);
  return (
    <div
      ref={setRef}
      className={`lg-scene lg-tier-${def.tier} ${className}`}
      data-paused={paused ? '' : undefined}
      style={{ '--accent': def.accent } as CSSProperties}
      role="img"
      aria-label={`Décor ${def.label}${cards.length ? `, ${cards.length} carte${cards.length > 1 ? 's' : ''} au mur` : ''}${trophies.length ? `, ${trophies.length} trophée${trophies.length > 1 ? 's' : ''}` : ''}`}
    >
      <img className="lg-bg" src={decorSrc(def.key)} srcSet={`${decorSrc(def.key, '-s')} 1280w, ${decorSrc(def.key)} 1920w`} sizes="(max-width: 1100px) 1280px, 1920px" alt="" draggable={false} decoding="async" />
      <img className={`lg-glow ${def.fx.includes('flicker') ? 'lg-glow-flicker' : ''}`} src={decorSrc(def.key, '-glow')} alt="" draggable={false} decoding="async" />
      <Effects def={def} art={art} />
      {size &&
        decorSlots(def.key).map((s) => (
          <Slot key={s.id} slot={s} size={size} card={byslot.get(s.id) ?? null} locked={!!s.vip && !vip} editing={editing} onSlot={onSlot} />
        ))}
      <Shelf art={art} trophies={trophies} vip={vip} editing={editing} onTrophy={onTrophy} />
      {sign && (
        <img
          className="lg-sign"
          src={neonSrc(sign.key)}
          alt=""
          draggable={false}
          style={{ left: `${art.sign.x}%`, top: `${art.sign.y}%`, height: `${art.sign.h}%` }}
        />
      )}
      {floor.map(({ spot, item }) => {
        const pos = FLOOR_SPOT_POS[spot];
        const h = (item.height ?? 1) * (LOUNGE_AVATAR.height / LOUNGE_AVATAR.meters) * depthScale(pos.y);
        const style = {
          left: `${pos.x}%`,
          top: `${pos.y}%`,
          height: `${h}%`,
          aspectRatio: String(furnitureRatio(item.key)),
          zIndex: Math.round(pos.y),
        } as CSSProperties;
        return (
          <span key={spot} className="lg-furn" style={style} aria-hidden>
            <span className="lg-furn-shadow" />
            <img src={furnitureSrc(item.key)} alt="" draggable={false} decoding="async" />
            {item.glow && <img className="lg-furn-glow" src={furnitureSrc(item.key, true)} alt="" draggable={false} decoding="async" />}
          </span>
        );
      })}
      {children && (
        <div className="lg-front" style={{ zIndex: LOUNGE_AVATAR.y }}>
          {children}
        </div>
      )}
      <span className="lg-vignette" aria-hidden />
    </div>
  );
}

function Slot({
  slot,
  size,
  card,
  locked,
  editing,
  onSlot,
}: {
  slot: WallSlot;
  size: { w: number; h: number };
  card: CardView | null;
  locked: boolean;
  editing: boolean;
  onSlot?: LoungeSceneProps['onSlot'];
}) {
  // Emplacement vide : visible seulement en décoration ; VIP verrouillé : seulement en décoration.
  if (!card && !editing) return null;
  if (locked && !editing) return null;
  const px = slot.quad.map(([x, y]) => [(x * size.w) / 100, (y * size.h) / 100] as const) as unknown as readonly [Point, Point, Point, Point];
  const style = {
    transform: quadMatrix(px),
    ...(card ? ({ '--rc': CARD_RARITY_DEFS[card.rarity].color } as CSSProperties) : {}),
  } as CSSProperties;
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
  const cls = `lg-slot ${card ? `lg-r-${card.rarity}` : 'lg-slot-free'} ${locked ? 'lg-slot-locked' : ''}`;
  if (!onSlot || (locked && !card)) {
    return (
      <div className={cls} style={style} aria-label={label}>
        {content}
      </div>
    );
  }
  return (
    <button type="button" className={cls} style={style} aria-label={label} onClick={() => onSlot(slot, card)}>
      {content}
    </button>
  );
}

function hue(seed: string): number {
  let h = 0;
  for (const ch of seed) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 360;
  return h;
}

/** Étagère à trophées : 5 places, 7 pour un VIP (les deux bouts). */
function Shelf({
  art,
  trophies,
  vip,
  editing,
  onTrophy,
}: {
  art: DecorArt;
  trophies: LoungeTrophy[];
  vip: boolean;
  editing: boolean;
  onTrophy?: LoungeSceneProps['onTrophy'];
}) {
  const byslot = new Map(trophies.map((t) => [t.slot, t]));
  const n = TROPHY_SHELF_ORDER.length;
  return (
    <>
      {TROPHY_SHELF_ORDER.map((slot, i) => {
        const t = byslot.get(slot) ?? null;
        const locked = VIP_TROPHY_SLOTS.includes(slot) && !vip;
        if (!t && !editing) return null;
        if (locked && !editing) return null;
        const x = art.shelf.x0 + ((art.shelf.x1 - art.shelf.x0) * (i + 0.5)) / n;
        const style = { left: `${x}%`, top: `${art.shelf.y}%` } as CSSProperties;
        const label = t ? `Trophée ${TROPHY_TIER_LABEL[t.tier]} : ${t.name}, ${t.description}` : locked ? 'Place réservée aux VIP' : 'Place libre : exposer un trophée';
        const body = t ? (
          <>
            <TrophyArt shape={t.shape} tier={t.tier} />
            {t.tier === 'diamond' && <span className="lg-trophy-spark" aria-hidden />}
            <span className="lg-trophy-name">{t.name}</span>
          </>
        ) : (
          <span className="lg-empty" aria-hidden>
            {locked ? 'VIP' : '+'}
          </span>
        );
        const cls = `lg-trophy ${t ? '' : 'lg-trophy-free'} ${locked ? 'lg-slot-locked' : ''}`;
        if (!onTrophy || (locked && !t)) {
          return (
            <div key={slot} className={cls} style={style} aria-label={label} title={t?.name}>
              {body}
            </div>
          );
        }
        return (
          <button key={slot} type="button" className={cls} style={style} aria-label={label} title={t?.name} onClick={() => onTrophy(slot, t)}>
            {body}
          </button>
        );
      })}
    </>
  );
}

/** Effets animés du décor, plus nombreux et plus vifs selon le palier. */
function Effects({ def, art }: { def: DecorCosmetic; art: DecorArt }) {
  const at = (p: Point | undefined, fallback: Point): CSSProperties => {
    const [x, y] = p ?? fallback;
    return { left: `${x}%`, top: `${y}%` };
  };
  const beams = ['beam1', 'beam2', 'beam3', 'beam4'].map((k) => art.anchors[k]).filter((p): p is Point => !!p);
  return (
    <div className="lg-fx" aria-hidden>
      {def.fx.includes('haze') && <span className="lg-haze" />}
      {def.fx.includes('clouds') && (
        <>
          <span className="lg-cloud lg-cloud-1" />
          <span className="lg-cloud lg-cloud-2" />
        </>
      )}
      {def.fx.includes('disco') && (
        <>
          <span className="lg-disco-spots" style={at(art.anchors.disco, [50, 8])} />
          <span className="lg-disco-flare" style={at(art.anchors.disco, [50, 8])} />
        </>
      )}
      {def.fx.includes('beams') &&
        (beams.length ? beams : ([[20, 6], [80, 6]] as Point[])).map((p, i) => (
          <span key={i} className={`lg-beam lg-beam-${i % 2 ? 'r' : 'l'}`} style={{ ...at(p, p), animationDelay: `${-i * 1.7}s`, '--hue': `${i * 70}deg` } as CSSProperties} />
        ))}
      {def.fx.includes('lasers') && (
        <span className="lg-lasers">
          <i />
          <i />
          <i />
        </span>
      )}
      {def.fx.includes('curtain') && <span className="lg-spot" style={at(art.anchors.curtain, [90, 40])} />}
      {art.anchors.chandelier && <span className="lg-chandelier" style={at(art.anchors.chandelier, [50, 6])} />}
      {art.anchors.lamp && <span className="lg-lamp" style={at(art.anchors.lamp, [50, 3])} />}
      {def.fx.includes('twinkle') && (
        <>
          <span className="lg-dots lg-twinkle-a" />
          <span className="lg-dots lg-twinkle-b" />
        </>
      )}
      {def.fx.includes('sparkles') && (
        <>
          <span className="lg-dots lg-sparkle-a" />
          <span className="lg-dots lg-sparkle-b" />
        </>
      )}
      {def.fx.includes('dust') && <span className="lg-dots lg-dust" />}
      {def.fx.includes('confetti') && (
        <>
          <span className="lg-dots lg-confetti lg-confetti-a" />
          <span className="lg-dots lg-confetti lg-confetti-b" />
        </>
      )}
    </div>
  );
}
