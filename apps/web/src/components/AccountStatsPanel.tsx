import type { AccountStats, StatKey } from '@musicover/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { accountApi } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { useCoverMood } from '../lib/coverMood.js';
import { TrophyIcon } from './game/icons.js';
import { ArtistImage, Cover, artworkAt } from './stats/Cover.js';
import { Card, Notice } from './ui.js';

const AWARD_LABEL: Record<StatKey, string> = {
  detective: 'Meilleur détective',
  camouflage: 'Maître du camouflage',
  ear: 'Oreille musicale',
  popular: 'Le plus populaire',
  collector: 'Collectionneur',
};

const AWARD_COLOR: Record<StatKey, string> = {
  detective: '#38bdf8',
  camouflage: '#a78bfa',
  ear: '#f472b6',
  popular: '#facc15',
  collector: '#34d399',
};

/** Couleurs des places : or, argent, bronze, puis neutre. */
const RANK_COLOR = ['#facc15', '#cbd5e1', '#f59e0b', '#8b7dff', '#64748b'];

const VIEWS = [
  { id: 'musique', label: 'Musique' },
  { id: 'jeu', label: 'Jeu' },
  { id: 'parties', label: 'Parties' },
] as const;
type View = (typeof VIEWS)[number]['id'];

const pctNum = (r: number | null) => (r === null ? null : Math.round(r * 100));
const dateFr = (iso: string, year = true) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
const rankLabel = (rank: number) => (rank === 1 ? '1er' : `${rank}e`);
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-line pb-2">
      <h3 className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">{children}</h3>
      {aside && <span className="text-xs tabular-nums text-muted">{aside}</span>}
    </div>
  );
}

/** Jauge circulaire (taux en %). */
function Ring({ value, color, label, hint }: { value: number | null; color: string; label: string; hint: string }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <div className="relative h-20 w-20">
        <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90" aria-hidden>
          <circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" strokeWidth="7" className="text-line" />
          <circle
            cx="32"
            cy="32"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={`${(c * v) / 100} ${c}`}
            className="transition-[stroke-dasharray] duration-700"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums">
          {value === null ? '-' : `${value}%`}
        </span>
      </div>
      <span className="text-sm font-medium">{label}</span>
      <span className="text-xs text-muted">{hint}</span>
    </div>
  );
}

