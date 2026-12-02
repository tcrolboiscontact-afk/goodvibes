import { findCardFrame, rarityRank } from '@musicover/shared';
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { useInView } from '../../lib/inView.js';
import { colorVars } from './Banner.js';

const conic = (colors: readonly string[] | undefined) =>
  `conic-gradient(from 0deg, ${(colors && colors.length >= 2 ? colors : ['#a78bfa', '#38bdf8', '#a78bfa']).join(', ')})`;

/**
 * Cadre de carte équipé (mode en ligne, 02/12/2026), posé autour d'une TrackCard.
 * `animated` : seulement pour une carte mise en avant (gagnée, révélée, agrandie). Dans une grille,
 * le cadre reste statique pour ne jamais ralentir la page. Hors écran : animations en pause.
 */
export function CardFrame({
  frameKey,
  animated = false,
  size = 'md',
  className = '',
  children,
}: {
  frameKey: string | null | undefined;
  animated?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  children: ReactNode;
}) {
  const f = findCardFrame(frameKey);
  const [ref, visible] = useInView<HTMLDivElement>();
  if (!f) return <>{children}</>;
  const rank = rarityRank(f.rarity);
  const spins = f.preset === 'holo' || f.preset === 'legend' || f.preset === 'cosmic';
  const style = { ...colorVars(f.colors), '--cf-conic': conic(f.colors) } as CSSProperties;
  return (
    <div
      ref={ref}
      data-paused={visible ? undefined : ''}
      className={`gv-cf gv-cf-${f.preset} gv-cf-${size} ${animated ? 'gv-cf-anim' : ''} ${size === 'sm' ? 'w-full' : 'w-fit max-w-full'} ${className}`}
      style={style}
    >
      <span className="gv-cf-ring" aria-hidden>
        {spins && <span className="gv-cf-spin" />}
        {f.preset === 'aurora' && (
          <>
            <span className="gv-cf-veil gv-cf-veil-1" />
            <span className="gv-cf-veil gv-cf-veil-2" />
            <span className="gv-cf-veil gv-cf-veil-3" />
          </>
        )}
        {f.preset === 'cosmic' && <span className="gv-cf-stars" />}
      </span>
      {f.preset === 'neon' && <span className="gv-cf-glow" aria-hidden />}
      {children}
      {animated && (rank >= 2 || f.preset === 'foil' || f.preset === 'flames') && (
        <span className="gv-cf-fx" aria-hidden>
          {(rank >= 2 || f.preset === 'foil') && <span className="gv-cf-sweep" />}
          {f.preset === 'flames' && (
            <>
              <span className="gv-cf-heat" />
              {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <span key={i} className="gv-cf-ember" style={{ '--i': i } as CSSProperties} />
              ))}
            </>
          )}
        </span>
      )}
      {animated && rank >= 3 && (
        <span className="gv-cf-sparkles" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="gv-cf-glint" />
          ))}
        </span>
      )}
      {animated && f.preset === 'cosmic' && (
        <span className="gv-cf-orbit" aria-hidden>
          {[0, 1, 2].map((i) => (
            <i key={i} style={{ '--i': i } as CSSProperties} />
          ))}
        </span>
      )}
    </div>
  );
}

/** Cadre de carte équipé par le joueur connecté, fourni une fois par page (pas une requête par carte). */
export const MyCardFrameContext = createContext<string | null>(null);

/** Cadre de carte du joueur connecté (sa collection). */
export function OwnCardFrame(props: Omit<Parameters<typeof CardFrame>[0], 'frameKey'>) {
  return <CardFrame frameKey={useContext(MyCardFrameContext)} {...props} />;
}
