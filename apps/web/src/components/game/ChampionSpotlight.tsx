import { findPodium, type LeaderboardEntry, type PublicPlayer } from '@musicover/shared';
import { Suspense } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '../Avatar.js';
import { CrownIcon, DrumIcon } from './icons.js';
import { Confetti } from './Confetti.js';
import { ErrorBoundary } from '../ErrorBoundary.js';
import { StyledName, TitleTag } from '../PlayerName.js';

// Animations de podium (boutique) : chargées seulement si un champion en a une.
import { preload, safeLazy } from '../../lib/safeLazy.js';

const loadPodium = () => import('../cosmetics/PodiumEffect.js');
// Repli si le fichier ne charge pas (site mis à jour pendant la partie) : confettis, jamais d'écran noir.
const PodiumEffect = safeLazy(loadPodium, () => <Confetti count={320} durationMs={5000} />);
// Chargé tôt, avant la fin de la partie (et avant une éventuelle mise à jour du site).
if (typeof window !== 'undefined') setTimeout(() => preload(loadPodium), 4000);
/** Au plus deux animations de podium simultanées (ex aequo), pour rester fluide. */
const MAX_PODIUM_EFFECTS = 2;

interface Props {
  champions: LeaderboardEntry[];
  players: PublicPlayer[];
  /** Roulement de tambour (projecteur qui balaie) avant la révélation. */
  suspense: boolean;
  main: boolean;
}

/**
 * Plein écran : salle plongée dans le noir, projecteur qui balaie, puis champion(s) en très grand,
 * halo doré, couronne qui tombe et salve de confettis. Tous les ex aequo sont à l'honneur.
 */
export function ChampionSpotlight({ champions, players, suspense, main }: Props) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const many = champions.length > 1;
  // Animations équipées par les champions (sans doublon), sinon les confettis habituels.
  const effects = [
    ...new Set(champions.map((c) => byId.get(c.playerId)?.podium).filter((k): k is string => !!findPodium(k))),
  ].slice(0, MAX_PODIUM_EFFECTS);
  const px = main
    ? Math.round(Math.min(window.innerHeight * (many ? 0.3 : 0.44), window.innerWidth * (many ? 0.22 : 0.34)))
    : Math.round(window.innerWidth * (many ? 0.34 : 0.58));

  // Portail vers <body> : plein écran garanti, quel que soit le conteneur animé parent.
  return createPortal(
    <div
      className="mc-fade-in fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden text-white"
      style={{ background: 'linear-gradient(180deg, #2a1245 0%, #160a26 45%, #000 100%)' }}
      role="dialog"
      aria-label="Champion"
    >
      {suspense ? (
        <>
          <div
            aria-hidden
            className="mc-spot-sweep absolute top-[-20%] left-1/2 -ml-[15vw] h-[140%] w-[30vw] origin-top"
            style={{ background: 'linear-gradient(180deg, rgba(255,240,200,0.35), rgba(255,240,200,0) 85%)', filter: 'blur(8px)' }}
          />
          <p className={`mc-pulse-soft relative font-semibold ${main ? 'text-5xl' : 'text-3xl'}`}>Et le champion est…</p>
          <span className="mc-drumroll relative mt-6" aria-hidden>
            <DrumIcon width={main ? 110 : 72} height={main ? 110 : 72} />
          </span>
        </>
      ) : (
        <>
          {effects.length === 0 ? (
            <Confetti count={320} durationMs={5000} />
          ) : (
            <ErrorBoundary fallback={<Confetti count={320} durationMs={5000} />}>
              <Suspense fallback={<Confetti count={320} durationMs={5000} />}>
                {effects.map((k) => (
                  <PodiumEffect key={k} podiumKey={k} durationMs={5500} />
                ))}
              </Suspense>
            </ErrorBoundary>
          )}
          <div
            aria-hidden
            className="absolute inset-0"
            style={{ background: 'radial-gradient(circle at 50% 45%, rgba(255,230,160,0.28) 0%, rgba(0,0,0,0) 45%)' }}
          />
          <div className={`relative flex flex-wrap items-end justify-center ${main ? 'gap-12' : 'gap-6'}`}>
            {champions.map((e) => {
              const p = byId.get(e.playerId);
              if (!p) return null;
              return (
                <div key={e.playerId} className="mc-zoom-in flex flex-col items-center gap-4">
                  <div className="relative">
                    <span className="mc-crown-drop absolute top-0 left-1/2 z-10 leading-none" aria-hidden>
                      <CrownIcon width={Math.round(px * 0.36)} height={Math.round(px * 0.36)} />
                    </span>
                    <div className="mc-halo rounded-full">
                      <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={px} frame={p.frame} />
                    </div>
                  </div>
                  <p className={`font-bold ${main ? 'text-6xl' : 'text-3xl'}`}>
                    <StyledName nickname={p.nickname} effect={p.nameEffect} vip={p.vip} />
                  </p>
                  <TitleTag titleKey={p.title} size={main ? 'lg' : 'sm'} />
                  <p className={`text-amber-300 tabular-nums ${main ? 'text-3xl' : 'text-xl'}`}>{e.score} points</p>
                </div>
              );
            })}
          </div>
          <p className={`relative mt-6 font-semibold tracking-wide text-amber-200 ${main ? 'text-4xl' : 'text-2xl'}`}>
            {many ? 'Champions ex aequo !' : 'Champion !'}
          </p>
        </>
      )}
    </div>,
    document.body,
  );
}