function Tile({ label, value, hint, color }: { label: string; value: string; hint?: string; color: string }) {
  return (
    <div className="relative flex flex-col gap-0.5 overflow-hidden rounded-xl border border-line bg-surface/60 p-3 pl-4">
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} aria-hidden />
      <span className="text-xs text-muted">{label}</span>
      <span className="text-xl font-semibold tabular-nums">{value}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

/** Bandeau : mosaïque des pochettes favorites et chiffres clés. */
function Hero({ stats, friend }: { stats: AccountStats; friend?: string }) {
  const covers = stats.topSongs.map((s) => s.artworkUrl).filter((u): u is string => !!u);
  const mood = useCoverMood(covers[0], stats.topSongs[0]?.catalogId);
  // Mosaïque dès 4 pochettes ; en dessous, une seule pochette floutée en fond.
  const tiles = covers.length >= 4 ? Array.from({ length: 10 }, (_, i) => covers[i % covers.length]!) : [];
  const numbers = [
    { value: String(stats.gamesPlayed), label: stats.gamesPlayed > 1 ? 'parties' : 'partie' },
    { value: String(stats.gamesWon), label: stats.gamesWon > 1 ? 'victoires' : 'victoire' },
    { value: String(stats.distinctSongs), label: stats.distinctSongs > 1 ? 'morceaux' : 'morceau' },
    { value: String(stats.distinctArtists), label: stats.distinctArtists > 1 ? 'artistes' : 'artiste' },
  ];
  return (
    <section
      className="relative isolate overflow-hidden rounded-2xl border border-line"
      style={{ background: mood ?? 'linear-gradient(120deg, #2e1065, #831843 55%, #0c4a6e)' }}
    >
      {tiles.length === 0 && covers[0] && (
        <img
          src={artworkAt(covers[0], 300)}
          alt=""
          aria-hidden
          className="absolute inset-0 -z-10 h-full w-full scale-125 object-cover opacity-60 blur-2xl"
        />
      )}
      {tiles.length > 0 && (
        <div className="absolute inset-0 -z-10 flex opacity-55" aria-hidden>
          {tiles.map((u, i) => (
            <img key={i} src={artworkAt(u, 300)} alt="" className="aspect-square h-full shrink-0 object-cover" />
          ))}
        </div>
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/55 to-black/10" aria-hidden />
      <div className="flex min-h-40 flex-col justify-end gap-3 p-4 text-white md:min-h-48 md:p-6">
        <p className="text-sm font-medium text-white/80">{friend ? `La bande-son de ${friend}` : 'Ta bande-son'}</p>
        <div className="grid grid-cols-4 gap-2">
          {numbers.map((n) => (
            <div key={n.label} className="flex flex-col">
              <span className="text-2xl font-bold tabular-nums md:text-4xl">{n.value}</span>
              <span className="text-xs text-white/75 md:text-sm">{n.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function MusicView({ stats, friend }: { stats: AccountStats; friend?: string }) {
  const [first, ...others] = stats.topArtists;
  const hidden = stats.bestHiddenSong;
  const hiddenMood = useCoverMood(hidden?.artworkUrl, hidden?.title);
  if (stats.songsBrought === 0) {
    return (
      <Card className="text-sm text-muted">
        {friend ? `${friend} n’a encore apporté aucun morceau.` : 'Aucun morceau apporté pour l’instant.'}
      </Card>
    );
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
      <section className="flex flex-col gap-3">
        <SectionTitle aside={plural(stats.songsBrought, 'apporté', 'apportés')}>Morceaux favoris</SectionTitle>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:gap-3">
          {stats.topSongs.map((s, i) => (
            <li
              key={s.catalogId}
              className={`mc-slide-up group flex min-w-0 flex-col gap-1.5 ${i >= 6 ? 'hidden sm:flex' : ''}`}
              style={{ animationDelay: `${i * 40}ms` }}
            >
              <div className="relative">
                <Cover
                  url={s.artworkUrl}
                  seed={s.catalogId}
                  alt={`Pochette de ${s.title}`}
                  className="shadow-lg ring-1 ring-white/10 transition group-hover:-translate-y-0.5"
                  initial={s.title.charAt(0).toUpperCase()}
                />
                {s.count > 1 && (
                  <span className="absolute right-1.5 bottom-1.5 rounded-full bg-black/75 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
                    x{s.count}
                  </span>
                )}
              </div>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{s.title}</span>
                <span className="block truncate text-xs text-muted">{s.artistName}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col gap-6">
        {first && (
          <section className="flex flex-col gap-3">
            <SectionTitle aside={plural(stats.distinctArtists, 'artiste', 'artistes')}>Artistes favoris</SectionTitle>
            <div className="flex items-center gap-4">
              <div className="mc-pop w-24 shrink-0 md:w-28">
                <ArtistImage name={first.name} imageUrl={first.imageUrl} artworkUrls={first.artworkUrls} px={300} />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-semibold text-[#facc15]">N°1</span>
                <p className="truncate text-xl font-semibold">{first.name}</p>
                <p className="text-sm text-muted">{plural(first.count, 'morceau apporté', 'morceaux apportés')}</p>
              </div>
            </div>
            {others.length > 0 && (
              <ol className="grid grid-cols-4 gap-3">
                {others.map((a, i) => (
                  <li
                    key={a.name}
                    className="mc-slide-up flex min-w-0 flex-col items-center gap-1 text-center"
                    style={{ animationDelay: `${(i + 1) * 60}ms` }}
                  >
                    <div className="w-full max-w-20">
                      <ArtistImage name={a.name} imageUrl={a.imageUrl} artworkUrls={a.artworkUrls} px={160} />
                    </div>
                    <span className="w-full truncate text-xs font-medium">{a.name}</span>
                    <span className="text-[11px] text-muted tabular-nums">x{a.count}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {hidden && (
          <section className="flex flex-col gap-3">
            <SectionTitle>Meilleure planque</SectionTitle>
            <div
              className="flex items-center gap-4 rounded-2xl border border-line p-3"
              style={{ background: hiddenMood ?? undefined }}
            >
              <div className="w-20 shrink-0">
                <Cover
                  url={hidden.artworkUrl}
                  seed={hidden.title}
                  alt={`Pochette de ${hidden.title}`}
                  className="shadow-lg"
                  initial={hidden.title.charAt(0).toUpperCase()}
                />
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold">{hidden.title}</p>
                <p className="truncate text-sm text-muted">{hidden.artistName}</p>
                <p className="mt-1 text-sm">
                  {hidden.foundCount === 0 ? (
                    <>
                      <span className="font-semibold">Personne</span> <span className="text-muted">ne l’a trouvé</span>
                    </>
                  ) : (
                    <>
                      <span className="text-muted">Trouvé par</span>{' '}
                      <span className="font-semibold tabular-nums">
                        {hidden.foundCount} sur {hidden.voterCount}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function RankHistogram({ histogram, total }: { histogram: number[]; total: number }) {
  const max = Math.max(1, ...histogram);
  return (
    <section className="flex flex-col gap-3">
      <SectionTitle aside={plural(total, 'partie', 'parties')}>Places</SectionTitle>
      <div className="flex h-36 items-end gap-2 md:gap-3">
        {histogram.map((n, i) => (
          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-xs font-semibold tabular-nums">{n > 0 ? n : ''}</span>
            <div
              className="mc-rise w-full rounded-t-md"
              style={{
                height: `${Math.max(n > 0 ? 6 : 2, (n / max) * 100)}%`,
                background: n > 0 ? RANK_COLOR[i] : 'var(--color-line)',
                animationDelay: `${i * 70}ms`,
              }}
              title={`${n} fois`}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-2 md:gap-3">
        {histogram.map((_, i) => (
          <span key={i} className="flex-1 text-center text-xs text-muted">
            {i === histogram.length - 1 ? `${i + 1}e+` : rankLabel(i + 1)}
          </span>
        ))}
      </div>
    </section>
  );
}

function GameView({ stats }: { stats: AccountStats }) {
  const awards = (Object.keys(AWARD_LABEL) as StatKey[]).filter((k) => stats.awards[k] > 0);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="flex flex-col gap-4">
        <SectionTitle>Taux</SectionTitle>
        <div className="grid grid-cols-3 gap-2">
          <Ring value={pctNum(stats.winRate)} color="#facc15" label="Victoires" hint={`${stats.gamesWon} sur ${stats.gamesPlayed}`} />
          <Ring
            value={pctNum(stats.accuracy)}
            color="#38bdf8"
            label="Bonnes réponses"
            hint={`${stats.correctGuesses} sur ${stats.guessOpportunities}`}
          />
          <Ring value={pctNum(stats.camouflageRate)} color="#f472b6" label="Camouflage" hint="votes évités" />
        </div>
      </section>

      <RankHistogram histogram={stats.rankHistogram} total={stats.gamesPlayed} />

      <section className="flex flex-col gap-3">
        <SectionTitle>Records</SectionTitle>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
          <Tile
            label="Meilleur score"
            value={stats.bestScore === null ? '-' : `${stats.bestScore} pts`}
            hint={`${stats.totalScore} pts au total`}
            color="#facc15"
          />
          <Tile
            label="Série de victoires"
            value={String(stats.currentWinStreak)}
            hint={`record ${stats.bestWinStreak}`}
            color="#fb7185"
          />
          <Tile
            label="Podiums"
            value={String(stats.podiums)}
            hint={
              stats.averageRank === null
                ? undefined
                : `place moyenne ${stats.averageRank.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}`
            }
            color="#f59e0b"
          />
          <Tile
            label="Parties en MDJ"
            value={String(stats.hostedGames)}
            hint={stats.biggestGame ? `record ${stats.biggestGame} joueurs` : undefined}
            color="#8b7dff"
          />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Titres de fin de partie</SectionTitle>
        {awards.length === 0 ? (
          <p className="text-sm text-muted">Aucun pour l’instant.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {awards.map((k) => (
              <li
                key={k}
                className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm"
                style={{ borderColor: `${AWARD_COLOR[k]}66`, background: `${AWARD_COLOR[k]}1f` }}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: AWARD_COLOR[k] }} aria-hidden />
                {AWARD_LABEL[k]}
                <span className="font-semibold tabular-nums">x{stats.awards[k]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function GamesView({ stats }: { stats: AccountStats }) {
  return (
    <section className="flex flex-col gap-3">
      <SectionTitle aside={stats.firstPlayedAt ? `depuis le ${dateFr(stats.firstPlayedAt)}` : undefined}>
        Dernières parties
      </SectionTitle>
      <ul className="grid gap-2 lg:grid-cols-2">
        {stats.recentGames.map((g, i) => {
          const color = RANK_COLOR[Math.min(g.rank, RANK_COLOR.length) - 1]!;
          return (
            <li
              key={`${g.finishedAt}-${i}`}
              className="mc-slide-up flex items-center gap-3 rounded-xl border border-line bg-surface/60 p-2.5"
              style={{ animationDelay: `${i * 30}ms` }}
            >
              <div className="relative h-12 w-16 shrink-0" aria-hidden>
                {(g.artworkUrls.length ? g.artworkUrls.slice(0, 3) : [null]).map((u, j) => (
                  <div
                    key={j}
                    className="absolute top-0 w-12 origin-bottom-left"
                    style={{ left: j * 7, zIndex: 3 - j, transform: `rotate(${j * 5}deg)` }}
                  >
                    <Cover url={u} seed={`${g.finishedAt}${j}`} alt="" px={100} className="shadow-md ring-1 ring-black/30" />
                  </div>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{dateFr(g.finishedAt, false)}</p>
                <p className="truncate text-xs text-muted">
                  {g.playerCount} joueurs · {g.mode === 'ADULT' ? '+18' : 'Basique'} · {g.correctGuesses}/
                  {g.guessOpportunities} trouvés
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5">
                <span
                  className="flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold"
                  style={{ background: `${color}26`, color: g.rank <= 3 ? color : undefined }}
                >
                  {g.won && <TrophyIcon width={14} height={14} />}
                  {rankLabel(g.rank)}
                </span>
                <span className="text-xs tabular-nums text-muted">{g.score} pts</span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Statistiques de toutes les parties terminées du compte (demande de Tim, 01/12/2026). */
/** `source` : par défaut les stats du compte connecté ; sinon celles d'un ami (profil d'ami). */
export function AccountStatsPanel({
  source = accountApi.stats,
  friend,
}: { source?: () => Promise<AccountStats>; friend?: string } = {}) {
  const [stats, setStats] = useState<AccountStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>('musique');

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
        <h2 className="font-medium">{friend ? 'Statistiques' : 'Mes statistiques'}</h2>
        <p className="text-muted">
          {friend
            ? `${friend} n’a pas encore terminé de partie.`
            : 'Aucune partie terminée pour l’instant. Joue connecté : tes résultats arrivent ici à la fin de chaque partie.'}
        </p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Hero stats={stats} friend={friend} />
      <div role="tablist" aria-label="Statistiques" className="flex gap-2">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            id={`stats-tab-${v.id}`}
            aria-selected={view === v.id}
            aria-controls={`stats-panel-${v.id}`}
            onClick={() => setView(v.id)}
            className={`min-h-10 rounded-full px-4 text-sm font-medium transition ${
              view === v.id ? 'bg-fg text-bg' : 'border border-line text-muted hover:text-fg'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`stats-panel-${view}`} aria-labelledby={`stats-tab-${view}`} key={view} className="mc-fade-in">
        {view === 'musique' && <MusicView stats={stats} friend={friend} />}
        {view === 'jeu' && <GameView stats={stats} />}
        {view === 'parties' && <GamesView stats={stats} />}
      </div>
    </div>
  );
}
