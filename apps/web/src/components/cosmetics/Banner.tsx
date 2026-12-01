import { findBanner, rarityRank, type BannerCosmetic } from '@musicover/shared';
import type { CSSProperties, ReactNode } from 'react';
import { useInView } from '../../lib/inView.js';
import { assetUrl } from '../../lib/shop.js';

/** Couleurs du catalogue en variables CSS (--c1 … --c4), réutilisées par les rendus prédéfinis. */
export function colorVars(colors: readonly string[] | undefined): CSSProperties {
  const c = colors ?? [];
  return {
    '--c1': c[0] ?? '#18181b',
    '--c2': c[1] ?? c[0] ?? '#6d5dfc',
    '--c3': c[2] ?? c[1] ?? c[0] ?? '#ec4899',
    '--c4': c[3] ?? c[2] ?? c[0] ?? '#38bdf8',
  } as CSSProperties;
}

const EQ_BARS = 14;

/** Décor animé d'une bannière. Tout est en transform/opacity (composité, sans repeindre). */
function BannerLayers({ b }: { b: BannerCosmetic }) {
  switch (b.preset) {
    case 'image':
      return b.asset ? <img src={assetUrl(b.asset)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" /> : null;
    case 'waves':
      return (
        <>
          {[0, 1].map((i) => (
            <svg key={i} className={`mc-b-wave mc-b-wave-${i}`} viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden>
              <path
                d="M0 20 Q25 2 50 20 T100 20 T150 20 T200 20 T250 20 T300 20 T350 20 T400 20"
                fill="none"
                stroke={i === 0 ? 'var(--c2)' : 'var(--c3)'}
                strokeWidth={i === 0 ? 2.5 : 1.5}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          ))}
        </>
      );
    case 'checker':
      return (
        <>
          <span className="mc-b-checker mc-b-checker-a" />
          <span className="mc-b-checker mc-b-checker-b" />
        </>
      );
    case 'equalizer':
      return (
        <span className="mc-b-eq">
          {Array.from({ length: EQ_BARS }, (_, i) => (
            <span key={i} style={{ '--i': i, '--d': `${0.55 + ((i * 7) % 5) * 0.13}s` } as CSSProperties} />
          ))}
        </span>
      );
    case 'synthwave':
      return (
        <>
          <span className="mc-b-sun" />
          <span className="mc-b-floor">
            <span className="mc-b-plane">
              <span className="mc-b-grid" />
            </span>
          </span>
        </>
      );
    case 'aurora':
      return (
        <>
          <span className="mc-b-aurora mc-b-aurora-1" />
          <span className="mc-b-aurora mc-b-aurora-2" />
          <span className="mc-b-aurora mc-b-aurora-3" />
        </>
      );
    case 'galaxy':
      return (
        <>
          <span className="mc-b-nebula" />
          <span className="mc-b-stars mc-b-stars-a" />
          <span className="mc-b-stars mc-b-stars-b" />
          <span className="mc-b-shoot mc-b-shoot-1" />
          <span className="mc-b-shoot mc-b-shoot-2" />
        </>
      );
    default:
      return null;
  }
}

/**
 * Bannière en fond d'une ligne (salon d'attente, classements, profil). Placée en `absolute inset-0`
 * dans un parent `relative`. Hors écran, ses animations sont en pause. Un voile garantit la lisibilité.
 */
export function BannerBackdrop({ bannerKey, veil = true }: { bannerKey: string | null | undefined; veil?: boolean }) {
  const b = findBanner(bannerKey);
  const [ref, visible] = useInView<HTMLSpanElement>();
  if (!b) return null;
  return (
    <span
      ref={ref}
      aria-hidden
      data-paused={visible ? undefined : ''}
      className={`mc-banner mc-banner-${b.preset}`}
      style={colorVars(b.colors)}
    >
      <BannerLayers b={b} />
      {/* Épique et plus : reflet de lumière qui traverse ; légendaire et plus : paillettes. */}
      {rarityRank(b.rarity) >= 2 && <span className="mc-b-shine" />}
      {rarityRank(b.rarity) >= 3 && <span className="mc-b-glitter" />}
      {veil && <span className="mc-banner-veil" />}
    </span>
  );
}

/** Ligne avec bannière : texte blanc lisible sur le fond. Sans bannière, rend seulement les enfants. */
export function BannerRow({
  bannerKey,
  className = '',
  children,
}: {
  bannerKey: string | null | undefined;
  className?: string;
  children: ReactNode;
}) {
  const has = !!findBanner(bannerKey);
  return (
    <div className={`${has ? 'relative isolate overflow-hidden rounded-xl text-white' : ''} ${className}`}>
      {has && <BannerBackdrop bannerKey={bannerKey} />}
      {children}
    </div>
  );
}
