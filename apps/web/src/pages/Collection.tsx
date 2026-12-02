import {
  CARD_RARITIES,
  CARD_RARITY_DEFS,
  cardRarityRank,
  musicStyleLabel,
  normalizeText,
  type MusicStyleKey,
  type CardRarity,
  type CollectionDetail,
  type CollectionKind,
  type CollectionOverview,
  type CollectionSummary,
  type OwnedCard,
} from '@musicover/shared';
import { createContext, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { SiteHeader } from '../components/SiteHeader.js';
import { VipBadge } from '../components/PlayerName.js';
import { CurrencyIcon } from '../components/cosmetics/Currency.js';
import { SilhouetteCard, TrackCard } from '../components/online/TrackCard.js';
import { Card, Notice, Screen, Tabs } from '../components/ui.js';
import { useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { cardPreview, useCardPreview } from '../lib/cardPreview.js';
import { friendCardAudioUrl, onlineApi } from '../lib/online.js';
import { PauseIcon, PlayIcon, TrophyIcon } from '../components/game/icons.js';

const KIND_LABEL: Record<CollectionKind, string> = { theme: 'Thèmes', artist: 'Artistes', album: 'Albums', genre: 'Styles' };
const KIND_ONE: Record<CollectionKind, string> = { theme: 'Thème', artist: 'Artiste', album: 'Album', genre: 'Style musical' };

/** Recherche tolérante (accents, casse). */
const matches = (q: string, ...fields: Array<string | null | undefined>) => {
  const n = normalizeText(q);
  return !n || fields.some((f) => f && normalizeText(f).includes(n));
};

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="min-h-11 w-full rounded-full border border-line bg-surface px-4 text-sm outline-none focus:border-accent sm:max-w-xs"
    />
  );
}
const PAGE = 24;

/**
 * Collection d'un ami (demande de Tim, 02/12/2026) : mêmes vues, en lecture seule. Sans ami
 * dans le contexte, c'est sa propre collection.
 */
type Friend = { id: string; nickname: string };
const FriendCtx = createContext<Friend | null>(null);
const collectionPath = (friend: Friend | null, key: string) =>
  friend ? `/amis/${friend.id}/collection/${encodeURIComponent(key)}` : `/collection/${encodeURIComponent(key)}`;

/** Onglets « Cartes » et « Collections » d'un ami, pour son profil. */
export function FriendCollection({ friend }: { friend: Friend }) {
  const [data, setData] = useState<CollectionOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'cards' | 'collections'>('cards');
  useEffect(() => {
    onlineApi
      .friendCollection(friend.id)
      .then(setData)
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [friend.id]);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Notice>Chargement des cartes…</Notice>;
  return (
    <FriendCtx.Provider value={friend}>
      <div className="flex flex-col gap-4">
        <p className="text-muted">
          {data.cards.length} carte{data.cards.length > 1 ? 's' : ''} découverte{data.cards.length > 1 ? 's' : ''} sur {data.totalTracks}
        </p>
        <Tabs
          label={`Collection de ${friend.nickname}`}
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'cards', label: 'Ses cartes' },
            { id: 'collections', label: 'Collections' },
          ]}
        />
        {tab === 'cards' ? <CardsTab cards={data.cards} /> : <CollectionsTab collections={data.collections} />}
      </div>
    </FriendCtx.Provider>
  );
}

/**
 * Collection du mode en ligne (demande de Tim, 02/12/2026) : cartes gagnées et collections
 * générées automatiquement (artistes, albums, thèmes, genres), suivies en pourcentage.
 */
