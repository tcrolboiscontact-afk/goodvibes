import {
  CARD_RARITIES,
  CARD_RARITY_DEFS,
  cardRarityRank,
  type CardRarity,
  type CollectionDetail,
  type CollectionKind,
  type CollectionOverview,
  type CollectionSummary,
  type OwnedCard,
} from '@musicover/shared';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { SiteHeader } from '../components/SiteHeader.js';
import { CurrencyIcon } from '../components/cosmetics/Currency.js';
import { SilhouetteCard, TrackCard } from '../components/online/TrackCard.js';
import { Card, Notice, Screen, Tabs } from '../components/ui.js';
import { useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { onlineApi } from '../lib/online.js';

const KIND_LABEL: Record<CollectionKind, string> = { theme: 'Thèmes', artist: 'Artistes', album: 'Albums', genre: 'Genres' };
const PAGE = 24;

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
  const [sort, setSort] = useState<'recent' | 'rarity'>('recent');
  const [limit, setLimit] = useState(PAGE * 2);
  const [open, setOpen] = useState<OwnedCard | null>(null);
  const shown = useMemo(() => {
    const list = rarity ? cards.filter((c) => c.rarity === rarity) : cards;
    return sort === 'rarity' ? [...list].sort((a, b) => cardRarityRank(b.rarity) - cardRarityRank(a.rarity)) : list;
  }, [cards, rarity, sort]);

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
      <div className="flex flex-wrap gap-2">
        <Chip active={!rarity} onClick={() => setRarity(null)}>
          Toutes
        </Chip>
        {CARD_RARITIES.map((r) => (
          <Chip key={r} active={rarity === r} onClick={() => setRarity(r)} color={CARD_RARITY_DEFS[r].color}>
            {CARD_RARITY_DEFS[r].label}
          </Chip>
        ))}
        <span className="mx-1 hidden w-px bg-line sm:block" />
        <Chip active={sort === 'recent'} onClick={() => setSort('recent')}>
          Récentes
        </Chip>
        <Chip active={sort === 'rarity'} onClick={() => setSort('rarity')}>
          Plus rares
        </Chip>
      </div>
      {shown.length === 0 ? (
        <p className="text-muted">Pas encore de carte de cette rareté.</p>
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={card.title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="flex flex-col items-center gap-4" onClick={(e) => e.stopPropagation()}>
        <TrackCard card={card} count={card.count} size="lg" animated reveal />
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

function Progress({ owned, total }: { owned: number; total: number }) {
  const pct = total > 0 ? Math.floor((owned / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
        <div className="h-full origin-left rounded-full bg-accent" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
      <span className="w-10 text-right text-xs font-semibold tabular-nums">{pct} %</span>
    </div>
  );
}

function CollectionsTab({ collections }: { collections: CollectionSummary[] }) {
  const kinds = (['theme', 'artist', 'album', 'genre'] as const).filter((k) => collections.some((c) => c.kind === k));
  const [kind, setKind] = useState<CollectionKind | 'started'>('started');
  const [limit, setLimit] = useState(PAGE);
  const list = useMemo(() => {
    const base = kind === 'started' ? collections.filter((c) => c.owned > 0) : collections.filter((c) => c.kind === kind);
    return [...base].sort((a, b) => Number(a.completed) - Number(b.completed) || b.owned / b.total - a.owned / a.total);
  }, [collections, kind]);
  const done = collections.filter((c) => c.completed).length;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        {done} collection{done > 1 ? 's' : ''} complétée{done > 1 ? 's' : ''} sur {collections.length}. Complète-les pour gagner des Disques.
      </p>
      <div className="flex flex-wrap gap-2">
        <Chip active={kind === 'started'} onClick={() => { setKind('started'); setLimit(PAGE); }}>
          Commencées
        </Chip>
        {kinds.map((k) => (
          <Chip key={k} active={kind === k} onClick={() => { setKind(k); setLimit(PAGE); }}>
            {KIND_LABEL[k]}
          </Chip>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="text-muted">Aucune collection commencée. Chaque carte gagnée en ouvre une.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.slice(0, limit).map((c) => (
            <li key={c.key}>
              <Link to={`/collection/${encodeURIComponent(c.key)}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface/80 p-3 hover:border-accent">
                <span className="size-14 shrink-0 overflow-hidden rounded-xl bg-line">
                  {c.coverUrl ? <img src={c.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-xl font-black text-muted">?</span>}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate font-semibold">{c.name}</span>
                  <span className="truncate text-xs text-muted">
                    {c.subtitle ?? KIND_LABEL[c.kind].slice(0, -1)} · {c.owned}/{c.total}
                    {c.completed ? ' · Complétée' : ''}
                  </span>
                  <Progress owned={c.owned} total={c.total} />
                </span>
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
  const { key = '' } = useParams();
  const navigate = useNavigate();
  const { account, googleEnabled, loading } = useAccount();
  const [data, setData] = useState<CollectionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<OwnedCard | null>(null);
  useEffect(() => {
    if (!account) return;
    onlineApi
      .collectionDetail(key)
      .then(setData)
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [account, key]);
  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <button type="button" onClick={() => navigate('/collection')} className="self-start text-sm text-muted hover:text-fg">
        ← Ma collection
      </button>
      {error && <Notice tone="error">{error}</Notice>}
      {data && (
        <>
          <header className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-accent">{KIND_LABEL[data.kind].slice(0, -1)}</p>
            <h1 className="text-3xl font-black tracking-tight">{data.name}</h1>
            {data.subtitle && <p className="text-muted">{data.subtitle}</p>}
            <div className="max-w-md">
              <Progress owned={data.owned} total={data.total} />
            </div>
            <p className="flex items-center gap-2 text-sm text-muted">
              {data.completed ? 'Complétée ! Récompense reçue :' : 'Récompense à la complétion :'}
              <span className="flex items-center gap-1 font-semibold text-fg">
                {data.reward.gold} <CurrencyIcon currency="gold" size={14} />
                {data.reward.diamond > 0 && (
                  <>
                    {' '}
                    {data.reward.diamond} <CurrencyIcon currency="diamond" size={14} />
                  </>
                )}
              </span>
            </p>
          </header>
          <div className="gv-grid">
            {data.cards.map((c) =>
              c.owned ? (
                <button key={c.card.trackId} type="button" onClick={() => setOpen(c.card)} className="text-left">
                  <TrackCard card={c.card} count={c.card.count} size="sm" />
                </button>
              ) : (
                <SilhouetteCard key={`s-${c.card.slot}`} card={c.card} />
              ),
            )}
          </div>
          {open && <CardModal card={open} onClose={() => setOpen(null)} />}
        </>
      )}
    </Screen>
  );
}
