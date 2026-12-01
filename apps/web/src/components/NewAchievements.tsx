import { RARITY_LABEL, findAchievement, rewardOf } from '@musicover/shared';
import { Link } from 'react-router';
import { TitleTag } from './PlayerName.js';

/**
 * Fin de partie : succès débloqués par cette partie (compte Google uniquement, visible du seul
 * joueur concerné). Les récompenses s'équipent dans la garde-robe de la page « Mon compte ».
 */
export function NewAchievements({ keys }: { keys: readonly string[] }) {
  const defs = keys.map(findAchievement).filter((d) => d !== null);
  if (defs.length === 0) return null;
  return (
    <section className="mc-pop flex flex-col gap-2 rounded-2xl border border-amber-400/50 bg-amber-400/10 p-4" aria-live="polite">
      <h2 className="text-sm font-semibold">
        🏅 {defs.length > 1 ? `${defs.length} succès débloqués !` : 'Succès débloqué !'}
      </h2>
      <ul className="flex flex-col gap-2">
        {defs.map((d) => {
          const reward = rewardOf(d);
          return (
            <li key={d.key} className="flex flex-col gap-0.5 text-sm">
              <span className="font-medium">{d.name}</span>
              <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                {reward?.kind === 'title' ? (
                  <>
                    Nouveau titre <TitleTag titleKey={reward.key} />
                  </>
                ) : (
                  <>
                    Nouvel effet de pseudo « {reward?.label} »{reward ? ` (${RARITY_LABEL[reward.rarity].toLowerCase()})` : ''}
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <Link to="/compte?onglet=succes#garde-robe" className="text-sm text-accent underline">
        Ouvrir ma garde-robe
      </Link>
    </section>
  );
}
