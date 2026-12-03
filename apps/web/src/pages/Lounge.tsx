import {
  CARD_RARITY_DEFS,
  CURRENCY_LABEL,
  DECORS,
  FURNITURE,
  FURNITURE_SPOT_LABEL,
  TROPHY_SHELF_ORDER,
  TROPHY_TIER_LABEL,
  VIP_TROPHY_SLOTS,
  allTrophies,
  decorArt,
  RARITY_LABEL,
  fitsSpot,
  cardRarityRank,
  formatAmount,
  priceOf,
  type CardView,
  type DecorCosmetic,
  type FurnitureCosmetic,
  type FurnitureSpot,
  type LoungeFurniture,
  type LoungeTrophy,
  type LoungeView,
  type TrophySlot,
  type OwnedCard,
  type WallSlot,
} from '@musicover/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import '../lounge.css';
import { Amount } from '../components/cosmetics/Currency.js';
import { FurnitureThumb, TrophyArt } from '../components/lounge/Furniture.js';
import { DecorThumb, LoungeScene } from '../components/lounge/LoungeScene.js';
import { TrackCard } from '../components/online/TrackCard.js';
import { StyledName, TitleTag } from '../components/PlayerName.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { Notice, Screen } from '../components/ui.js';
import { accountApi, useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { cardPreview, useCardPreview } from '../lib/cardPreview.js';
import { loungeApi, useAmbient } from '../lib/lounge.js';
import { haptic } from '../lib/motion.js';
import { cardAudioUrl, friendCardAudioUrl, onlineApi } from '../lib/online.js';
import { shopApi, useShop } from '../lib/shop.js';

/**
 * « Ma salle » (demande de Tim, 02/12/2026) : une pièce de profil dans un décor musical, où l'on
 * expose ses cartes. Les amis la visitent depuis leur profil et peuvent laisser un « j'aime ».
 */

export function MyLoungePage() {
  const { account, googleEnabled, loading } = useAccount();
  const [view, setView] = useState<LoungeView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [slot, setSlot] = useState<{ slot: WallSlot; card: CardView | null } | null>(null);
  const [picker, setPicker] = useState<'decor' | 'ambient' | 'furniture' | 'trophies' | null>(null);
  const [trophySlot, setTrophySlot] = useState<TrophySlot>('t1');
  const [cards, setCards] = useState<OwnedCard[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!account) return;
    loungeApi.mine().then(setView, (err: unknown) => setError(errorMessage(err)));
  }, [account]);
  // La collection n'est chargée qu'à la première décoration.
  useEffect(() => {
    if ((editing || picker === 'ambient') && !cards) onlineApi.collection().then((c) => setCards(c.cards), () => setCards([]));
  }, [editing, picker, cards]);

  const save = useCallback(
    async (patch: Parameters<typeof loungeApi.update>[0]) => {
      setBusy(true);
      setError(null);
      try {
        setView(await loungeApi.update(patch));
        haptic(10);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  function placeCard(target: WallSlot, trackId: string | null) {
    if (!view) return;
    const rest = view.cards.filter((c) => c.slot !== target.id && c.card.trackId !== trackId);
    const next = [...rest.map((c) => ({ slot: c.slot, trackId: c.card.trackId })), ...(trackId ? [{ slot: target.id, trackId }] : [])];
    setSlot(null);
    void save({ cards: next });
  }

  if (!loading && !account) {
    return (
      <Screen width="wide">
        <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
        <Notice>
          Connecte-toi pour avoir ta salle.{' '}
          <Link to="/connexion" className="underline">
            Se connecter
          </Link>
        </Notice>
      </Screen>
    );
  }

  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <Link to="/compte" className="text-sm text-muted underline">
        Mon compte
      </Link>
      {error && <Notice tone="error">{error}</Notice>}
      {!view && !error && <Notice>Chargement de ta salle…</Notice>}
      {view && (
        <>
          <LoungeHeader view={view} />
          <SceneBox>
            <LoungeScene
              decor={view.decor}
              cards={view.cards}
              furniture={view.furniture}
              trophies={view.trophies}
              vip={view.vip}
              editing={editing}
              onSlot={(s, card) => (editing || !card ? (setEditing(true), setSlot({ slot: s, card })) : setSlot({ slot: s, card }))}
              onTrophy={(s) => {
                setTrophySlot(s);
                setPicker('trophies');
              }}
            >
              <Link to="/avatar" className="lg-avatar" aria-label="Modifier mon avatar">
                <img src={view.avatarUrl} alt="" draggable={false} className="gv-avatar-idle" />
              </Link>
            </LoungeScene>
          </SceneBox>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEditing((e) => !e)}
              aria-pressed={editing}
              className={`min-h-11 rounded-full px-5 text-sm font-semibold ${editing ? 'bg-accent text-white' : 'bg-fg text-bg'}`}
            >
              {editing ? 'Terminer' : 'Décorer ma salle'}
            </button>
            <button type="button" onClick={() => setPicker('decor')} className="min-h-11 rounded-full border border-line px-5 text-sm font-medium hover:bg-surface">
              Changer de décor
            </button>
            <button type="button" onClick={() => setPicker('furniture')} className="min-h-11 rounded-full border border-line px-5 text-sm font-medium hover:bg-surface">
              Meubles
            </button>
            <button type="button" onClick={() => setPicker('trophies')} className="min-h-11 rounded-full border border-line px-5 text-sm font-medium hover:bg-surface">
              Trophées
            </button>
            <button type="button" onClick={() => setPicker('ambient')} className="min-h-11 rounded-full border border-line px-5 text-sm font-medium hover:bg-surface">
              Son d’ambiance
            </button>
            {view.ambient && <AmbientButton url={cardAudioUrl(view.ambient.trackId)} ambient={view.ambient} />}
          </div>
          <p className="text-sm text-muted">
            {editing
              ? 'Touche un cadre pour y poser une de tes cartes. Les cartes Tube, Classique et Légende brillent au mur.'
              : view.cards.length === 0
                ? 'Ta salle est vide : touche « Décorer ma salle » pour exposer tes plus belles cartes.'
                : 'Tes amis voient ta salle depuis ton profil et peuvent laisser un j’aime.'}
            {!view.vip && editing ? ' Les deux cadres VIP sont réservés aux membres VIP.' : ''}
          </p>
        </>
      )}

      {view && slot && editing && (
        <Sheet title={slot.card ? 'Changer la carte' : 'Poser une carte'} onClose={() => setSlot(null)}>
          <CardPicker
            cards={cards}
            exclude={new Set(view.cards.filter((c) => c.slot !== slot.slot.id).map((c) => c.card.trackId))}
            current={slot.card?.trackId ?? null}
            onPick={(id) => placeCard(slot.slot, id)}
            removeLabel={slot.card ? 'Retirer la carte' : null}
            busy={busy}
          />
        </Sheet>
      )}
      {view && slot && !editing && slot.card && <CardSheet card={slot.card} onClose={() => setSlot(null)} />}

      {view && picker === 'decor' && (
        <Sheet title="Choisir un décor" onClose={() => setPicker(null)}>
          <DecorPicker
            current={view.decor}
            onInstall={(key) => {
              setPicker(null);
              void save({ decor: key });
            }}
          />
        </Sheet>
      )}
      {view && picker === 'furniture' && (
        <Sheet title="Meubles et enseigne" onClose={() => setPicker(null)}>
          <FurniturePicker decor={view.decor} furniture={view.furniture} saving={busy} onPlace={(spot, key) => void save({ furniture: { [spot]: key } })} />
        </Sheet>
      )}
      {view && picker === 'trophies' && (
        <Sheet title="Étagère à trophées" onClose={() => setPicker(null)}>
          <TrophyPicker
            view={view}
            slot={trophySlot}
            onSlot={setTrophySlot}
            saving={busy}
            onPlace={(slot, key) => {
              const rest = view.trophies.filter((t) => t.slot !== slot && t.achievement !== key).map((t) => ({ slot: t.slot, achievement: t.achievement }));
              void save({ trophies: key ? [...rest, { slot, achievement: key }] : rest });
            }}
          />
        </Sheet>
      )}
      {view && picker === 'ambient' && (
        <Sheet title="Son d’ambiance" onClose={() => setPicker(null)}>
          <p className="text-sm text-muted">Une de tes cartes, jouée en boucle quand on visite ta salle (comme ta musique de victoire).</p>
          <CardPicker
            cards={cards}
            exclude={new Set()}
            current={view.ambient?.trackId ?? null}
            onPick={(id) => {
              setPicker(null);
              void save({ ambientTrackId: id });
            }}
            removeLabel={view.ambient ? 'Pas de son d’ambiance' : null}
            busy={busy}
          />
        </Sheet>
      )}
    </Screen>
  );
}

