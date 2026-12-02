import { RARITY_LABEL, findNameEffect, findTitle } from '@musicover/shared';
import { useEffect, useState, type CSSProperties } from 'react';

/** Effets rendus par un dégradé découpé dans le texte. */
const CLIPPED = new Set(['gold', 'ember', 'holo', 'rainbow', 'frost', 'cosmic', 'sunset', 'signal', 'jackpot']);

/**
 * Pseudo avec son effet équipé (compte Google, voir achievements.ts). Sans effet : texte brut.
 * Les animations sont coupées par prefers-reduced-motion (index.css).
 */
/**
 * Pseudo avec son effet équipé, et le logo diamant des VIP (demande de Tim, 02/12/2026). Le statut
 * VIP vient toujours du serveur.
 */
export function StyledName({ nickname, effect, vip }: { nickname: string; effect: string | null | undefined; vip?: boolean }) {
  if (!vip) return <NameBody nickname={nickname} effect={effect} />;
  return (
    <span className="mc-vip-name">
      <NameBody nickname={nickname} effect={effect} />
      <VipBadge />
    </span>
  );
}

/** Petit logo diamant des VIP, à côté du pseudo. */
export function VipBadge({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  return (
    <span className={`mc-vip-badge mc-vip-${size}`} title="VIP" role="img" aria-label="VIP">
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M6.5 3h11l4.5 6-10 12L2 9z" fill="url(#mc-vip-g)" />
        <path d="M2 9h20M8.5 3 12 9l3.5-6M12 21 8 9m4 12 4-12" fill="none" stroke="rgb(255 255 255 / 0.75)" strokeWidth="1.1" strokeLinejoin="round" />
        <defs>
          <linearGradient id="mc-vip-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#e0f2fe" />
            <stop offset="0.45" stopColor="#22d3ee" />
            <stop offset="1" stopColor="#6366f1" />
          </linearGradient>
        </defs>
      </svg>
    </span>
  );
}

function NameBody({ nickname, effect }: { nickname: string; effect: string | null | undefined }) {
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
  if (LETTER_FX.has(fx.key)) return <LetterName nickname={nickname} fx={fx.key} />;
  if (fx.key === 'scramble') return <ScrambleName nickname={nickname} />;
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
  if (fx.key === 'diamond') {
    // VIP : diamant taillé, reflet qui passe et éclats qui scintillent autour.
    return (
      <span className="mc-fx-diamond-wrap">
        <span className="mc-fx mc-fx-diamond mc-fx-clip">{nickname}</span>
        <span aria-hidden className="mc-fx-glints">
          {[0, 1, 2, 3].map((i) => (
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

/** Effets animés lettre par lettre (02/12/2026) : chaque lettre bouge, pas seulement la couleur. */
const LETTER_FX = new Set(['karaoke', 'bounce', 'spin', 'disco', 'bass', 'float', 'notes']);

function Letters({ nickname }: { nickname: string }) {
  return (
    <span aria-hidden className="mc-fx-letters">
      {[...nickname].map((ch, i) => (
        <span key={i} style={{ '--i': i } as CSSProperties}>
          {ch === ' ' ? '\u00a0' : ch}
        </span>
      ))}
    </span>
  );
}

function LetterName({ nickname, fx }: { nickname: string; fx: string }) {
  const n = [...nickname].length;
  return (
    <span className={`mc-fx mc-fx-l mc-fx-${fx}`} style={{ '--n': n } as CSSProperties}>
      <span className="sr-only">{nickname}</span>
      <Letters nickname={nickname} />
      {fx === 'karaoke' && <span aria-hidden className="mc-fx-ball" />}
      {fx === 'bass' && <span aria-hidden className="mc-fx-shock" />}
      {fx === 'disco' && (
        <span aria-hidden className="mc-fx-sparks">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} style={{ '--i': i } as CSSProperties} />
          ))}
        </span>
      )}
      {fx === 'notes' && (
        <span aria-hidden className="mc-fx-notefly">
          {['♪', '♫', '♩', '♬'].map((g, i) => (
            <i key={i} style={{ '--i': i } as CSSProperties}>
              {g}
            </i>
          ))}
        </span>
      )}
    </span>
  );
}

const SCRAMBLE_GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&?!';
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Décodage (légendaire) : les lettres se brouillent puis se remettent en place une à une, toutes les 5 s. */
function ScrambleName({ nickname }: { nickname: string }) {
  const chars = [...nickname];
  const [shown, setShown] = useState(nickname);
  useEffect(() => {
    if (reducedMotion()) return;
    let frame = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const run = () => {
      frame = 0;
      timer = setInterval(() => {
        frame++;
        const settled = Math.floor(frame / 2);
        setShown(
          chars
            .map((c, i) => (i < settled || c === ' ' ? c : SCRAMBLE_GLYPHS[Math.floor(Math.random() * SCRAMBLE_GLYPHS.length)]))
            .join(''),
        );
        if (settled >= chars.length && timer) {
          clearInterval(timer);
          timer = null;
        }
      }, 55);
    };
    run();
    const loop = setInterval(() => {
      // Pas de calcul dans un onglet caché.
      if (!document.hidden) run();
    }, 5000);
    return () => {
      clearInterval(loop);
      if (timer) clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nickname]);
  return (
    <span className="mc-fx mc-fx-scramble">
      <span className="sr-only">{nickname}</span>
      <span aria-hidden>{shown}</span>
    </span>
  );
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
