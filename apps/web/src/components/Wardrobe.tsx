import {
  ACHIEVEMENTS,
  NAME_EFFECTS,
  RARITY_LABEL,
  TITLES,
  rewardOf,
  type AccountAchievements,
  type AchievementDef,
  type EquippedCosmetics,
  type NameCosmetic,
} from '@musicover/shared';
import { useEffect, useState } from 'react';
import { accountApi } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { StyledName, TitleTag } from './PlayerName.js';
import { Card, Notice } from './ui.js';

const dateFr = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

/** Succès qui débloque un cosmétique donné. */
const sourceOf = (c: NameCosmetic): AchievementDef | undefined =>
  ACHIEVEMENTS.find((a) => a.reward.kind === c.kind && a.reward.key === c.key);

interface Props {
  nickname: string;
  /** Onglet du compte : la garde-robe ou la liste des succès (pages plus courtes). */
  view: 'wardrobe' | 'achievements';
  /** Profil d'un ami : succès en lecture seule, chargés autrement. */
  source?: () => Promise<AccountAchievements>;
  /** Appelé après un changement d'équipement (rafraîchit l'en-tête du compte). */
  onEquipped?: () => void;
  /** Profil d'un ami : intitulés à la troisième personne. */
  friend?: boolean;
}

/**
 * Garde-robe et succès (demande de Tim, 01/12/2026) : le joueur équipe au plus un titre et un
 * effet de pseudo parmi ceux qu'il a débloqués ; les autres joueurs les voient en partie.
 */
export function Wardrobe({ nickname, onEquipped, view, friend, source = accountApi.achievements }: Props) {
  const [data, setData] = useState<AccountAchievements | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [kind, setKind] = useState<'title' | 'nameEffect'>('title');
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

  // Lien « Ouvrir ma garde-robe » (fin de partie) : défile jusqu'à la section une fois chargée.
  useEffect(() => {
    if (data && window.location.hash === '#garde-robe')
      document.getElementById('garde-robe')?.scrollIntoView({ block: 'start' });
  }, [data !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <Notice>Chargement de la garde-robe…</Notice>;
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
  const isOwned = (c: NameCosmetic) => {
    const src = sourceOf(c);
    return !!src && unlocked.has(src.key);
  };
  const progress = new Map(data.achievements.map((a) => [a.key, a]));
  const { equipped } = data;

  async function equip(next: EquippedCosmetics) {
    if (!data || saving) return;
    const previous = data.equipped;
    setData({ ...data, equipped: next });
    setSaving(true);
    setError(null);
    try {
      await accountApi.equip(next);
      onEquipped?.();
    } catch (err) {
      setData((d) => (d ? { ...d, equipped: previous } : d));
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const option = (c: NameCosmetic) => {
    const owned = isOwned(c);
    const active = c.kind === 'title' ? equipped.title === c.key : equipped.nameEffect === c.key;
    const src = sourceOf(c);
    return (
      <li key={c.key}>
        <button
          type="button"
          disabled={!owned || saving}
          aria-pressed={active}
          onClick={() =>
            equip(
              c.kind === 'title'
                ? { ...equipped, title: active ? null : c.key }
                : { ...equipped, nameEffect: active ? null : c.key },
            )
          }
          className={`flex min-h-14 w-full flex-col items-start justify-center gap-1 rounded-xl border px-3 py-2 text-left transition ${
            active ? 'border-accent bg-accent/15' : 'border-line'
          } ${owned ? 'hover:bg-bg' : 'opacity-55'}`}
        >
          <span className="flex w-full items-center justify-between gap-2">
            {c.kind === 'title' ? (
              <TitleTag titleKey={c.key} size="sm" />
            ) : (
              <span className="truncate text-base">
                {owned ? <StyledName nickname={nickname} effect={c.key} /> : nickname}
              </span>
            )}
            <span className="shrink-0 text-xs text-muted">
              {active ? 'Équipé' : owned ? RARITY_LABEL[c.rarity] : 'Verrouillé'}
            </span>
          </span>
          <span className="text-xs text-muted">
            {c.kind === 'nameEffect' && `${c.label} · `}
            {owned
              ? c.kind === 'nameEffect'
                ? c.description
                : `Succès « ${src?.name} »`
              : `À débloquer : ${src?.description ?? '?'}`}
          </span>
        </button>
      </li>
    );
  };

  const doneCount = unlocked.size;
  const segment = (active: boolean) =>
    `min-h-10 rounded-lg text-sm font-medium transition ${active ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`;
  const shown = ACHIEVEMENTS.filter((a) => (filter === 'done') === !!progress.get(a.key)?.unlockedAt);

  return (
    <>
      {view === 'wardrobe' && (
        <Card className="flex flex-col gap-4 lg:col-span-2">
          <div id="garde-robe" className="flex flex-col gap-1">
            <h2 className="text-sm font-medium">Ma garde-robe</h2>
            <p className="text-xs text-muted">Ton style en partie, visible par tous les joueurs.</p>
          </div>
          <div
            className="flex min-h-16 flex-wrap items-center justify-center gap-2 rounded-xl bg-bg px-3 py-3"
            aria-label="Aperçu"
          >
            <span className="text-xl">
              <StyledName nickname={nickname} effect={equipped.nameEffect} />
            </span>
            <TitleTag titleKey={equipped.title} size="sm" />
          </div>
          {error && <Notice tone="error">{error}</Notice>}

          <div
            className="grid grid-cols-2 gap-1 rounded-xl border border-line p-1"
            role="group"
            aria-label="Type de cosmétique"
          >
            <button
              type="button"
              aria-pressed={kind === 'title'}
              className={segment(kind === 'title')}
              onClick={() => setKind('title')}
            >
              Titres
            </button>
            <button
              type="button"
              aria-pressed={kind === 'nameEffect'}
              className={segment(kind === 'nameEffect')}
              onClick={() => setKind('nameEffect')}
            >
              Effets de pseudo
            </button>
          </div>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {(kind === 'title' ? TITLES : NAME_EFFECTS).map(option)}
          </ul>
          <p className="text-xs text-muted">Touche un cosmétique équipé pour le retirer.</p>
        </Card>
      )}

      {view === 'achievements' && (
        <Card className="flex flex-col gap-3 lg:col-span-2">
          <h2 className="flex items-center justify-between text-sm font-medium">
            <span>{friend ? 'Succès' : 'Mes succès'}</span>
            <span className="tabular-nums text-muted">
              {doneCount} / {ACHIEVEMENTS.length}
            </span>
          </h2>
          <div
            className="grid grid-cols-2 gap-1 rounded-xl border border-line p-1"
            role="group"
            aria-label="Filtrer les succès"
          >
            <button
              type="button"
              aria-pressed={filter === 'todo'}
              className={segment(filter === 'todo')}
              onClick={() => setFilter('todo')}
            >
              À débloquer ({ACHIEVEMENTS.length - doneCount})
            </button>
            <button
              type="button"
              aria-pressed={filter === 'done'}
              className={segment(filter === 'done')}
              onClick={() => setFilter('done')}
            >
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
          <ul className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
            {shown.map((a) => {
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
                    {a.description} · récompense : {reward?.kind === 'title' ? 'titre' : 'effet'} « {reward?.label} » (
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
                      <span
                        className="block h-full rounded-full bg-accent"
                        style={{ width: `${Math.round(ratio * 100)}%` }}
                      />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {!friend && (
            <p className="text-xs text-muted">
              Ils se débloquent en fin de partie, quand tu joues connecté. Ils restent acquis pour toujours.
            </p>
          )}
        </Card>
      )}
    </>
  );
}