export function CollectionPage() {
  const { account, googleEnabled, loading } = useAccount();
  const [data, setData] = useState<CollectionOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'cards' | 'collections'>('cards');

  useEffect(() => {
    if (!account) return;
    onlineApi
      .collection()
      .then(setData)
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [account]);

  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight">Ma collection</h1>
          {data && (
            <p className="text-muted">
              {data.cards.length} carte{data.cards.length > 1 ? 's' : ''} découverte{data.cards.length > 1 ? 's' : ''} sur {data.totalTracks}
            </p>
          )}
        </div>
        <Link to="/en-ligne" className="rounded-full bg-fg px-4 py-2 font-medium text-bg">
          Jouer en ligne
        </Link>
      </header>
      {loading ? null : !account ? (
        <Card className="flex flex-col gap-3">
          <p>Connecte-toi pour voir ta collection.</p>
          <Link to="/connexion" className="font-medium text-accent underline">
            Se connecter
          </Link>
        </Card>
      ) : error ? (
        <Notice tone="error">{error}</Notice>
      ) : !data ? (
        <p className="text-muted">Chargement…</p>
      ) : (
        <>
          <Tabs
            label="Collection"
            active={tab}
            onChange={setTab}
            tabs={[
              { id: 'cards', label: 'Mes cartes' },
              { id: 'collections', label: 'Collections' },
            ]}
          />
          {tab === 'cards' ? <CardsTab cards={data.cards} /> : <CollectionsTab collections={data.collections} />}
        </>
      )}
    </Screen>
  );
}

