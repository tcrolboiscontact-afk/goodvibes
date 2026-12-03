import {
  COSMETIC_KINDS,
  DEFAULT_AVATAR,
  CURRENCY_LABEL,
  EQUIPPABLE_KINDS,
  KIND_LABEL,
  RARITY_LABEL,
  achievementFor,
  chestOnly,
  cosmeticId,
  findPodium,
  formatAmount,
  priceOf,
  RARITIES,
  rarityRank,
  visibleCosmetics,
  type AccountAchievements,
  type AnyCosmetic,
  type CompositionItem,
  type CosmeticKind,
  type EquippableKind,
  type EquippedCosmetics,
  type Rarity,
  type ShopState,
} from '@musicover/shared';
import { AvatarPieceThumb, AvatarView } from '../avatar/AvatarView.js';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { accountApi } from '../../lib/account.js';
import { errorMessage } from '../../lib/api.js';
import { useInView } from '../../lib/inView.js';
import { haptic } from '../../lib/motion.js';
import { shopApi, useShop } from '../../lib/shop.js';
import { Avatar } from '../Avatar.js';
import { StyledName, TitleTag } from '../PlayerName.js';
import { Card, Notice } from '../ui.js';
import { BannerRow, colorVars } from './Banner.js';
import { Amount, CurrencyIcon } from './Currency.js';
import { EmoteArt } from './EmoteArt.js';
import { DecorThumb, LoungeScene } from '../lounge/LoungeScene.js';
import { FurnitureThumb } from '../lounge/Furniture.js';
import '../../lounge.css';
import { Link } from 'react-router';

// Les animations de podium (canvas) ne se chargent qu'à la première ouverture d'un aperçu.
import { safeLazy } from '../../lib/safeLazy.js';

const PodiumEffect = safeLazy(() => import('./PodiumEffect.js'));

const KINDS: CosmeticKind[] = ['banner', 'frame', 'podium', 'emote', 'nameEffect', 'title', 'decor', 'furniture', 'avatar'];

type KindFilter = CosmeticKind | 'all';
type OwnFilter = 'all' | 'mine' | 'forSale' | 'locked';

const RARITY_RING: Record<Rarity, string> = {
  common: 'border-line',
  rare: 'border-cyan-500/50',
  epic: 'border-violet-500/60',
  legendary: 'border-amber-400/70',
  mythic: 'border-transparent mc-card-mythic',
};
const RARITY_TEXT: Record<Rarity, string> = {
  common: 'text-muted',
  rare: 'text-cyan-700 dark:text-cyan-300',
  epic: 'text-violet-700 dark:text-violet-300',
  legendary: 'text-amber-700 dark:text-amber-300',
  mythic: 'text-fuchsia-700 dark:text-fuchsia-300',
};

interface Me {
  nickname: string;
  photoUrl: string | null;
  composition: CompositionItem[];
}

type Status =
  | { kind: 'equipped' }
  | { kind: 'owned' }
  | { kind: 'forSale'; price: NonNullable<ReturnType<typeof priceOf>> }
  | { kind: 'locked'; achievement: string; progress: string | null };

const equippable = (k: CosmeticKind): k is EquippableKind => (EQUIPPABLE_KINDS as readonly string[]).includes(k);

function PadlockIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" stroke="none" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5 10 17 19 7" />
    </svg>
  );
}

/** Badge d'état, toujours dans le coin : possédé (coche), à vendre (étiquette de prix), verrouillé (cadenas). */
function StatusBadge({ status, friend }: { status: Status; friend?: boolean }) {
  const base = 'absolute top-2 right-2 z-10 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold shadow';
  if (status.kind === 'equipped')
    return (
      <span className={`${base} bg-accent text-white`}>
        <CheckIcon /> Équipé
      </span>
    );
  if (status.kind === 'owned')
    return (
      <span className={`${base} bg-success text-white dark:text-black`}>
        <CheckIcon /> {friend ? 'Débloqué' : 'À toi'}
      </span>
    );
  if (friend)
    return (
      <span className={`${base} bg-black/75 text-white`}>
        <PadlockIcon /> Pas encore
      </span>
    );
  if (status.kind === 'forSale')
    return (
      <span className={`${base} bg-black/75 text-white`}>
        <Amount price={status.price} size={14} />
      </span>
    );
  return (
    <span className={`${base} bg-black/75 text-white`}>
      <PadlockIcon /> {status.kind === 'locked' && (status.achievement === 'VIP' || status.achievement === 'Coffres') ? status.achievement : 'Succès'}
    </span>
  );
}

