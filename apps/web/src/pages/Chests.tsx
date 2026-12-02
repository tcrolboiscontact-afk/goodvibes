import {
  CHEST_RULES,
  CHEST_SOURCE_LABEL,
  KIND_LABEL,
  RARITY_LABEL,
  findCosmetic,
  formatAmount,
  type ChestLoot,
  type ChestsState,
} from '@musicover/shared';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import '../chests.css';
import { ChestArt } from '../components/chests/ChestArt.js';
import { Preview } from '../components/cosmetics/StyleShop.js';
import { CurrencyIcon } from '../components/cosmetics/Currency.js';
import { TrackCard } from '../components/online/TrackCard.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { Notice, Screen } from '../components/ui.js';
import { useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { chestsApi } from '../lib/chests.js';
import { haptic, prefersReducedMotion } from '../lib/motion.js';

type Phase = 'idle' | 'shake' | 'open' | 'reveal';

/** Étincelles : 10 directions fixes (pas d'aléa à chaque rendu). */
const SPARKS = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2 + 0.3;
  const r = 90 + (i % 3) * 26;
  return { x: `${Math.round(Math.cos(a) * r)}px`, y: `${Math.round(Math.sin(a) * r - 30)}px`, d: `${(i % 4) * 0.04}s`, c: ['#fde68a', '#f472b6', '#67e8f9', '#fbbf24'][i % 4]! };
});

const RARITY_RING = {
  common: 'border-line',
  rare: 'border-cyan-500/60',
  epic: 'border-violet-500/70',
  legendary: 'border-amber-400/80',
  mythic: 'border-fuchsia-400',
} as const;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function usePageHidden(): boolean {
  const [hidden, setHidden] = useState(typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return hidden;
}

/** Où l'utiliser : salle, avatar ou garde-robe. */
function lootLink(kind: string): { to: string; label: string } {
  if (kind === 'furniture') return { to: '/salle', label: 'Poser dans ma salle' };
  if (kind === 'decor') return { to: '/salle', label: 'Installer dans ma salle' };
  if (kind === 'avatar') return { to: '/avatar', label: 'Essayer sur mon avatar' };
  if (kind === 'emote') return { to: '/compte?onglet=garde-robe', label: 'Voir ma garde-robe' };
  return { to: '/compte?onglet=garde-robe', label: 'Équiper' };
}

function LootList({ loot, me }: { loot: ChestLoot; me: { nickname: string; photoUrl: string | null } }) {
  const c = loot.cosmetic ? findCosmetic(loot.cosmetic.kind, loot.cosmetic.key) : null;
  const link = lootLink(loot.cosmetic?.kind ?? '');
  let i = 0;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {c && (
        <li className={`ch-loot flex items-center gap-3 rounded-2xl border-2 bg-surface p-3 sm:col-span-2 ${RARITY_RING[c.rarity]}`} style={{ ['--i' as string]: i++ }}>
          <span className="flex h-24 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-bg">
            <Preview c={c} me={{ ...me, composition: [] }} />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs text-muted">{KIND_LABEL[c.kind].one}</span>
            <span className="truncate font-semibold">{c.label}</span>
            <span className="text-xs font-medium">{RARITY_LABEL[c.rarity]}</span>
            <Link to={link.to} className="mt-1 text-sm underline">
              {link.label}
            </Link>
          </span>
        </li>
      )}
      <li className="ch-loot flex items-center gap-3 rounded-2xl border-2 border-amber-400/60 bg-surface p-3" style={{ ['--i' as string]: i++ }}>
        <CurrencyIcon currency="gold" size={36} />
        <span className="flex flex-col">
          <span className="text-xl font-bold">+{formatAmount(loot.gold)}</span>
          <span className="text-xs text-muted">Disques dorés{loot.cardCount > 1 ? ', doublon compris' : ''}</span>
        </span>
      </li>
      {loot.diamond > 0 && (
        <li className="ch-loot flex items-center gap-3 rounded-2xl border-2 border-cyan-400/60 bg-surface p-3" style={{ ['--i' as string]: i++ }}>
          <CurrencyIcon currency="diamond" size={36} />
          <span className="flex flex-col">
            <span className="text-xl font-bold">+{formatAmount(loot.diamond)}</span>
            <span className="text-xs text-muted">Disques de diamant</span>
          </span>
        </li>
      )}
      {loot.card && (
        <li className="ch-loot flex flex-col items-center gap-2 rounded-2xl border-2 border-line bg-surface p-3 sm:col-span-2" style={{ ['--i' as string]: i++ }}>
          <span className="w-40">
            <TrackCard card={loot.card} count={loot.cardCount} size="sm" reveal />
          </span>
          <span className="text-xs text-muted">{loot.cardCount > 1 ? `Carte en double (${loot.cardCount} exemplaires)` : 'Nouvelle carte pour ta collection'}</span>
        </li>
      )}
    </ul>
  );
}

