import {
  ACHIEVEMENTS,
  ACHIEVEMENT_MODE_LABEL,
  KIND_LABEL,
  RARITY_LABEL,
  rewardOf,
  type AccountAchievements,
  type AchievementMode,
} from '@musicover/shared';
import { useEffect, useState } from 'react';
import { accountApi } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { Card, Notice } from './ui.js';

const dateFr = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

interface Props {
  nickname: string;
  /** Seule vue restante : la garde-robe est devenue la boutique (cosmetics/StyleShop.tsx). */
  view: 'achievements';
  /** Profil d'un ami : succès en lecture seule, chargés autrement. */
  source?: () => Promise<AccountAchievements>;
  /** Profil d'un ami : intitulés à la troisième personne. */
  friend?: boolean;
}

/**
 * Liste des succès (demande de Tim, 01/12/2026), avec leur progression et leur récompense.
 * Les cosmétiques s'équipent et s'achètent dans la boutique (cosmetics/StyleShop.tsx).
 */
export function Wardrobe({ view, friend, source = accountApi.achievements }: Props) {
  const [data, setData] = useState<AccountAchievements | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'todo' | 'done'>('todo');

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setData(await source());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <Notice>Chargement des succès…</Notice>;
  if (error && !data) {
    return (
      <Notice tone="error">
        {error}{' '}
        <button type="button" className="underline" onClick={() => void load()}>
          Réessayer
        </button>
      </Notice>
    );
  }
  if (!data) return null;

  const unlocked = new Set(data.achievements.filter((a) => a.unlockedAt).map((a) => a.key));
  const progress = new Map(data.achievements.map((a) => [a.key, a]));

  const doneCount = unlocked.size;
  const segment = (active: boolean) =>
    `min-h-10 rounded-lg text-sm font-medium transition ${active ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`;
  const shown = ACHIEVEMENTS.filter((a) => (filter === 'done') === !!progress.get(a.key)?.unlockedAt);

  return (
    <>
      {view === 'achievements' && (
        <Card className="flex flex-col gap-3 lg:col-span-2">
          <h2 className="flex items-center justify-between text-sm font-medium">
            <span>{friend ? 'Succès' : 'Mes succès'}</span>
            <span className="tabular-nums text-muted">
              {doneCount} / {ACHIEVEMENTS.length}
            </span>
          </h2>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line p-1" role="group" aria-label="Filtrer les succès">
            <button type="button" aria-pressed={filter === 'todo'} className={segment(filter === 'todo')} onClick={() => setFilter('todo')}>
              À débloquer ({ACHIEVEMENTS.length - doneCount})
            </button>
            <button type="button" aria-pressed={filter === 'done'} className={segment(filter === 'done')} onClick={() => setFilter('done')}>
              Débloqués ({doneCount})
            </button>
          </div>
          {shown.length === 0 && (
            <p className="py-4 text-center text-sm text-muted">
              {filter === 'done'
                ? friend
                  ? 'Aucun succès débloqué pour l’instant.'
                  : 'Joue une partie connecté pour débloquer ton premier succès.'
                : 'Tout est débloqué. Respect.'}
            </p>
          )}
          {(['friends', 'online'] as AchievementMode[]).map((mode) => {
            const group = shown.filter((a) => a.mode === mode);
            if (group.length === 0) return null;
            return (
              <section key={mode} className="flex flex-col gap-3" aria-label={ACHIEVEMENT_MODE_LABEL[mode]}>
                <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
                  {ACHIEVEMENT_MODE_LABEL[mode]} ({group.length})
                </h3>
                <ul className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
                  {group.map((a) => {
                    const p = progress.get(a.key);
                    const reward = rewardOf(a);
                    const done = !!p?.unlockedAt;
                    const ratio = p ? p.current / p.target : 0;
                    return (
                      <li key={a.key} className={`flex flex-col gap-1 ${done ? '' : 'opacity-70'}`}>
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-medium">{a.name}</span>
                          <span className="shrink-0 text-xs tabular-nums text-muted">
                            {done ? dateFr(p!.unlockedAt!) : `${p?.current ?? 0} / ${a.target}`}
                          </span>
                        </span>
                        <span className="text-xs text-muted">
                          {a.description} · récompense : {reward ? KIND_LABEL[reward.kind].one.toLowerCase() : ''} « {reward?.label} » (
                          {reward ? RARITY_LABEL[reward.rarity].toLowerCase() : ''})
                        </span>
                        {!done && a.target > 1 && (
                          <span
                            className="h-1.5 overflow-hidden rounded-full bg-line"
                            role="progressbar"
                            aria-label={`Progression : ${a.name}`}
                            aria-valuemin={0}
                            aria-valuemax={a.target}
                            aria-valuenow={p?.current ?? 0}
                          >
                            <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(ratio * 100)}%` }} />
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {!friend && (
            <p className="text-xs text-muted">
              Ils se débloquent en fin de partie, entre amis ou en ligne, quand tu joues connecté. Ils restent acquis pour toujours.
            </p>
          )}
        </Card>
      )}
    </>
  );
}