export function FriendLoungePage() {
  const userId = useParams().id ?? '';
  const { account, googleEnabled, loading } = useAccount();
  const [view, setView] = useState<LoungeView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<CardView | null>(null);
  const [trophy, setTrophy] = useState<LoungeTrophy | null>(null);
  const [liking, setLiking] = useState(false);

  useEffect(() => {
    loungeApi.friend(userId).then(setView, (err: unknown) => setError(errorMessage(err)));
  }, [userId]);

  async function toggleLike() {
    if (!view || liking) return;
    setLiking(true);
    const on = !view.likedByMe;
    setView({ ...view, likedByMe: on, likes: view.likes + (on ? 1 : -1) });
    try {
      const r = await loungeApi.like(userId, on);
      setView((v) => (v ? { ...v, ...r } : v));
      if (on) haptic([10, 30, 10]);
    } catch (err) {
      setView(view);
      setError(errorMessage(err));
    } finally {
      setLiking(false);
    }
  }

  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <Link to={`/amis/${encodeURIComponent(userId)}`} className="text-sm text-muted underline">
        Retour au profil
      </Link>
      {error && <Notice tone="error">{error}</Notice>}
      {!view && !error && <Notice>Chargement de la salle…</Notice>}
      {view && (
        <>
          <LoungeHeader view={view} />
          <SceneBox>
            <LoungeScene
              decor={view.decor}
              cards={view.cards}
              furniture={view.furniture}
              trophies={view.trophies}
              vip={view.vip}
              onSlot={(_, card) => card && setOpen(card)}
              onTrophy={(_, t) => t && setTrophy(t)}
            >
              <span className="lg-avatar">
                <img src={view.avatarUrl} alt={`Avatar de ${view.nickname}`} draggable={false} className="gv-avatar-idle" />
              </span>
            </LoungeScene>
          </SceneBox>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void toggleLike()}
              aria-pressed={view.likedByMe}
              className={`flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold ${
                view.likedByMe ? 'bg-rose-500 text-white' : 'border border-line hover:bg-surface'
              }`}
            >
              <HeartIcon filled={view.likedByMe} />
              {view.likedByMe ? 'J’aime' : 'J’aime ce décor'}
            </button>
            {view.ambient && <AmbientButton url={friendCardAudioUrl(userId, view.ambient.trackId)} ambient={view.ambient} />}
          </div>
          {view.cards.length === 0 && <p className="text-sm text-muted">{view.nickname} n’a pas encore exposé de cartes.</p>}
        </>
      )}
      {open && <CardSheet card={open} friendId={userId} onClose={() => setOpen(null)} />}
      {trophy && (
        <Sheet title="Trophée" onClose={() => setTrophy(null)}>
          <TrophyInfo trophy={trophy} />
        </Sheet>
      )}
    </Screen>
  );
}