/** Aperçu d'un cosmétique, appliqué au profil du joueur (même non débloqué : pour donner envie). */
export function Preview({ c, me, big = false }: { c: AnyCosmetic; me: Me; big?: boolean }) {
  switch (c.kind) {
    case 'title':
      return <TitleTag titleKey={c.key} size={big ? 'lg' : 'sm'} />;
    case 'nameEffect':
      return (
        <span className={`${big ? 'text-3xl' : 'text-xl'} max-w-full truncate`}>
          <StyledName nickname={me.nickname} effect={c.key} />
        </span>
      );
    case 'banner':
      return (
        <BannerRow bannerKey={c.key} className={`flex w-full items-center gap-2 px-3 ${big ? 'min-h-20' : 'min-h-14'}`}>
          <Avatar nickname={me.nickname} photoUrl={me.photoUrl} composition={me.composition} size={big ? 48 : 34} />
          <span className={`truncate font-semibold ${big ? 'text-lg' : 'text-sm'}`}>{me.nickname}</span>
        </BannerRow>
      );
    case 'frame':
      return <Avatar nickname={me.nickname} photoUrl={me.photoUrl} composition={me.composition} size={big ? 120 : 56} frame={c.key} />;
    case 'emote':
      return <EmoteArt emoteKey={c.key} size={big ? 72 : 36} loop />;
    case 'avatar': {
      // En grand : la pièce essayée sur l'avatar par défaut ; en vignette : la pièce seule.
      if (big) return <AvatarView config={{ ...DEFAULT_AVATAR, [c.layer]: c.key }} crop="full" className="h-56" />;
      if (c.layer === 'body') return <span className="size-20 rounded-full border border-line" style={{ background: c.swatch }} />;
      return <AvatarPieceThumb file={c.layer === 'hair' ? `${c.file}-front` : c.file} bbox={c.bbox} hairColor={c.layer === 'hair' ? DEFAULT_AVATAR.hairColor : undefined} className="size-20 rounded-lg" />;
    }
    case 'furniture':
      return (
        <span className={`flex w-full items-center justify-center rounded-lg bg-[#160b26] ${big ? 'h-56 p-4' : 'h-full p-1.5'}`}>
          <FurnitureThumb item={c} className="h-full w-auto max-w-full" />
        </span>
      );
    case 'decor':
      // Vignette figée (aucune animation) ; en grand, le décor vit.
      return big ? <LoungeScene decor={c.key} cards={[]} vip={false} className="w-full" /> : <DecorThumb decor={c.key} />;
    case 'podium': {
      const p = findPodium(c.key);
      return (
        <span
          className="flex h-full w-full items-center justify-center rounded-lg text-xs font-medium text-white"
          style={{ ...colorVars(p?.colors), background: 'radial-gradient(circle at 50% 70%, var(--c2), var(--c1) 45%, #0b0716 80%)' }}
        >
          <span className="rounded-full bg-black/45 px-2 py-1">Voir l’animation</span>
        </span>
      );
    }
  }
}

