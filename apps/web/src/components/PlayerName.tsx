import { RARITY_LABEL, findNameEffect, findTitle } from '@musicover/shared';
import type { CSSProperties } from 'react';

/** Effets rendus par un dégradé découpé dans le texte. */
const CLIPPED = new Set(['gold', 'ember', 'holo', 'rainbow', 'frost', 'cosmic', 'sunset', 'signal', 'jackpot']);

/**
 * Pseudo avec son effet équipé (compte Google, voir achievements.ts). Sans effet : texte brut.
 * Les animations sont coupées par prefers-reduced-motion (index.css).
 */
export function StyledName({ nickname, effect }: { nickname: string; effect: string | null | undefined }) {
  const fx = findNameEffect(effect);
  if (!fx) return <>{nickname}</>;
  if (fx.key === 'wave') {
    return (
      <span className="mc-fx mc-fx-wave">
        <span className="sr-only">{nickname}</span>
        <span aria-hidden>
          {[...nickname].map((ch, i) => (
            <span key={i} style={{ '--i': i } as CSSProperties}>
              {ch === ' ' ? ' ' : ch}
            </span>
          ))}
        </span>
      </span>
    );
  }
  if (fx.key === 'airwave') {
    // Sur les ondes (légendaire, mode en ligne) : reflet, dégradé et mini-égaliseur sous le pseudo.
    return (
      <span className="mc-fx-airwave-wrap">
        <span className="mc-fx mc-fx-airwave mc-fx-clip">{nickname}</span>
        <span aria-hidden className="mc-fx-eq">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <i key={i} style={{ '--i': i } as CSSProperties} />
          ))}
        </span>
      </span>
    );
  }
  if (fx.key === 'creator') {
    // Créateurs : lave en fusion et braises qui montent (transform/opacity seulement).
    return (
      <span className="mc-fx-creator-wrap">
        <span className="mc-fx mc-fx-creator mc-fx-clip">{nickname}</span>
        <span aria-hidden className="mc-fx-embers">
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} style={{ '--i': i } as CSSProperties} />
          ))}
        </span>
      </span>
    );
  }
  return <span className={`mc-fx mc-fx-${fx.key} ${CLIPPED.has(fx.key) ? 'mc-fx-clip' : ''}`}>{nickname}</span>;
}

const SIZES = {
  xs: 'px-1.5 text-[0.65rem]',
  sm: 'px-2 text-xs',
  lg: 'px-3 py-0.5 text-base',
} as const;

/** Titre équipé, affiché à côté du pseudo ; style selon sa rareté. */
export function TitleTag({ titleKey, size = 'xs' }: { titleKey: string | null | undefined; size?: keyof typeof SIZES }) {
  const t = findTitle(titleKey);
  if (!t) return null;
  return (
    <span
      className={`mc-title mc-title-${t.rarity} ${t.key === 'creator' ? 'mc-title-creator' : ''} ${SIZES[size]}`}
      title={t.key === 'creator' ? 'Créateur du jeu' : `Titre ${RARITY_LABEL[t.rarity].toLowerCase()}`}
    >
      {t.label}
    </span>
  );
}
