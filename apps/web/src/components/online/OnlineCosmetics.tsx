import { findPodium } from '@musicover/shared';
import { Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { accountApi } from '../../lib/account.js';
import { Confetti } from '../game/Confetti.js';
import { NewAchievements } from '../NewAchievements.js';

// Animations de podium (canvas) : chargées seulement si un champion en a une.
import { preload, safeLazy } from '../../lib/safeLazy.js';

const loadPodium = () => import('../cosmetics/PodiumEffect.js');
const PodiumEffect = safeLazy(loadPodium);
if (typeof window !== 'undefined') setTimeout(() => preload(loadPodium), 4000);
/** Au plus deux animations simultanées (ex aequo), pour rester fluide. */
const MAX_EFFECTS = 2;

/**
 * Fin de partie en ligne : l'animation de podium équipée par le(s) champion(s) est jouée pour
 * toute la salle (comme entre amis). Sans animation équipée : confettis pour le gagnant seulement.
 */
export function OnlineWinnerEffect({ podiums, fallback }: { podiums: ReadonlyArray<string | null>; fallback: boolean }) {
  const effects = [...new Set(podiums.filter((k): k is string => !!findPodium(k)))].slice(0, MAX_EFFECTS);
  if (effects.length === 0) return fallback ? <Confetti /> : null;
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-40" aria-hidden>
      <Suspense fallback={fallback ? <Confetti /> : null}>
        {effects.map((k) => (
          <PodiumEffect key={k} podiumKey={k} durationMs={6000} />
        ))}
      </Suspense>
    </div>,
    document.body,
  );
}

/** Fenêtre de temps où un succès compte comme « débloqué par cette partie » (salle d'attente comprise). */
const RECENT_MS = 10 * 60_000;

/**
 * Succès débloqués par la partie en ligne qui vient de finir. Le serveur les vérifie à la fin de
 * la partie ; l'écran les relit par l'API des succès (qui rattrape aussi un éventuel retard).
 */
export function OnlineNewAchievements() {
  const [keys, setKeys] = useState<string[]>([]);
  useEffect(() => {
    const since = Date.now() - RECENT_MS;
    let alive = true;
    const timer = setTimeout(() => {
      accountApi
        .achievements()
        .then((a) => {
          if (!alive) return;
          setKeys(a.achievements.filter((x) => x.unlockedAt && new Date(x.unlockedAt).getTime() >= since).map((x) => x.key));
        })
        .catch(() => undefined);
    }, 800);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  return <NewAchievements keys={keys} />;
}