function Chip({ active, onClick, children, color }: { active: boolean; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-9 rounded-full border px-3 text-sm font-medium transition ${active ? 'border-transparent bg-fg text-bg' : 'border-line text-muted hover:text-fg'}`}
      style={active && color ? { background: color, color: '#0b0b0e' } : undefined}
    >
      {children}
    </button>
  );
}

function CardsTab({ cards }: { cards: OwnedCard[] }) {
  const [rarity, setRarity] = useState<CardRarity | null>(null);
  const [style, setStyle] = useState<MusicStyleKey | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'recent' | 'rarity' | 'artist'>('recent');
  const [limit, setLimit] = useState(PAGE * 2);
  const [open, setOpen] = useState<OwnedCard | null>(null);
  const styles = useMemo(() => {
    const counts = new Map<MusicStyleKey, number>();
    for (const c of cards) counts.set(c.style, (counts.get(c.style) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [cards]);
  const shown = useMemo(() => {
    const list = cards.filter((c) => (!rarity || c.rarity === rarity) && (!style || c.style === style) && matches(query, c.title, c.artist, c.album));
    if (sort === 'rarity') return [...list].sort((a, b) => cardRarityRank(b.rarity) - cardRarityRank(a.rarity));
    if (sort === 'artist') return [...list].sort((a, b) => a.artist.localeCompare(b.artist, 'fr') || a.title.localeCompare(b.title, 'fr'));
    return list;
  }, [cards, rarity, style, query, sort]);

  const friend = useContext(FriendCtx);
  if (cards.length === 0 && friend) {
    return <Card className="py-10 text-center text-muted">{friend.nickname} n’a pas encore de carte.</Card>;
  }
  if (cards.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-3 py-10 text-center">
        <p className="text-lg font-semibold">Aucune carte pour l’instant</p>
        <p className="text-muted">Trouve des sons en ligne pour remplir ta collection.</p>
        <Link to="/en-ligne" className="rounded-full bg-fg px-5 py-2.5 font-medium text-bg">
          Jouer en ligne
        </Link>
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={query} onChange={setQuery} placeholder="Chercher un titre, un artiste…" />
        <select
          value={style ?? ''}
          onChange={(e) => setStyle((e.target.value || null) as MusicStyleKey | null)}
          aria-label="Style musical"
          className="min-h-11 rounded-full border border-line bg-surface px-4 text-sm"
        >
          <option value="">Tous les styles</option>
          {styles.map(([k, n]) => (
            <option key={k} value={k}>
              {musicStyleLabel(k)} ({n})
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          aria-label="Trier"
          className="min-h-11 rounded-full border border-line bg-surface px-4 text-sm"
        >
          <option value="recent">Plus récentes</option>
          <option value="rarity">Plus rares</option>
          <option value="artist">Par artiste (A à Z)</option>
        </select>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Rareté">
        <Chip active={!rarity} onClick={() => setRarity(null)}>
          Toutes
        </Chip>
        {CARD_RARITIES.map((r) => (
          <Chip key={r} active={rarity === r} onClick={() => setRarity(r)} color={CARD_RARITY_DEFS[r].color}>
            {CARD_RARITY_DEFS[r].label}
          </Chip>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="text-muted">Aucune carte ne correspond.</p>
      ) : (
        <div className="gv-grid">
          {shown.slice(0, limit).map((c) => (
            <button key={c.trackId} type="button" onClick={() => setOpen(c)} className="text-left">
              <TrackCard card={c} count={c.count} size="sm" />
            </button>
          ))}
        </div>
      )}
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit((l) => l + PAGE * 2)} className="self-center rounded-full border border-line px-5 py-2 hover:bg-surface">
          Voir plus
        </button>
      )}
      {open && <CardModal card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function CardModal({ card, onClose }: { card: OwnedCard; onClose: () => void }) {
  const friend = useContext(FriendCtx);
  const audioUrl = friend ? friendCardAudioUrl(friend.id, card.trackId) : undefined;
  const preview = useCardPreview();
  const mine = preview.trackId === card.trackId;
  const playing = mine && preview.status === 'playing';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    // Ouverture au toucher : l'extrait démarre tout de suite.
    cardPreview.toggle(card.trackId, audioUrl);
    return () => {
      window.removeEventListener('keydown', onKey);
      cardPreview.stop();
    };
  }, [card.trackId, audioUrl, onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={card.title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="flex flex-col items-center gap-4" onClick={(e) => e.stopPropagation()}>
        <TrackCard card={card} count={card.count} size="lg" animated reveal />
        <button
          type="button"
          onClick={() => cardPreview.toggle(card.trackId, audioUrl)}
          className="flex min-h-12 items-center gap-2 rounded-full px-6 font-semibold text-black shadow-lg"
          style={{ background: CARD_RARITY_DEFS[card.rarity].color }}
          aria-label={playing ? 'Mettre en pause' : 'Écouter l’extrait'}
        >
          {playing ? <PauseIcon className="size-5" /> : <PlayIcon className="size-5" />}
          {playing ? 'Pause' : mine && preview.status === 'loading' ? 'Chargement…' : 'Écouter l’extrait'}
        </button>
        {mine && preview.status === 'error' && <p className="text-sm text-white/80">Extrait indisponible pour le moment.</p>}
        {!friend && <VictoryButton trackId={card.trackId} />}
        <p className="text-sm text-white/70">Découverte le {new Date(card.firstFoundAt).toLocaleDateString('fr-FR')}</p>
        {card.appleMusicUrl && (
          <a href={card.appleMusicUrl} target="_blank" rel="noreferrer" className="text-sm text-white underline">
            Écouter sur Apple Music
          </a>
        )}
        <button type="button" onClick={onClose} className="rounded-full bg-white px-5 py-2 font-medium text-black">
          Fermer
        </button>
      </div>
    </div>
  );
}

/**
 * Musique de victoire (demande de Tim, 02/12/2026) : la carte jouée quand tu gagnes (podium en
 * ligne, champion entre amis). Le serveur revérifie que la carte est à toi.
 */
function VictoryButton({ trackId }: { trackId: string }) {
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    onlineApi
      .victoryTrack()
      .then((r) => setCurrent(r.victoryTrackId))
      .catch(() => setCurrent(null));
  }, []);
  const chosen = current === trackId;
  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      setCurrent((await onlineApi.setVictoryTrack(chosen ? null : trackId)).victoryTrackId);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  if (current === undefined) return null;
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        aria-pressed={chosen}
        className={`flex min-h-11 items-center gap-2 rounded-full border px-5 text-sm font-semibold ${chosen ? 'border-amber-300 bg-amber-300 text-black' : 'border-white/60 text-white hover:bg-white/10'}`}
      >
        <TrophyIcon className="size-4" />
        {chosen ? 'Ma musique de victoire' : 'Choisir comme musique de victoire'}
      </button>
      <p className="max-w-64 text-center text-xs text-white/70">
        {chosen ? 'Elle joue quand tu gagnes. Touche pour la retirer.' : 'Elle jouera quand tu gagnes une partie, en ligne ou entre amis.'}
      </p>
      {error && <p className="text-xs text-rose-300">{error}</p>}
    </div>
  );
}

/** Couleur stable tirée de la clé (collection sans pochette, ex. démonstration). */
function hueGradient(seed: string): string {
  let h = 0;
  for (const ch of seed) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 360;
  return `linear-gradient(135deg, hsl(${h} 70% 50%), hsl(${(h + 60) % 360} 70% 28%))`;
}

/** Pochettes de la collection en mosaïque (ou photo de l'artiste). */
function CollectionArt({ c, size }: { c: CollectionSummary; size: 'tile' | 'hero' }) {
  const urls = c.coverUrls;
  const round = c.kind === 'artist' && !!c.artistPictureUrl;
  const cls = size === 'hero' ? 'size-32 md:size-40' : 'size-20';
  return (
    <span className={`gv-coll-art ${cls} ${round ? 'rounded-full' : 'rounded-2xl'}`} data-kind={c.kind}>
      {round ? (
        <img src={c.artistPictureUrl!} alt="" loading="lazy" />
      ) : urls.length >= 4 ? (
        <span className="grid h-full w-full grid-cols-2 grid-rows-2">
          {urls.slice(0, 4).map((u) => (
            <img key={u} src={u} alt="" loading="lazy" />
          ))}
        </span>
      ) : urls.length > 0 ? (
        <img src={urls[0]} alt="" loading="lazy" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-3xl font-black text-white/70" style={{ background: hueGradient(c.key) }}>
          {c.name.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}

/** Répartition des raretés de la collection (barre empilée). */
function RarityBar({ counts, total }: { counts: CollectionSummary['rarityCounts']; total: number }) {
  return (
    <span className="flex h-1.5 w-full overflow-hidden rounded-full bg-line" aria-hidden>
      {CARD_RARITIES.map((r) =>
        counts[r] ? <span key={r} style={{ width: `${(counts[r]! / total) * 100}%`, background: CARD_RARITY_DEFS[r].color }} /> : null,
      )}
    </span>
  );
}

function Ring({ owned, total, size = 44 }: { owned: number; total: number; size?: number }) {
  const pct = total > 0 ? owned / total : 0;
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth="4" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={pct >= 1 ? '#fbbf24' : 'var(--color-accent)'}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
        />
      </svg>
      <span className="absolute text-[11px] font-black tabular-nums">{Math.floor(pct * 100)}%</span>
    </span>
  );
}

function CollectionsTab({ collections }: { collections: CollectionSummary[] }) {
  const friend = useContext(FriendCtx);
  // Un type de collection à la fois (rangement demandé par Tim, 02/12/2026).
  const kinds = (['artist', 'album', 'genre', 'theme'] as const).filter((k) => collections.some((c) => c.kind === k));
  const [kind, setKind] = useState<CollectionKind>(kinds[0] ?? 'artist');
  const [startedOnly, setStartedOnly] = useState(true);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const ofKind = useMemo(() => collections.filter((c) => c.kind === kind), [collections, kind]);
  const started = ofKind.filter((c) => c.owned > 0).length;
  const list = useMemo(() => {
    const base = ofKind.filter((c) => (!startedOnly || c.owned > 0 || query) && matches(query, c.name, c.subtitle));
    if (kind === 'album') {
      // Albums rangés par artiste, puis par nom.
      return [...base].sort((a, b) => (a.subtitle ?? '').localeCompare(b.subtitle ?? '', 'fr') || a.name.localeCompare(b.name, 'fr'));
    }
    if (kind === 'genre' || kind === 'theme') return [...base].sort((a, b) => b.total - a.total);
    return [...base].sort((a, b) => Number(a.completed) - Number(b.completed) || b.owned / b.total - a.owned / a.total || a.name.localeCompare(b.name, 'fr'));
  }, [ofKind, startedOnly, query, kind]);
  const done = collections.filter((c) => c.completed).length;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        {done} collection{done > 1 ? 's' : ''} complétée{done > 1 ? 's' : ''} sur {collections.length}. {friend ? '' : 'Complète-les pour gagner des Disques.'}
      </p>
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface p-1 sm:inline-grid sm:grid-cols-4 sm:self-start" role="tablist" aria-label="Type de collection">
        {kinds.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => {
              setKind(k);
              setLimit(PAGE);
            }}
            className={`min-h-10 rounded-xl px-4 text-sm font-semibold transition ${kind === k ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`}
          >
            {KIND_LABEL[k]}
            <span className="ml-1.5 text-xs opacity-60">{collections.filter((c) => c.kind === k).length}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={query} onChange={setQuery} placeholder={`Chercher ${kind === 'album' ? 'un album' : kind === 'artist' ? 'un artiste' : kind === 'genre' ? 'un style' : 'un thème'}…`} />
        <Chip active={startedOnly} onClick={() => setStartedOnly((v) => !v)}>
          Commencées ({started})
        </Chip>
        <Chip active={!startedOnly} onClick={() => setStartedOnly((v) => !v)}>
          Toutes ({ofKind.length})
        </Chip>
      </div>
      {list.length === 0 ? (
        <p className="text-muted">{startedOnly && !query ? 'Aucune collection commencée ici. Chaque carte gagnée en ouvre une.' : 'Aucune collection ne correspond.'}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.slice(0, limit).map((c) => (
            <li key={c.key} className="min-w-0">
              <Link
                to={collectionPath(friend, c.key)}
                className={`gv-coll-tile ${c.completed ? 'gv-coll-done' : ''}`}
                style={{ '--gv-bg': c.coverUrls[0] || c.artistPictureUrl ? `url("${c.artistPictureUrl ?? c.coverUrls[0]}")` : 'none' } as CSSProperties}
              >
                <CollectionArt c={c} size="tile" />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-[10px] font-bold tracking-widest text-white/60 uppercase">{KIND_ONE[c.kind]}</span>
                  <span className="truncate text-base leading-tight font-bold">{c.name}</span>
                  <span className="truncate text-xs text-white/60">
                    {c.subtitle ? `${c.subtitle} · ` : ''}
                    {c.owned}/{c.total} cartes{c.completed ? ' · Complétée' : ''}
                  </span>
                  <RarityBar counts={c.rarityCounts} total={c.total} />
                </span>
                <Ring owned={c.owned} total={c.total} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {list.length > limit && (
        <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="self-center rounded-full border border-line px-5 py-2 hover:bg-surface">
          Voir plus
        </button>
      )}
    </div>
  );
}

export function CollectionDetailPage() {
  const { key = '', id: friendId } = useParams();
  const navigate = useNavigate();
  const { account, googleEnabled, loading } = useAccount();
  const [data, setData] = useState<CollectionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<OwnedCard | null>(null);
  const [giftMsg, setGiftMsg] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!account) return;
    (friendId ? onlineApi.friendCollectionDetail(friendId, key) : onlineApi.collectionDetail(key))
      .then(setData)
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [account, key, friendId, reload]);
  // Carte offerte du mois (VIP) : la silhouette choisie devient une carte possédée.
  const gift = !friendId && data?.vipGift?.available && data.vipGift.eligible ? data.vipGift : null;
  async function claim(slot: number, label: string) {
    if (!window.confirm(`Prendre cette carte ${label} comme carte offerte du mois ?`)) return;
    try {
      const res = await onlineApi.giftCard(key, slot);
      setGiftMsg({ tone: 'info', text: `Carte offerte : ${res.card.title} (${res.card.artist}).` });
      setReload((n) => n + 1);
    } catch (err) {
      setGiftMsg({ tone: 'error', text: errorMessage(err) });
    }
  }
  // Collection d'un ami : lecture seule (pas de musique de victoire), écoute via ses cartes.
  const friend = useMemo(() => (friendId ? { id: friendId, nickname: '' } : null), [friendId]);
  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <button type="button" onClick={() => navigate(friendId ? `/amis/${friendId}` : '/collection')} className="self-start text-sm text-muted hover:text-fg">
        {friendId ? '← Profil de ton ami' : '← Ma collection'}
      </button>
      {error && <Notice tone="error">{error}</Notice>}
      {data && (
        <>
          <header
            className={`gv-coll-hero ${data.completed ? 'gv-coll-done' : ''}`}
            style={{ '--gv-bg': data.coverUrls[0] || data.artistPictureUrl ? `url("${data.artistPictureUrl ?? data.coverUrls[0]}")` : 'none' } as CSSProperties}
          >
            <CollectionArt c={data} size="hero" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="text-xs font-bold tracking-widest text-white/70 uppercase">{KIND_ONE[data.kind]}</p>
              <h1 className="text-3xl font-black tracking-tight md:text-4xl">{data.name}</h1>
              {data.subtitle && <p className="text-white/70">{data.subtitle}</p>}
              <div className="flex max-w-md items-center gap-3">
                <Ring owned={data.owned} total={data.total} size={52} />
                <div className="flex flex-1 flex-col gap-1.5">
                  <span className="text-sm font-semibold">
                    {data.owned} / {data.total} cartes
                  </span>
                  <RarityBar counts={data.rarityCounts} total={data.total} />
                </div>
              </div>
              <ul className="flex flex-wrap gap-1.5 text-xs">
                {CARD_RARITIES.filter((r) => data.rarityCounts[r]).map((r) => (
                  <li key={r} className="rounded-full px-2 py-0.5 font-bold" style={{ background: `color-mix(in srgb, ${CARD_RARITY_DEFS[r].color} 22%, transparent)`, color: CARD_RARITY_DEFS[r].color }}>
                    {data.rarityCounts[r]} {CARD_RARITY_DEFS[r].label}
                  </li>
                ))}
              </ul>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/80">
                {data.completed ? 'Complétée ! Récompense reçue :' : 'Récompense à la complétion :'}
                <span className="flex items-center gap-1 font-semibold text-white">
                  {data.reward.gold} <CurrencyIcon currency="gold" size={14} />
                  {data.reward.diamond > 0 && (
                    <>
                      {' '}
                      {data.reward.diamond} <CurrencyIcon currency="diamond" size={14} />
                    </>
                  )}
                </span>
              </p>
            </div>
          </header>
          {giftMsg && <Notice tone={giftMsg.tone}>{giftMsg.text}</Notice>}
          {data.vipGift && !friendId && (
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <VipBadge />
              {gift
                ? 'Carte offerte du mois : touche une silhouette pour la prendre.'
                : !data.vipGift.available
                  ? 'Carte offerte du mois déjà utilisée. La prochaine arrive le mois prochain.'
                  : `Carte offerte du mois : possible dès ${data.vipGift.minOwnedPct} % de la collection.`}
            </p>
          )}
          <div className="gv-grid">
            {data.cards.map((c) =>
              c.owned ? (
                <button key={c.card.trackId} type="button" onClick={() => setOpen(c.card)} className="text-left">
                  <TrackCard card={c.card} count={c.card.count} size="sm" />
                </button>
              ) : gift ? (
                <button key={`s-${c.card.slot}`} type="button" onClick={() => void claim(c.card.slot, CARD_RARITY_DEFS[c.card.rarity].label)} className="text-left">
                  <SilhouetteCard card={c.card} />
                </button>
              ) : (
                <SilhouetteCard key={`s-${c.card.slot}`} card={c.card} />
              ),
            )}
          </div>
          {open && (
            <FriendCtx.Provider value={friend}>
              <CardModal card={open} onClose={() => setOpen(null)} />
            </FriendCtx.Provider>
          )}
        </>
      )}
    </Screen>
  );
}