function ItemCard({
  c,
  me,
  status,
  onOpen,
  showKind,
  friend,
}: {
  c: AnyCosmetic;
  me: Me;
  status: Status;
  onOpen: () => void;
  showKind: boolean;
  friend?: boolean;
}) {
  const [ref, visible] = useInView<HTMLButtonElement>();
  const mine = status.kind === 'equipped' || status.kind === 'owned';
  return (
    <li className="flex min-w-0">
      <button
        ref={ref}
        type="button"
        onClick={onOpen}
        data-paused={visible ? undefined : ''}
        aria-label={`${c.label}, ${RARITY_LABEL[c.rarity]}, ${
          status.kind === 'equipped'
            ? 'équipé'
            : status.kind === 'owned'
              ? 'à toi'
              : status.kind === 'forSale'
                ? `${formatAmount(status.price.amount)} ${CURRENCY_LABEL[status.price.currency].many}`
                : 'verrouillé'
        }`}
        className={`relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-xl border-2 bg-bg text-left transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-accent ${RARITY_RING[c.rarity]} ${
          status.kind === 'equipped' ? 'ring-2 ring-accent' : ''
        }`}
      >
        <StatusBadge status={status} friend={friend} />
        <span className={`flex h-24 shrink-0 items-center justify-center overflow-hidden px-2 ${c.kind === 'podium' ? 'p-2' : ''}`}>
          <Preview c={c} me={me} />
        </span>
        {/* Pied de carte sur deux lignes fixes : toutes les cartes ont la même taille. */}
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 border-t border-line px-3 py-2">
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
            {!mine && status.kind === 'locked' && (
              <span className="shrink-0 text-muted">
                <PadlockIcon size={12} />
              </span>
            )}
            <span className="truncate">{c.label}</span>
          </span>
          <span className={`truncate text-xs font-medium ${RARITY_TEXT[c.rarity]}`}>
            {RARITY_LABEL[c.rarity]}
          </span>
          {showKind && <span className="truncate text-xs text-muted">{KIND_LABEL[c.kind].one}</span>}
        </span>
      </button>
    </li>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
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
        className="mc-slide-up flex max-h-[92dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button ref={closeRef} type="button" onClick={onClose} className="min-h-10 rounded-full px-3 text-sm text-muted hover:text-fg">
            Fermer
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Collection d'un ami, en lecture seule. */
export interface FriendCollection {
  owned: string[];
  equipped: EquippedCosmetics;
  achievements: AccountAchievements;
}

interface Props {
  me: Me;
  /** Appelé après un changement d'équipement (rafraîchit l'en-tête du compte). */
  onEquipped?: () => void;
  /** Profil d'un ami : sa collection, sans achat ni équipement. */
  friend?: FriendCollection;
  /**
   * shop : seulement ce qui n'est pas encore à toi ; wardrobe : seulement ce qui est à toi, pour
   * l'équiper (demande de Tim, 02/12/2026). Sans mode : tout (profil d'un ami).
   */
  mode?: 'shop' | 'wardrobe';
}

const selectClass = 'min-h-10 rounded-full border border-line bg-bg px-3 text-sm';

/**
 * Style et boutique (demande de Tim, 01/12/2026) : tous les cosmétiques sont visibles, même ceux
 * qu'on n'a pas, avec un aperçu sur son propre profil. Un badge distingue ce qui est à toi (coche),
 * ce qui s'achète (prix) et ce qui se gagne par un succès (cadenas). Le serveur fixe prix et soldes.
 */
export default function StyleShop({ me, onEquipped, friend, mode }: Props) {
  const shop = useShop(!friend);
  const [achievements, setAchievements] = useState<AccountAchievements | null>(friend?.achievements ?? null);
  const [kind, setKind] = useState<KindFilter>('all');
  const [rarity, setRarity] = useState<'all' | (typeof RARITIES)[number]>('all');
  const [own, setOwn] = useState<OwnFilter>(friend ? 'mine' : 'all');
  const [rarestFirst, setRarestFirst] = useState(true);
  const [open, setOpen] = useState<AnyCosmetic | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [replay, setReplay] = useState(0);

  useEffect(() => {
    if (!friend) accountApi.achievements().then(setAchievements, () => setAchievements(null));
  }, [friend]);

  if (!friend && shop.loading && !shop.state) return <Notice>Chargement de la boutique…</Notice>;
  if (!friend && !shop.state)
    return (
      <Notice tone="error">
        {shop.error ?? 'Boutique indisponible.'}{' '}
        <button type="button" className="underline" onClick={() => void shop.reload()}>
          Réessayer
        </button>
      </Notice>
    );

  const state: ShopState = friend
    ? { wallet: { gold: 0, diamond: 0 }, owned: friend.owned, equipped: friend.equipped, daily: { earned: { gold: 0, diamond: 0 }, cap: { gold: 0, diamond: 0 } } }
    : shop.state!;
  const owned = new Set(state.owned);
  const { equipped, wallet } = state;
  const progress = new Map(achievements?.achievements.map((a) => [a.key, a]) ?? []);

  const statusOf = (c: AnyCosmetic): Status => {
    if (owned.has(cosmeticId(c.kind, c.key))) {
      return equippable(c.kind) && equipped[c.kind] === c.key ? { kind: 'equipped' } : { kind: 'owned' };
    }
    const price = priceOf(c);
    if (price) return { kind: 'forSale', price };
    // Exclusivité VIP (demande de Tim, 02/12/2026) : possédée tant que le statut est actif.
    if (c.vip) return { kind: 'locked', achievement: 'VIP', progress: null };
    // Pièce de coffre (02/12/2026) : seulement en ouvrant des coffres.
    if (chestOnly(c)) return { kind: 'locked', achievement: 'Coffres', progress: null };
    const a = achievementFor(c.kind, c.key);
    const p = a ? progress.get(a.key) : undefined;
    return { kind: 'locked', achievement: a ? `${a.name} : ${a.description}` : 'Exclusivité', progress: p && a && a.target > 1 ? `${p.current} / ${p.target}` : null };
  };

  async function equip(next: Partial<EquippedCosmetics>) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const previous = state.equipped;
    shop.setState({ ...state, equipped: { ...state.equipped, ...next } });
    try {
      await accountApi.equip(next as EquippedCosmetics);
      onEquipped?.();
    } catch (err) {
      shop.setState({ ...state, equipped: previous });
      setMessage(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function buy(c: AnyCosmetic) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await shopApi.purchase(c.kind, c.key);
      haptic([12, 40, 12]);
      shop.setState({ ...state, wallet: res.wallet, owned: res.owned });
      setMessage(`${c.label} est à toi.`);
    } catch (err) {
      setMessage(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // Filtres : catégorie, rareté, possession ; tri par rareté (les plus rares d'abord par défaut).
  const all = kind === 'all' ? COSMETIC_KINDS.flatMap((k) => visibleCosmetics(k, owned)) : visibleCosmetics(kind, owned);
  const pool =
    mode === 'shop'
      ? all.filter((c) => !owned.has(cosmeticId(c.kind, c.key)))
      : mode === 'wardrobe'
        ? all.filter((c) => owned.has(cosmeticId(c.kind, c.key)))
        : all;
  const items = pool
    .filter((c) => rarity === 'all' || c.rarity === rarity)
    .filter((c) => {
      if (own === 'all') return true;
      const st = statusOf(c).kind;
      return own === 'mine' ? st === 'owned' || st === 'equipped' : st === own;
    })
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (rarestFirst ? -1 : 1) * (rarityRank(a.c.rarity) - rarityRank(b.c.rarity)) || a.i - b.i)
    .map((x) => x.c);
  const ownedCount = all.filter((c) => owned.has(cosmeticId(c.kind, c.key))).length;
  const status = open ? statusOf(open) : null;
  const missing =
    status?.kind === 'forSale' ? Math.max(0, status.price.amount - wallet[status.price.currency]) : 0;

  return (
    <Card className="flex min-w-0 flex-col gap-4 lg:col-span-2">
      <div id="garde-robe" className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-medium">{friend ? 'Collection' : mode === 'wardrobe' ? 'Ma garde-robe' : 'Boutique'}</h2>
          <p className="text-xs text-muted">
            {friend
              ? `${ownedCount} cosmétiques débloqués. Touche-en un pour le voir en grand.`
              : mode === 'wardrobe'
                ? 'Ce qui est à toi. Touche un cosmétique pour l’équiper : il se voit en partie par tous les joueurs.'
                : 'Ce que tu n’as pas encore. Touche un cosmétique pour l’essayer sur ton profil.'}
          </p>
        </div>
        {!friend && mode !== 'wardrobe' && (
          <div className="flex items-center gap-3 rounded-xl bg-bg px-3 py-2 text-base font-semibold" aria-label="Mes Disques">
            <Amount price={{ currency: 'gold', amount: wallet.gold }} size={20} />
            <Amount price={{ currency: 'diamond', amount: wallet.diamond }} size={20} />
          </div>
        )}
      </div>
      {!friend && mode !== 'wardrobe' && (
        <p className="-mt-2 text-xs text-muted">
          Gagnés en partie aujourd’hui : {formatAmount(state.daily.earned.gold)} / {formatAmount(state.daily.cap.gold)}{' '}
          <CurrencyIcon currency="gold" size={12} /> · {state.daily.earned.diamond} / {state.daily.cap.diamond}{' '}
          <CurrencyIcon currency="diamond" size={12} />. Les succès rapportent en plus.
        </p>
      )}

      {/* Carte de joueur avec tout ce qui est équipé. */}
      <BannerRow bannerKey={equipped.banner} className="flex min-h-20 items-center gap-3 rounded-xl bg-bg px-3 py-3">
        <Avatar nickname={me.nickname} photoUrl={me.photoUrl} composition={me.composition} size={52} frame={equipped.frame} />
        <span className="flex min-w-0 flex-col items-start gap-1">
          <span className="max-w-full truncate text-xl">
            <StyledName nickname={me.nickname} effect={equipped.nameEffect} vip={equipped.vip} />
          </span>
          <TitleTag titleKey={equipped.title} size="sm" />
        </span>
      </BannerRow>
      {message && <Notice>{message}</Notice>}

      <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1" role="tablist" aria-label="Catégories de cosmétiques">
        {(['all', ...KINDS] as KindFilter[]).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => setKind(k)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-medium transition ${
              kind === k ? 'bg-fg text-bg' : 'border border-line text-muted hover:text-fg'
            }`}
          >
            {k === 'all' ? 'Tout' : KIND_LABEL[k].many}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtres">
        <select className={selectClass} value={rarity} onChange={(e) => setRarity(e.target.value as typeof rarity)} aria-label="Rareté">
          <option value="all">Toutes les raretés</option>
          {RARITIES.map((r) => (
            <option key={r} value={r}>
              {RARITY_LABEL[r]}
            </option>
          ))}
        </select>
        {mode !== 'wardrobe' && (
          <select className={selectClass} value={own} onChange={(e) => setOwn(e.target.value as OwnFilter)} aria-label="Possession">
            <option value="all">{friend ? 'Tout le catalogue' : 'Tout'}</option>
            {mode !== 'shop' && <option value="mine">{friend ? 'Débloqués' : 'À moi'}</option>}
            {!friend && <option value="forSale">À acheter</option>}
            {!friend && <option value="locked">Succès à débloquer</option>}
          </select>
        )}
        <button type="button" className={`${selectClass} font-medium`} onClick={() => setRarestFirst((v) => !v)} aria-pressed={rarestFirst}>
          {rarestFirst ? 'Plus rares d’abord' : 'Plus communs d’abord'}
        </button>
      </div>
      <p className="text-xs text-muted">
        {items.length} affichés · {ownedCount} / {all.length} {friend ? 'débloqués' : 'à toi'}
        {!friend && kind === 'emote' ? ' · tes emotes s’ajoutent au bouton Réagir en partie' : ''}
        {kind === 'podium' ? ' · jouée quand on est champion' : ''}
      </p>

      {items.length === 0 && (
        <p className="py-6 text-center text-sm text-muted">
          {mode === 'wardrobe' && pool.length === 0
            ? 'Rien ici pour l’instant : achète en boutique ou débloque des succès.'
            : mode === 'shop' && pool.length === 0
              ? 'Tu as déjà tout ! Bravo.'
              : 'Rien avec ces filtres.'}
        </p>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {items.map((c) => (
          <ItemCard
            key={`${c.kind}:${c.key}`}
            c={c}
            me={me}
            status={statusOf(c)}
            showKind={kind === 'all'}
            friend={!!friend}
            onOpen={() => (setOpen(c), setReplay((n) => n + 1))}
          />
        ))}
      </ul>

      {open && status && (
        <Sheet title={open.label} onClose={() => setOpen(null)}>
          <div
            className={`relative flex min-h-40 items-center justify-center overflow-hidden rounded-2xl ${
              open.kind === 'podium' ? 'aspect-video bg-[#0b0716]' : 'bg-bg p-4'
            }`}
          >
            {open.kind === 'podium' ? (
              <>
                <Suspense fallback={null}>
                  <PodiumEffect key={replay} podiumKey={open.key} contained durationMs={6000} />
                </Suspense>
                <span className="relative flex flex-col items-center gap-2 text-white">
                  <Avatar nickname={me.nickname} photoUrl={me.photoUrl} composition={me.composition} size={72} frame={equipped.frame} />
                  <span className="font-semibold">
                    <StyledName nickname={me.nickname} effect={equipped.nameEffect} vip={equipped.vip} />
                  </span>
                  <span className="h-8 w-28 rounded-t-lg bg-amber-400 text-center font-bold leading-8 text-black">1er</span>
                </span>
              </>
            ) : (
              <Preview c={open} me={me} big />
            )}
          </div>
          <p className="text-sm">
            <span className={`font-semibold ${RARITY_TEXT[open.rarity]}`}>{RARITY_LABEL[open.rarity]}</span> ·{' '}
            {KIND_LABEL[open.kind].one}
            {'description' in open && open.description ? ` · ${open.description}` : ''}
          </p>
          {open.kind === 'podium' && (
            <button type="button" className="self-start text-sm text-accent underline" onClick={() => setReplay((n) => n + 1)}>
              Rejouer l’animation
            </button>
          )}

          {friend && (
            <p className="text-sm text-muted">
              {status.kind === 'equipped' ? 'Équipé en ce moment.' : status.kind === 'owned' ? 'Débloqué.' : 'Pas encore débloqué.'}
            </p>
          )}
          {!friend && (status.kind === 'owned' || status.kind === 'equipped') &&
            (equippable(open.kind) ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void equip({ [open.kind]: status.kind === 'equipped' ? null : open.key })}
                className="min-h-12 rounded-xl bg-fg px-4 font-semibold text-bg disabled:opacity-50"
              >
                {status.kind === 'equipped' ? 'Retirer' : 'Équiper'}
              </button>
            ) : open.kind === 'avatar' ? (
              <Link to="/avatar" className="flex min-h-12 items-center justify-center rounded-xl bg-fg px-4 font-semibold text-bg">
                L’essayer sur mon avatar
              </Link>
            ) : open.kind === 'decor' || open.kind === 'furniture' ? (
              <Link to="/salle" className="flex min-h-12 items-center justify-center rounded-xl bg-fg px-4 font-semibold text-bg">
                {open.kind === 'furniture' ? 'Le poser dans Ma salle' : 'L’installer dans Ma salle'}
              </Link>
            ) : (
              <Notice>Cette emote est dans ton bouton Réagir pendant les parties.</Notice>
            ))}

          {!friend && status.kind === 'forSale' && (
            <>
              <button
                type="button"
                disabled={busy || missing > 0}
                onClick={() => void buy(open)}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-fg px-4 font-semibold text-bg disabled:opacity-50"
              >
                Acheter pour <Amount price={status.price} size={18} />
              </button>
              {missing > 0 && (
                <p className="text-center text-xs text-muted">
                  Il te manque {formatAmount(missing)} {CURRENCY_LABEL[status.price.currency].many}. Joue connecté pour en gagner.
                </p>
              )}
            </>
          )}

          {!friend && status.kind === 'locked' && (
            <div className="flex items-start gap-2 rounded-xl border border-line p-3 text-sm">
              <span className="mt-0.5 text-muted">
                <PadlockIcon size={16} />
              </span>
              <span className="flex flex-col gap-0.5">
                <span>
                  {open.vip
                    ? 'Exclusivité VIP : réservée aux membres VIP, tant que l’abonnement est actif.'
                    : chestOnly(open)
                      ? 'Seulement dans les coffres : gagne une partie en ligne pour en remporter un.'
                      : `Exclusivité : se débloque avec le succès « ${status.achievement} ».`}
                </span>
                {status.progress && <span className="text-xs text-muted">Progression : {status.progress}</span>}
              </span>
            </div>
          )}
          {message && <p className="text-center text-sm" role="status">{message}</p>}
        </Sheet>
      )}
    </Card>
  );
}