function LoungeHeader({ view }: { view: LoungeView }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {view.mine ? (
            'Ma salle'
          ) : (
            <>
              Salle de <StyledName nickname={view.nickname} effect={view.nameEffect} vip={view.vip} />
            </>
          )}
        </h1>
        {!view.mine && <TitleTag titleKey={view.title} size="sm" />}
      </div>
      <p className="flex items-center gap-1.5 text-sm text-muted" aria-label={`${view.likes} j’aime`}>
        <HeartIcon filled={view.likes > 0} />
        {view.likes} j’aime
      </p>
    </div>
  );
}

/** Cadre de la scène : sur téléphone la salle déborde et se parcourt du doigt, centrée au départ. */
function SceneBox({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, []);
  return (
    <div className="flex flex-col gap-1">
      <div ref={ref} className="lg-viewport -mx-5 md:mx-0">
        {children}
      </div>
      <p className="text-center text-xs text-muted sm:hidden">Fais glisser pour parcourir la salle</p>
    </div>
  );
}

function AmbientButton({ url, ambient }: { url: string; ambient: { title: string; artist: string } }) {
  const { status, toggle } = useAmbient(url);
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={status === 'playing'}
      className="flex min-h-11 min-w-0 items-center gap-2 rounded-full border border-line px-4 text-sm hover:bg-surface"
    >
      <span aria-hidden>{status === 'playing' ? '❚❚' : '♪'}</span>
      <span className="truncate">
        {status === 'playing' ? 'Couper l’ambiance' : status === 'loading' ? 'Chargement…' : status === 'error' ? 'Extrait indisponible' : 'Mettre l’ambiance'}
        <span className="text-muted"> · {ambient.title}</span>
      </span>
    </button>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
      <path d="M12 20s-7-4.4-9.3-8.6C1 8.2 3 4.5 6.6 4.5c2 0 3.4 1.1 4.4 2.6 1-1.5 2.4-2.6 4.4-2.6 3.6 0 5.6 3.7 3.9 6.9C19 15.6 12 20 12 20z" />
    </svg>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="mc-slide-up flex max-h-[88dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="min-h-10 rounded-full px-3 text-sm text-muted hover:text-fg">
            Fermer
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Cartes possédées, les plus rares d'abord, avec une recherche. */
function CardPicker({
  cards,
  exclude,
  current,
  onPick,
  removeLabel,
  busy,
}: {
  cards: OwnedCard[] | null;
  exclude: Set<string>;
  current: string | null;
  onPick: (trackId: string | null) => void;
  removeLabel: string | null;
  busy: boolean;
}) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    if (!cards) return [];
    const needle = q.trim().toLowerCase();
    return cards
      .filter((c) => !exclude.has(c.trackId))
      .filter((c) => !needle || `${c.title} ${c.artist}`.toLowerCase().includes(needle))
      .sort((a, b) => cardRarityRank(b.rarity) - cardRarityRank(a.rarity));
  }, [cards, exclude, q]);
  if (!cards) return <Notice>Chargement de ta collection…</Notice>;
  if (cards.length === 0) {
    return (
      <Notice>
        Pas encore de cartes : joue en ligne pour en gagner.{' '}
        <Link to="/en-ligne" className="underline">
          Jouer en ligne
        </Link>
      </Notice>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {removeLabel && (
        <button type="button" disabled={busy} onClick={() => onPick(null)} className="min-h-11 rounded-xl border border-line text-sm font-medium hover:bg-bg">
          {removeLabel}
        </button>
      )}
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Chercher un titre ou un artiste"
        className="min-h-11 rounded-xl border border-line bg-bg px-3 text-sm"
        aria-label="Chercher une carte"
      />
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {list.slice(0, 120).map((c) => (
          <li key={c.trackId}>
            <button
              type="button"
              disabled={busy}
              onClick={() => onPick(c.trackId)}
              className={`flex w-full flex-col gap-1 rounded-lg p-1 text-left hover:bg-bg ${current === c.trackId ? 'ring-2 ring-accent' : ''}`}
              aria-label={`${c.title}, ${c.artist}, ${CARD_RARITY_DEFS[c.rarity].label}`}
            >
              <span className="block aspect-square w-full overflow-hidden rounded-md border-2" style={{ borderColor: CARD_RARITY_DEFS[c.rarity].color }}>
                {c.artworkUrl ? (
                  <img src={c.artworkUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                ) : (
                  <span className="block h-full w-full bg-line" />
                )}
              </span>
              <span className="truncate text-xs font-medium">{c.title}</span>
              <span className="truncate text-[11px]" style={{ color: CARD_RARITY_DEFS[c.rarity].color }}>
                {CARD_RARITY_DEFS[c.rarity].label}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="text-center text-sm text-muted">Aucune carte trouvée.</p>}
    </div>
  );
}

/** Carte du mur en grand, avec l'extrait (le serveur vérifie qu'elle est possédée). */
function CardSheet({ card, friendId, onClose }: { card: CardView; friendId?: string; onClose: () => void }) {
  const preview = useCardPreview();
  const url = friendId ? friendCardAudioUrl(friendId, card.trackId) : undefined;
  const mine = preview.trackId === card.trackId;
  const playing = mine && preview.status === 'playing';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      cardPreview.stop();
    };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={card.title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6" onClick={onClose}>
      <div className="flex flex-col items-center gap-4" onClick={(e) => e.stopPropagation()}>
        <TrackCard card={card} size="lg" animated />
        <button
          type="button"
          onClick={() => cardPreview.toggle(card.trackId, url)}
          className="min-h-12 rounded-full px-6 font-semibold text-black shadow-lg"
          style={{ background: CARD_RARITY_DEFS[card.rarity].color }}
        >
          {playing ? 'Pause' : mine && preview.status === 'loading' ? 'Chargement…' : 'Écouter l’extrait'}
        </button>
        {mine && preview.status === 'error' && <p className="text-sm text-white/80">Extrait indisponible pour le moment.</p>}
        <button type="button" onClick={onClose} className="rounded-full bg-white px-5 py-2 font-medium text-black">
          Fermer
        </button>
      </div>
    </div>
  );
}

/** Tous les décors : installer ceux qu'on a, acheter les autres (prix fixé par le serveur). */
function DecorPicker({ current, onInstall }: { current: string; onInstall: (key: string) => void }) {
  const shop = useShop();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!shop.state) return <Notice>{shop.error ?? 'Chargement…'}</Notice>;
  const state = shop.state;
  const owned = new Set(state.owned);
  async function buy(d: DecorCosmetic) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await shopApi.purchase('decor', d.key);
      shop.setState({ ...state, wallet: res.wallet, owned: res.owned });
      haptic([12, 40, 12]);
      onInstall(d.key);
    } catch (err) {
      setMessage(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="flex gap-3 text-sm font-semibold">
        <Amount price={{ currency: 'gold', amount: state.wallet.gold }} size={16} />
        <Amount price={{ currency: 'diamond', amount: state.wallet.diamond }} size={16} />
      </p>
      {message && <Notice tone="error">{message}</Notice>}
      <ul className="flex flex-col gap-3">
        {DECORS.filter((d) => !d.hidden || owned.has(`decor:${d.key}`)).map((d) => {
          const has = owned.has(`decor:${d.key}`);
          const price = priceOf(d);
          const missing = price ? Math.max(0, price.amount - state.wallet[price.currency]) : 0;
          return (
            <li key={d.key} className="flex flex-col gap-2 rounded-2xl border border-line p-2">
              <DecorThumb decor={d.key} />
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{d.label}</span>
                  <span className="truncate text-xs text-muted">
                    {RARITY_LABEL[d.rarity]} · {d.description}
                  </span>
                </span>
                {d.key === current ? (
                  <span className="shrink-0 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-white">Installé</span>
                ) : has ? (
                  <button type="button" disabled={busy} onClick={() => onInstall(d.key)} className="min-h-10 shrink-0 rounded-full bg-fg px-4 text-sm font-semibold text-bg">
                    Installer
                  </button>
                ) : price ? (
                  <button
                    type="button"
                    disabled={busy || missing > 0}
                    onClick={() => void buy(d)}
                    className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-fg px-4 text-sm font-semibold text-bg disabled:opacity-50"
                    title={missing > 0 ? `Il te manque ${formatAmount(missing)} ${CURRENCY_LABEL[price.currency].many}` : undefined}
                  >
                    Acheter <Amount price={price} size={14} />
                  </button>
                ) : (
                  <span className="shrink-0 text-xs text-muted">{d.vip ? 'Réservé aux VIP' : 'À trouver dans les coffres'}</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Meubles (étape 4) : une place à la fois, poser ce qu'on a, acheter le reste. */
function FurniturePicker({
  decor,
  furniture,
  onPlace,
  saving,
}: {
  decor: string;
  furniture: LoungeFurniture;
  onPlace: (spot: FurnitureSpot, key: string | null) => void;
  saving: boolean;
}) {
  const shop = useShop();
  const [spot, setSpot] = useState<FurnitureSpot>('left');
  // Places du décor installé (4 à 8 au sol selon le décor), puis l'enseigne.
  const spots: FurnitureSpot[] = [...decorArt(decor).spots, 'sign'];
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!shop.state) return <Notice>{shop.error ?? 'Chargement…'}</Notice>;
  const state = shop.state;
  const owned = new Set(state.owned);
  const elsewhereKeys = new Set(spots.filter((s) => s !== spot).map((s) => furniture[s]));
  async function buy(f: FurnitureCosmetic) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await shopApi.purchase('furniture', f.key);
      shop.setState({ ...state, wallet: res.wallet, owned: res.owned });
      haptic([12, 40, 12]);
      onPlace(spot, f.key);
    } catch (err) {
      setMessage(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  const items = FURNITURE.filter((f) => fitsSpot(f, spot) && (!f.hidden || owned.has(`furniture:${f.key}`)));
  return (
    <div className="flex flex-col gap-3">
      <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1" role="tablist" aria-label="Place du meuble">
        {spots.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={spot === s}
            onClick={() => setSpot(s)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-medium ${spot === s ? 'bg-fg text-bg' : 'border border-line text-muted hover:text-fg'}`}
          >
            {FURNITURE_SPOT_LABEL[s]}
          </button>
        ))}
      </div>
      <p className="flex gap-3 text-sm font-semibold">
        <Amount price={{ currency: 'gold', amount: state.wallet.gold }} size={16} />
        <Amount price={{ currency: 'diamond', amount: state.wallet.diamond }} size={16} />
      </p>
      {message && <Notice tone="error">{message}</Notice>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <li>
          <button
            type="button"
            disabled={saving || !furniture[spot]}
            onClick={() => onPlace(spot, null)}
            className={`flex h-full min-h-32 w-full items-center justify-center rounded-xl border-2 text-sm text-muted ${furniture[spot] ? 'border-line' : 'border-accent'}`}
          >
            {spot === 'sign' ? 'Enseigne du décor' : 'Rien'}
          </button>
        </li>
        {items.map((f) => {
          const has = owned.has(`furniture:${f.key}`);
          const price = priceOf(f);
          const missing = price ? Math.max(0, price.amount - state.wallet[price.currency]) : 0;
          const placed = furniture[spot] === f.key;
          const elsewhere = elsewhereKeys.has(f.key);
          return (
            <li key={f.key} className={`flex flex-col items-center gap-1 rounded-xl border-2 p-2 ${placed ? 'border-accent ring-2 ring-accent' : 'border-line'}`}>
              <span className="flex h-20 w-full items-center justify-center rounded-lg bg-[#160b26] p-1">
                <FurnitureThumb item={f} className="h-full w-auto max-w-full" />
              </span>
              <span className="w-full truncate text-center text-xs font-semibold">{f.label}</span>
              <span className="text-[11px] text-muted">{RARITY_LABEL[f.rarity]}</span>
              {placed ? (
                <span className="text-xs font-semibold text-accent">Posé</span>
              ) : has ? (
                <button
                  type="button"
                  disabled={saving || elsewhere}
                  onClick={() => onPlace(spot, f.key)}
                  className="min-h-8 rounded-full bg-fg px-3 text-xs font-semibold text-bg disabled:opacity-40"
                >
                  {elsewhere ? 'Déjà posé' : 'Poser'}
                </button>
              ) : price ? (
                <button
                  type="button"
                  disabled={busy || missing > 0}
                  onClick={() => void buy(f)}
                  className="flex min-h-8 items-center gap-1 rounded-full bg-fg px-3 text-xs font-semibold text-bg disabled:opacity-40"
                  title={missing > 0 ? `Il te manque ${formatAmount(missing)} ${CURRENCY_LABEL[price.currency].many}` : undefined}
                >
                  <Amount price={price} size={12} />
                </button>
              ) : (
                <span className="text-[11px] text-muted">{f.vip ? 'Réservé aux VIP' : 'Coffres'}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TrophyInfo({ trophy }: { trophy: LoungeTrophy }) {
  return (
    <div className="flex items-center gap-4">
      <span className="flex h-24 w-20 shrink-0 items-end justify-center rounded-xl bg-[#160b26] p-2">
        <TrophyArt shape={trophy.shape} tier={trophy.tier} className="h-full w-auto" />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-semibold">{trophy.name}</span>
        <span className="text-sm text-muted">{trophy.description}</span>
        <span className="text-xs font-medium text-muted">Trophée {TROPHY_TIER_LABEL[trophy.tier]}</span>
      </span>
    </div>
  );
}

/** Étagère à trophées : une place à la fois, parmi les succès obtenus. */
function TrophyPicker({
  view,
  slot,
  onSlot,
  onPlace,
  saving,
}: {
  view: LoungeView;
  slot: TrophySlot;
  onSlot: (slot: TrophySlot) => void;
  onPlace: (slot: TrophySlot, achievement: string | null) => void;
  saving: boolean;
}) {
  const [unlocked, setUnlocked] = useState<Set<string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    accountApi.achievements().then(
      (a) => setUnlocked(new Set(a.achievements.filter((x) => x.unlockedAt).map((x) => x.key))),
      (err: unknown) => setError(errorMessage(err)),
    );
  }, []);
  const all = useMemo(() => allTrophies(), []);
  const current = view.trophies.find((t) => t.slot === slot) ?? null;
  const locked = VIP_TROPHY_SLOTS.includes(slot) && !view.vip;
  const tierRank = { diamond: 0, gold: 1, silver: 2, bronze: 3 } as const;
  const list = all.filter((t) => unlocked?.has(t.achievement)).sort((a, b) => tierRank[a.tier] - tierRank[b.tier]);
  const shown = new Map(view.trophies.map((t) => [t.achievement, t.slot]));
  const slotIndex = (s: TrophySlot) => TROPHY_SHELF_ORDER.indexOf(s) + 1;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Expose tes plus beaux succès : 5 places, 7 pour un VIP. Le métal dépend de la difficulté du succès.</p>
      <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1" role="tablist" aria-label="Place sur l’étagère">
        {TROPHY_SHELF_ORDER.map((s) => {
          const vipOnly = VIP_TROPHY_SLOTS.includes(s);
          return (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={slot === s}
              onClick={() => onSlot(s)}
              className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-medium ${slot === s ? 'bg-fg text-bg' : 'border border-line text-muted hover:text-fg'}`}
            >
              {vipOnly ? `VIP ${slotIndex(s)}` : `Place ${slotIndex(s)}`}
            </button>
          );
        })}
      </div>
      {locked && <Notice>Cette place est réservée aux membres VIP.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {!unlocked && !error && <Notice>Chargement de tes succès…</Notice>}
      {unlocked && !locked && (
        <>
          {current && (
            <button type="button" disabled={saving} onClick={() => onPlace(slot, null)} className="min-h-11 rounded-xl border border-line text-sm font-medium hover:bg-bg">
              Retirer « {current.name} »
            </button>
          )}
          {list.length === 0 ? (
            <Notice>
              Pas encore de succès : joue pour en débloquer.{' '}
              <Link to="/compte" className="underline">
                Voir mes succès
              </Link>
            </Notice>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {list.map((t) => {
                const at = shown.get(t.achievement);
                return (
                  <li key={t.achievement}>
                    <button
                      type="button"
                      disabled={saving || at === slot}
                      onClick={() => onPlace(slot, t.achievement)}
                      className={`flex w-full flex-col items-center gap-1 rounded-xl border-2 p-2 text-center ${at === slot ? 'border-accent' : 'border-line hover:bg-bg'}`}
                      aria-label={`${t.name}, trophée ${TROPHY_TIER_LABEL[t.tier]}`}
                    >
                      <span className="flex h-16 w-full items-end justify-center rounded-lg bg-[#160b26] p-1">
                        <TrophyArt shape={t.shape} tier={t.tier} className="h-full w-auto" />
                      </span>
                      <span className="line-clamp-2 text-xs font-semibold">{t.name}</span>
                      <span className="text-[11px] text-muted">{at ? (at === slot ? 'Ici' : 'Déplacer ici') : TROPHY_TIER_LABEL[t.tier]}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
