import type { AccountStats, StatKey } from '@musicover/shared';
import { useEffect, useState } from 'react';
import { accountApi } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { Artwork } from './Artwork.js';
import { TrophyIcon } from './game/icons.js';
import { Card, Notice } from './ui.js';

const AWARD_LABEL: Record<StatKey, string> = {
  detective: 'Meilleur détective',
  camouflage: 'Maître du camouflage',
  ear: 'Oreille musicale',
  popular: 'Le plus populaire',
  collector: 'Collectionneur',
};

const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)} %`);
const dateFr = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
const rankLabel = (rank: number) => (rank === 1 ? '1er' : `${rank}e`);

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl border border-line p-3">
      <span className="text-xs text-muted">{label}</span>
      <span className="text-xl font-semibold tabular-nums">{value}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

/** Statistiques de toutes les parties terminées du compte (demande de Tim, 01/12/2026). */
/** `source` : par défaut les stats du compte connecté ; sinon celles d'un ami (profil d'ami). */
export function AccountStatsPanel({
  source = accountApi.stats,
  friend,
}: { source?: () => Promise<AccountStats>; friend?: string } = {}) {
  const heading = friend ? 'Statistiques' : 'Mes statistiques';
  const [stats, setStats] = useState<AccountStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setStats(await source());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <Notice>Chargement des statistiques…</Notice>;
  if (error || !stats) {
    return (
      <Notice tone="error">
        {error ?? 'Statistiques indisponibles.'}{' '}
        <button type="button" className="underline" onClick={() => void load()}>
          Réessayer
        </button>
      </Notice>
    );
  }

  if (stats.gamesPlayed === 0) {
    return (
      <Card className="flex flex-col gap-2 text-sm">
        <h2 className="font-medium">{heading}</h2>
        <p className="text-muted">
          {friend
            ? `${friend} n’a pas encore terminé de partie.`
            : 'Aucune partie terminée pour l’instant. Rejoins une ROOM en étant connecté : à la fin de chaque partie, tes résultats s’ajoutent ici.'}
        </p>
      </Card>
    );
  }

  const awards = (Object.keys(AWARD_LABEL) as StatKey[]).filter((k) => stats.awards[k] > 0);

  // Ordinateur : les blocs se répartissent sur deux colonnes (chiffres sur toute la largeur).
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card className="flex flex-col gap-3 lg:col-span-2">
        <h2 className="text-sm font-medium">{heading}</h2>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5">
          <Tile
            label="Parties jouées"
            value={String(stats.gamesPlayed)}
            hint={stats.hostedGames ? `dont ${stats.hostedGames} en MDJ` : undefined}
          />
          <Tile label="Parties gagnées" value={String(stats.gamesWon)} hint={`${pct(stats.winRate)} de victoires`} />
          <Tile
            label="Bonnes réponses"
            value={pct(stats.accuracy)}
            hint={`${stats.correctGuesses} sur ${stats.guessOpportunities}`}
          />
          <Tile label="Camouflage" value={pct(stats.camouflageRate)} hint="des votes ne t’ont pas démasqué" />
          <Tile
            label="Musiques différentes"
            value={String(stats.distinctSongs)}
            hint={`${stats.songsBrought} apportées · ${stats.distinctArtists} artistes`}
          />
          <Tile
            label="Meilleur score"
            value={stats.bestScore === null ? '—' : `${stats.bestScore} pts`}
            hint={`${stats.totalScore} pts au total`}
          />
          <Tile
            label="Podiums"
            value={String(stats.podiums)}
            hint={
              stats.averageRank === null
                ? undefined
                : `rang moyen ${stats.averageRank.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}`
            }
          />
          <Tile
            label="Série de victoires"
            value={String(stats.currentWinStreak)}
            hint={`record : ${stats.bestWinStreak}`}
          />
        </div>
        <p className="text-xs text-muted">
          Depuis le {dateFr(stats.firstPlayedAt!)} · plus grande partie : {stats.biggestGame} joueurs
        </p>
      </Card>

      {awards.length > 0 && (
        <Card className="flex flex-col gap-2">
          <h2 className="text-sm font-medium">Mes titres de fin de partie</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {awards.map((k) => (
              <li key={k} className="flex justify-between">
                <span>{AWARD_LABEL[k]}</span>
                <span className="tabular-nums text-muted">× {stats.awards[k]}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Mes goûts</h2>
        {stats.topArtists.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted">Artistes favoris</span>
            <ol className="flex flex-col gap-1 text-sm">
              {stats.topArtists.map((a, i) => (
                <li key={a.name} className="flex justify-between gap-2">
                  <span className="truncate">
                    {i + 1}. {a.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted">
                    {a.count} morceau{a.count > 1 ? 'x' : ''}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {stats.topSongs.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-xs text-muted">Morceaux les plus apportés</span>
            <ul className="flex flex-col gap-2">
              {stats.topSongs.map((s) => (
                <li key={s.catalogId} className="flex items-center gap-3">
                  <Artwork url={s.artworkUrl} seed={s.catalogId} size={40} alt={`Pochette de ${s.title}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{s.title}</span>
                    <span className="block truncate text-xs text-muted">{s.artistName}</span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">× {s.count}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {stats.bestHiddenSong && (
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted">Ta meilleure planque</span>
            <div className="flex items-center gap-3">
              <Artwork
                url={stats.bestHiddenSong.artworkUrl}
                seed={stats.bestHiddenSong.title}
                size={40}
                alt={`Pochette de ${stats.bestHiddenSong.title}`}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{stats.bestHiddenSong.title}</span>
                <span className="block truncate text-xs text-muted">
                  {stats.bestHiddenSong.artistName} · démasqué {stats.bestHiddenSong.foundCount} fois sur{' '}
                  {stats.bestHiddenSong.voterCount} votes
                </span>
              </span>
            </div>
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Dernières parties</h2>
        <ul className="flex flex-col divide-y divide-line text-sm">
          {stats.recentGames.map((g) => (
            <li key={g.finishedAt} className="flex items-center justify-between gap-2 py-2">
              <span>
                <span className="block">{dateFr(g.finishedAt)}</span>
                <span className="block text-xs text-muted">
                  {g.playerCount} joueurs · {g.mode === 'ADULT' ? '+18' : 'Basique'} · {g.correctGuesses}/
                  {g.guessOpportunities} bonnes réponses
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className={`block font-medium ${g.won ? 'text-success' : ''}`}>
                  {g.won ? <TrophyIcon width={14} height={14} className="mr-1 inline text-[#facc15]" /> : null}
                  {rankLabel(g.rank)}
                </span>
                <span className="block text-xs tabular-nums text-muted">{g.score} pts</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