/**
 * Coffres (demande de Tim, 02/12/2026) : gagnés en remportant une partie en ligne. On touche le
 * coffre, il tremble pendant que le serveur tire le contenu, s'ouvre, puis le butin arrive.
 */
export function ChestsPage() {
  const { account, googleEnabled, loading } = useAccount();
  const [state, setState] = useState<ChestsState | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [loot, setLoot] = useState<ChestLoot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hidden = usePageHidden();
  const busy = useRef(false);
  const lootRef = useRef<HTMLElement | null>(null);
  // Téléphone : le butin est sous le coffre, on le fait venir à l'écran.
  useEffect(() => {
    if (phase === 'reveal' && loot && window.matchMedia('(max-width: 1023px)').matches) {
      setTimeout(() => lootRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' }), 350);
    }
  }, [phase, loot]);

  useEffect(() => {
    if (!account) return;
    chestsApi.list().then(setState, (err: unknown) => setError(errorMessage(err)));
  }, [account]);

  if (!loading && !account) {
    return (
      <Screen width="wide">
        <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
        <Notice>
          Connecte-toi pour ouvrir tes coffres.{' '}
          <Link to="/connexion" className="underline">
            Se connecter
          </Link>
        </Notice>
      </Screen>
    );
  }

  const next = state?.chests[0] ?? null;

  async function open() {
    if (!next || busy.current) return;
    busy.current = true;
    setError(null);
    setLoot(null);
    const reduced = prefersReducedMotion();
    setPhase('shake');
    haptic(15);
    try {
      const [res] = await Promise.all([chestsApi.open(next.id), wait(reduced ? 0 : 900)]);
      setPhase('open');
      haptic([20, 40, 30]);
      await wait(reduced ? 0 : 650);
      setLoot(res.loot);
      setPhase('reveal');
      setState((s) =>
        s ? { chests: s.chests.slice(1), opened: [{ ...next, openedAt: new Date().toISOString(), loot: res.loot }, ...s.opened].slice(0, 10) } : s,
      );
    } catch (err) {
      setError(errorMessage(err));
      setPhase('idle');
      chestsApi.list().then(setState, () => undefined);
    } finally {
      busy.current = false;
    }
  }

  function again() {
    setLoot(null);
    setPhase('idle');
  }

  const me = { nickname: account?.nickname ?? '', photoUrl: account?.pictureUrl ?? null };
  const count = state?.chests.length ?? 0;
  const showStage = phase !== 'idle' || count > 0;

  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        <Link to="/compte" className="underline">
          Mon compte
        </Link>
        <Link to="/salle" className="underline">
          Ma salle
        </Link>
        <Link to="/avatar" className="underline">
          Mon avatar
        </Link>
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">Mes coffres</h1>
      {error && <Notice tone="error">{error}</Notice>}
      {!state && !error && <Notice>Chargement…</Notice>}
      {state && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            {showStage ? (
              <div className="ch-stage" data-phase={phase} data-paused={hidden ? '' : undefined}>
                <span className="ch-rays" />
                <span className="ch-burst" />
                {SPARKS.map((s, i) => (
                  <span key={i} className="ch-spark" style={{ ['--x' as string]: s.x, ['--y' as string]: s.y, ['--d' as string]: s.d, background: s.c }} />
                ))}
                <button
                  type="button"
                  onClick={() => void open()}
                  disabled={phase !== 'idle' || !next}
                  aria-label={next ? 'Ouvrir le coffre' : 'Coffre ouvert'}
                  className="relative z-10 rounded-3xl focus-visible:outline-2 focus-visible:outline-amber-300"
                >
                  <ChestArt className="ch-chest" />
                </button>
                {phase === 'idle' && next && (
                  <span className="absolute bottom-3 rounded-full bg-black/55 px-3 py-1 text-sm font-medium text-white">Touche le coffre pour l’ouvrir</span>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-3xl bg-surface p-6 text-center">
                <ChestArt className="ch-mini w-28 opacity-60 grayscale" />
                <p className="font-medium">Aucun coffre à ouvrir.</p>
                <p className="text-sm text-muted">
                  Gagne une partie en ligne à plusieurs pour remporter un coffre. Seul, tu as une petite chance d’en trouver un ({CHEST_RULES.soloChancePerMille / 10} %).
                </p>
                <Link to="/en-ligne" className="rounded-full bg-fg px-4 py-2 text-sm font-semibold text-bg">
                  Jouer en ligne
                </Link>
              </div>
            )}
            <p className="text-center text-sm text-muted">
              {count === 0 ? 'Plus de coffre en attente.' : count === 1 ? '1 coffre à ouvrir' : `${count} coffres à ouvrir`}
              {next && phase === 'idle' && ` · ${CHEST_SOURCE_LABEL[next.source]}`}
            </p>
            {phase === 'reveal' && (
              <button type="button" onClick={again} className="min-h-12 rounded-xl bg-fg px-4 font-semibold text-bg">
                {count > 0 ? 'Ouvrir le suivant' : 'Fermer'}
              </button>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            {phase === 'reveal' && loot && (
              <section ref={lootRef} aria-live="polite" className="flex scroll-mt-4 flex-col gap-3">
                <h2 className="text-lg font-semibold">Dans ton coffre</h2>
                <LootList loot={loot} me={me} />
              </section>
            )}
            {phase !== 'reveal' && (
              <section className="flex flex-col gap-2 rounded-2xl border border-line p-4 text-sm">
                <h2 className="font-semibold">Ce qu’il y a dans un coffre</h2>
                <ul className="list-disc pl-5 text-muted">
                  <li>
                    Toujours des Disques dorés ({CHEST_RULES.gold.min} à {CHEST_RULES.gold.max}).
                  </li>
                  <li>
                    {CHEST_RULES.cosmeticPct} % de chances d’un objet que tu n’as pas : décor, pièce d’avatar, contour, bannière… dont des pièces qu’on ne trouve que dans les
                    coffres. Sinon, des Disques de diamant.
                  </li>
                  <li>{CHEST_RULES.cardPct} % de chances d’une carte en plus pour ta collection.</li>
                  <li>Les coffres ne s’achètent pas.</li>
                </ul>
              </section>
            )}
            {state.opened.length > 0 && phase !== 'reveal' && (
              <section className="flex flex-col gap-2">
                <h2 className="font-semibold">Derniers coffres ouverts</h2>
                <ul className="flex flex-col gap-1 text-sm">
                  {state.opened.map((o) => {
                    const c = o.loot.cosmetic ? findCosmetic(o.loot.cosmetic.kind, o.loot.cosmetic.key) : null;
                    const parts = [c ? c.label : null, `${formatAmount(o.loot.gold)} dorés`, o.loot.diamond ? `${o.loot.diamond} diamant${o.loot.diamond > 1 ? 's' : ''}` : null, o.loot.card ? `carte « ${o.loot.card.title} »` : null];
                    return (
                      <li key={o.id} className="flex justify-between gap-3 rounded-lg bg-surface px-3 py-2">
                        <span className="min-w-0 truncate">{parts.filter(Boolean).join(' · ')}</span>
                        <span className="shrink-0 text-xs text-muted">{new Date(o.openedAt).toLocaleDateString('fr-FR')}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}
    </Screen>
  );
}
