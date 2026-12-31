import {
  CARD_RARITIES,
  CARD_RARITY_DEFS,
  GUARANTEED_HIGH_WEIGHTS,
  boostedWeights,
  computeStreak,
  type OnlineStreak,
  GUARANTEED_MID,
  collectionReward,
  isCardRarity,
  musicStyleOf,
  type MusicStyleKey,
  type Amounts,
  type CardRarity,
  type CollectionDetail,
  type CollectionOverview,
  type CollectionSummary,
  type RandomInt,
} from '@musicover/shared';
import { and, desc, eq, getTableColumns, gt, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { credit } from '../accounts/wallet.js';
import { onlineParticipations, onlineTracks, userCards, userProfiles, walletTransactions, type OnlineTrackRow } from '../db/schema.js';
import { DomainError } from '../errors.js';
import type { Db } from '../db/types.js';
import { buildCollectionsAsync, toCardView, toOwnedCard, type Collection } from './collections.js';

/**
 * Cache du catalogue (tirage, collections). Le recharger lit des dizaines de milliers de lignes :
 * au plus toutes les 10 minutes on compte les morceaux, et on ne recharge que si leur nombre a
 * bougé de plus de 5 % (construction en cours), ou une fois par jour. Les mises à jour du
 * catalogue par le serveur appellent `invalidate`.
 */
const POOL_CHECK_MS = 10 * 60_000;
const POOL_MAX_AGE_MS = 24 * 3600_000;
const NO_SOURCES: string[] = [];
const EPOCH = new Date(0);
const yieldLoop = () => new Promise<void>((resolve) => setImmediate(resolve));

export interface OnlineStoreOptions {
  now?: () => Date;
  randomInt: RandomInt;
  /** Hors démonstration : seuls les morceaux avec un extrait sont jouables. */
  requirePreview: boolean;
}

interface PoolCache {
  at: number;
  checkedAt: number;
  tracks: OnlineTrackRow[];
  byRarity: Map<CardRarity, OnlineTrackRow[]>;
  collections: Collection[];
  byTrack: Map<string, Collection[]>;
  byKey: Map<string, Collection>;
  byId: Map<string, OnlineTrackRow>;
}

export interface GrantResult {
  count: number;
  duplicateGold: number;
  completed: Collection[];
}

/** Données persistantes du mode en ligne : catalogue, cartes, participations, gains. */
export function createOnlineStore(db: Db, opts: OnlineStoreOptions) {
  const now = opts.now ?? (() => new Date());
  let cache: PoolCache | null = null;

  /** Chargement en cours : les appels simultanés le partagent (jamais deux copies du catalogue). */
  let loading: Promise<PoolCache> | null = null;

  async function pool(): Promise<PoolCache> {
    if (cache) {
      // Catalogue présent : servi tout de suite, vérifié et rechargé en arrière-plan.
      if (Date.now() - cache.checkedAt >= POOL_CHECK_MS) {
        cache.checkedAt = Date.now();
        void refresh(cache).catch(() => undefined);
      }
      return cache;
    }
    return load();
  }

  async function refresh(current: PoolCache): Promise<void> {
    const drift = Math.abs((await countPlayable()) - current.tracks.length);
    if (Date.now() - current.at >= POOL_MAX_AGE_MS || drift > current.tracks.length * 0.05) await load();
  }

  function load(): Promise<PoolCache> {
    loading ??= loadPool().finally(() => {
      loading = null;
    });
    return loading;
  }

  async function loadPool(): Promise<PoolCache> {
    const where = opts.requirePreview
      ? and(eq(onlineTracks.enabled, true), isNotNull(onlineTracks.previewUrl))
      : eq(onlineTracks.enabled, true);
    // Colonnes utiles seulement (le catalogue compte des dizaines de milliers de morceaux et le
    // serveur gratuit n'a que 512 Mo) : pas de `sources` ni de dates.
    const { sources: _s, createdAt: _c, updatedAt: _u, ...columns } = getTableColumns(onlineTracks);
    const rows = await db.select(columns).from(onlineTracks).where(where);
    await yieldLoop();
    const tracks: OnlineTrackRow[] = rows.map((r) => ({ ...r, sources: NO_SOURCES, createdAt: EPOCH, updatedAt: EPOCH }));
    const byRarity = new Map<CardRarity, OnlineTrackRow[]>();
    for (const t of tracks) {
      const r = isCardRarity(t.rarity) ? t.rarity : 'faceb';
      let list = byRarity.get(r);
      if (!list) byRarity.set(r, (list = []));
      list.push(t);
    }
    await yieldLoop();
    const collections = await buildCollectionsAsync(tracks);
    await yieldLoop();
    const byTrack = new Map<string, Collection[]>();
    for (const c of collections) {
      for (const id of c.trackIds) {
        let list = byTrack.get(id);
        if (!list) byTrack.set(id, (list = []));
        list.push(c);
      }
    }
    await yieldLoop();
    cache = { at: Date.now(), checkedAt: Date.now(), tracks, byRarity, collections, byTrack, byKey: new Map(collections.map((c) => [c.key, c])), byId: new Map(tracks.map((t) => [t.id, t])) };
    return cache;
  }

  function invalidate(): void {
    cache = null;
  }

  /** Taille du catalogue jouable : simple comptage tant que le catalogue n'est pas chargé en mémoire. */
  async function poolSize(): Promise<number> {
    return cache ? cache.tracks.length : countPlayable();
  }

  async function countPlayable(): Promise<number> {
    const where = opts.requirePreview
      ? and(eq(onlineTracks.enabled, true), isNotNull(onlineTracks.previewUrl))
      : eq(onlineTracks.enabled, true);
    const [row] = await db.select({ n: sql<number>`count(*)` }).from(onlineTracks).where(where);
    return Number(row?.n ?? 0);
  }

  /**
   * Tire `count` morceaux (demande de Tim, 02/12/2026) :
   * - au moins un morceau Tube ou plus (Tube 94 %, Classique 5 %, Légende 1 %) ;
   * - au moins deux morceaux Single ou Hit ;
   * - le reste selon les poids de rareté ;
   * - `bonusPct` : bonus de série (Tube, Classique, Légende plus probables).
   * Pas deux fois le même artiste dans une partie tant que c'est possible ; ordre mélangé.
   */
  /** Style musical de chaque morceau (calculé une fois). */
  const styleCache = new Map<string, MusicStyleKey>();
  function styleOfTrack(t: OnlineTrackRow): MusicStyleKey {
    let st = styleCache.get(t.id);
    if (!st) styleCache.set(t.id, (st = musicStyleOf(t.genre, t.themes)));
    return st;
  }

  async function drawTracks(
    count: number,
    bonusPct = 0,
    opts2: { exclude?: ReadonlySet<string>; highBoost?: number; guarantees?: boolean; style?: MusicStyleKey } = {},
  ): Promise<OnlineTrackRow[]> {
    const p = await pool();
    // Partie au style choisi (VIP) : seulement ce style, puis n'importe quel style s'il en manque.
    const wanted = opts2.style;
    const picked: OnlineTrackRow[] = [];
    const usedIds = new Set<string>(opts2.exclude ?? []);
    const usedArtists = new Set<string>();
    const available = (r: CardRarity, strictArtist: boolean, inStyle: boolean) =>
      (p.byRarity.get(r) ?? []).filter(
        (t) => !usedIds.has(t.id) && !t.previewDeadAt && (!strictArtist || !usedArtists.has(t.artist)) && (!inStyle || styleOfTrack(t) === wanted),
      );
    // Essais successifs : artiste différent, puis même artiste ; dans le style choisi, puis tous styles.
    const passes: Array<[boolean, boolean]> = wanted
      ? [
          [true, true],
          [false, true],
          [true, false],
          [false, false],
        ]
      : [
          [true, false],
          [false, false],
        ];
    const pickAmong = (weights: Partial<Record<CardRarity, number>>): boolean => {
      for (const [strict, inStyle] of passes) {
        const candidates = CARD_RARITIES.filter((r) => (weights[r] ?? 0) > 0 && available(r, strict, inStyle).length > 0);
        if (candidates.length === 0) continue;
        const total = candidates.reduce((s, r) => s + (weights[r] ?? 0), 0);
        let roll = opts.randomInt(total);
        let rarity = candidates[0]!;
        for (const r of candidates) {
          roll -= weights[r] ?? 0;
          if (roll < 0) {
            rarity = r;
            break;
          }
        }
        const list = available(rarity, strict, inStyle);
        const track = list[opts.randomInt(list.length)];
        if (!track) continue;
        picked.push(track);
        usedIds.add(track.id);
        usedArtists.add(track.artist);
        return true;
      }
      return false;
    };
    // Bonus de série : multiplie les chances de Tube, Classique et Légende (pas la carte Single/Hit).
    // Manches bonus VIP : Tube, Classique et Légende `highBoost` fois plus probables, sans garantie.
    const boost = opts2.highBoost ?? 1;
    const weightOf = (r: CardRarity) => CARD_RARITY_DEFS[r].drawWeight * (boost > 1 && (r === 'tube' || r === 'classique' || r === 'legende') ? boost : 1);
    const baseWeights = boostedWeights(Object.fromEntries(CARD_RARITIES.map((r) => [r, weightOf(r)])), bonusPct);
    const midWeights = Object.fromEntries(GUARANTEED_MID.rarities.map((r) => [r, CARD_RARITY_DEFS[r].drawWeight]));
    if (opts2.guarantees !== false) {
      if (count > 0) pickAmong(boostedWeights(GUARANTEED_HIGH_WEIGHTS, bonusPct));
      for (let i = 0; i < GUARANTEED_MID.count && picked.length < count; i++) pickAmong(midWeights);
    }
    while (picked.length < count) if (!pickAmong(baseWeights)) break;
    // Mélange (Fisher-Yates) : la carte garantie n'arrive pas toujours en premier.
    for (let i = picked.length - 1; i > 0; i--) {
      const j = opts.randomInt(i + 1);
      [picked[i], picked[j]] = [picked[j]!, picked[i]!];
    }
    return picked;
  }

  /** Début de la dernière partie en ligne du compte. */
  async function lastStart(userId: string): Promise<Date | null> {
    const [row] = await db
      .select({ at: onlineParticipations.startedAt })
      .from(onlineParticipations)
      .where(eq(onlineParticipations.userId, userId))
      .orderBy(desc(onlineParticipations.startedAt))
      .limit(1);
    return row?.at ?? null;
  }

  /**
   * Morceau manquant à la place `slot` d'une collection (carte offerte VIP), avec la part déjà
   * possédée. null : collection ou place inconnue, ou carte déjà possédée.
   */
  async function missingAt(userId: string, key: string, slot: number): Promise<{ track: OnlineTrackRow; ownedPct: number } | null> {
    const p = await pool();
    const c = p.byKey.get(key);
    const id = c?.trackIds[slot];
    const track = id ? p.byId.get(id) : undefined;
    if (!c || !track) return null;
    const owned = new Set((await ownedCards(userId)).map((r) => r.track.id));
    if (owned.has(track.id)) return null;
    return { track, ownedPct: (c.trackIds.filter((t) => owned.has(t)).length / c.trackIds.length) * 100 };
  }

  /** Débuts des `n` dernières parties en ligne du compte, du plus récent au plus ancien. */
  async function recentStarts(userId: string, n: number): Promise<Date[]> {
    const rows = await db
      .select({ at: onlineParticipations.startedAt })
      .from(onlineParticipations)
      .where(eq(onlineParticipations.userId, userId))
      .orderBy(desc(onlineParticipations.startedAt))
      .limit(n);
    return rows.map((r) => r.at);
  }

  /** Les deux comptes ont-ils joué une même partie en ligne depuis `since` ? */
  async function playedTogether(a: string, b: string, since: Date): Promise<boolean> {
    const mine = db
      .select({ gameId: onlineParticipations.gameId })
      .from(onlineParticipations)
      .where(and(eq(onlineParticipations.userId, a), gt(onlineParticipations.startedAt, since)));
    const [row] = await db
      .select({ id: onlineParticipations.id })
      .from(onlineParticipations)
      .where(and(eq(onlineParticipations.userId, b), inArray(onlineParticipations.gameId, mine)))
      .limit(1);
    return !!row;
  }

  /** Série de jours d'affilée en ligne (heure de Paris), à partir des 60 derniers débuts de partie. */
  async function streak(userId: string): Promise<OnlineStreak> {
    const rows = await db
      .select({ at: onlineParticipations.startedAt })
      .from(onlineParticipations)
      .where(eq(onlineParticipations.userId, userId))
      .orderBy(desc(onlineParticipations.startedAt))
      .limit(60);
    return computeStreak(rows.map((r) => r.at), now());
  }

  async function recordStart(gameId: string, userIds: readonly string[], at: Date): Promise<void> {
    if (userIds.length === 0) return;
    await db
      .insert(onlineParticipations)
      .values(userIds.map((userId) => ({ gameId, userId, startedAt: at })))
      .onConflictDoNothing();
  }

  async function recordFinish(gameId: string, results: Array<{ userId: string; correct: number; rank: number | null }>): Promise<void> {
    for (const r of results) {
      await db
        .update(onlineParticipations)
        .set({ correct: r.correct, rank: r.rank, finishedAt: now() })
        .where(and(eq(onlineParticipations.gameId, gameId), eq(onlineParticipations.userId, r.userId)));
    }
  }

  /**
   * Carte gagnée : premier exemplaire ou doublon (Disques d'or selon la rareté, exemplaire gardé).
   * `ref` rend le gain idempotent (partie:manche). Vérifie aussi les collections complétées.
   */
  async function grantCard(userId: string, track: OnlineTrackRow, ref: string): Promise<GrantResult> {
    const at = now();
    const result = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(userCards)
        .values({ userId, trackId: track.id, count: 1, firstFoundAt: at, lastFoundAt: at })
        .onConflictDoUpdate({
          target: [userCards.userId, userCards.trackId],
          set: { count: sql`${userCards.count} + 1`, lastFoundAt: at },
        })
        .returning({ count: userCards.count });
      const count = row?.count ?? 1;
      let duplicateGold = 0;
      if (count > 1) {
        const rarity = isCardRarity(track.rarity) ? track.rarity : 'faceb';
        duplicateGold = CARD_RARITY_DEFS[rarity].duplicateGold;
        // Montant réellement versé (x2 pour un VIP).
        const paid = await credit(tx, userId, 'card', ref, { gold: duplicateGold, diamond: 0 }, at);
        if (paid) duplicateGold = paid.gold;
      }
      return { count, duplicateGold };
    });
    const completed: Collection[] = [];
    if (result.count === 1) {
      const p = await pool();
      for (const c of p.byTrack.get(track.id) ?? []) {
        const [owned] = await db
          .select({ n: sql<number>`count(*)` })
          .from(userCards)
          .where(and(eq(userCards.userId, userId), inArray(userCards.trackId, c.trackIds)));
        if (Number(owned?.n ?? 0) >= c.trackIds.length) {
          if (await credit(db, userId, 'collection', c.key.slice(0, 120), collectionReward(c.trackIds.length), at)) completed.push(c);
        }
      }
    }
    return { ...result, completed };
  }

  /** Bonus artiste reconnu (idempotent par partie et manche). */
  /** Renvoie l'or réellement versé (x2 pour un VIP), 0 si déjà versé. */
  async function creditArtist(userId: string, ref: string, gold: number): Promise<number> {
    const paid = await credit(db, userId, 'artist', ref, { gold, diamond: 0 }, now());
    return paid ? paid.gold : 0;
  }

  /** Renvoie les montants réellement versés (bonus VIP compris), null si déjà versés. */
  async function creditPodium(userId: string, gameId: string, amounts: Amounts): Promise<Amounts | null> {
    return (await credit(db, userId, 'online', gameId, amounts, now())) || null;
  }

  async function ownedCards(userId: string) {
    return db
      .select({ track: onlineTracks, count: userCards.count, firstFoundAt: userCards.firstFoundAt })
      .from(userCards)
      .innerJoin(onlineTracks, eq(onlineTracks.id, userCards.trackId))
      .where(eq(userCards.userId, userId))
      .orderBy(desc(userCards.lastFoundAt));
  }

  /** Extrait d'une carte possédée (null sinon). */
  /**
   * Extrait disparu chez Apple (validé par Tim, 03/12/2026) : le morceau n'est plus tiré, un autre
   * le remplace au tirage suivant. Il reste dans les collections (cartes déjà gagnées) et revient
   * si la mise à jour du catalogue trouve un nouvel extrait.
   */
  async function disablePreview(previewUrl: string): Promise<void> {
    const at = now();
    const rows = await db
      .update(onlineTracks)
      .set({ previewDeadAt: at })
      .where(and(eq(onlineTracks.previewUrl, previewUrl), isNull(onlineTracks.previewDeadAt)))
      .returning({ id: onlineTracks.id });
    for (const { id } of rows) {
      const t = cache?.byId.get(id);
      if (t) t.previewDeadAt = at;
    }
  }

  async function ownedPreview(userId: string, trackId: string): Promise<string | null> {
    const [row] = await db
      .select({ previewUrl: onlineTracks.previewUrl })
      .from(userCards)
      .innerJoin(onlineTracks, eq(onlineTracks.id, userCards.trackId))
      .where(and(eq(userCards.userId, userId), eq(userCards.trackId, trackId)))
      .limit(1);
    return row?.previewUrl ?? null;
  }

  /** Musique de victoire du compte : seulement une carte encore possédée, avec un extrait. */
  async function victoryTrack(userId: string): Promise<{ trackId: string; title: string; artist: string; previewUrl: string } | null> {
    const [row] = await db
      .select({ trackId: onlineTracks.id, title: onlineTracks.title, artist: onlineTracks.artist, previewUrl: onlineTracks.previewUrl })
      .from(userProfiles)
      .innerJoin(userCards, and(eq(userCards.userId, userProfiles.userId), eq(userCards.trackId, userProfiles.victoryTrackId)))
      .innerJoin(onlineTracks, eq(onlineTracks.id, userCards.trackId))
      .where(eq(userProfiles.userId, userId))
      .limit(1);
    return row?.previewUrl ? { ...row, previewUrl: row.previewUrl } : null;
  }

  /** Choisit (ou retire, null) la musique de victoire : la carte doit être possédée et avoir un extrait. */
  async function setVictoryTrack(userId: string, trackId: string | null): Promise<void> {
    if (trackId && !(await ownedPreview(userId, trackId))) throw new DomainError('NOT_FOUND', 'Carte introuvable dans ta collection.');
    await db.update(userProfiles).set({ victoryTrackId: trackId, updatedAt: now() }).where(eq(userProfiles.userId, userId));
  }

  async function paidCollections(userId: string): Promise<Set<string>> {
    const rows = await db
      .select({ ref: walletTransactions.ref })
      .from(walletTransactions)
      .where(and(eq(walletTransactions.userId, userId), eq(walletTransactions.reason, 'collection')));
    return new Set(rows.map((r) => r.ref));
  }

  function summarize(c: Collection, owned: Map<string, { track: OnlineTrackRow }>, paid: Set<string>, tracks: Map<string, OnlineTrackRow>): CollectionSummary {
    const ownedIds = c.trackIds.filter((id) => owned.has(id));
    // Pochettes des cartes possédées seulement (aucun indice sur les autres), sauf pour un
    // album : sa pochette est celle de tous ses morceaux, et son nom est déjà affiché.
    const sourceIds = c.kind === 'album' ? c.trackIds : ownedIds;
    const coverUrls = [...new Set(sourceIds.map((id) => tracks.get(id)?.artworkUrl).filter((u): u is string => !!u))].slice(0, 4);
    const rarityCounts: Partial<Record<CardRarity, number>> = {};
    for (const id of c.trackIds) {
      const r = tracks.get(id)?.rarity;
      const key: CardRarity = isCardRarity(r) ? r : 'faceb';
      rarityCounts[key] = (rarityCounts[key] ?? 0) + 1;
    }
    const artistPictureUrl = c.kind === 'artist' ? (c.trackIds.map((id) => tracks.get(id)?.artistPictureUrl).find((u) => !!u) ?? null) : null;
    return {
      key: c.key,
      kind: c.kind,
      name: c.name,
      subtitle: c.subtitle,
      coverUrl: coverUrls[0] ?? null,
      coverUrls,
      artistPictureUrl,
      rarityCounts,
      total: c.trackIds.length,
      owned: ownedIds.length,
      completed: ownedIds.length >= c.trackIds.length || paid.has(c.key),
      reward: collectionReward(c.trackIds.length),
    };
  }

  async function overview(userId: string): Promise<CollectionOverview> {
    const p = await pool();
    const rows = await ownedCards(userId);
    const owned = new Map(rows.map((r) => [r.track.id, r]));
    const paid = await paidCollections(userId);
    const victory = await victoryTrack(userId);
    return {
      victoryTrackId: victory?.trackId ?? null,
      cards: rows.map((r) => toOwnedCard(r.track, r.count, r.firstFoundAt)),
      totalTracks: p.tracks.length,
      collections: p.collections.map((c) => summarize(c, owned, paid, p.byId)),
    };
  }

  /** `hints` : indices VIP (style et année) sur les silhouettes (choix de Tim, 02/12/2026). */
  async function detail(userId: string, key: string, hints = false): Promise<CollectionDetail | null> {
    const p = await pool();
    const c = p.byKey.get(key);
    if (!c) return null;
    const rows = await ownedCards(userId);
    const owned = new Map(rows.map((r) => [r.track.id, r]));
    const paid = await paidCollections(userId);
    const tracks = p.byId;
    return {
      ...summarize(c, owned, paid, tracks),
      cards: c.trackIds.map((id, slot) => {
        const o = owned.get(id);
        if (o) return { owned: true as const, card: toOwnedCard(o.track, o.count, o.firstFoundAt) };
        // Silhouette : seulement la rareté, aucun indice utile au blindtest.
        const t = tracks.get(id);
        // L'identifiant du morceau n'est pas envoyé (il permettrait de le retrouver).
        const rarity: CardRarity = isCardRarity(t?.rarity) ? t.rarity : 'faceb';
        if (hints && t) return { owned: false as const, card: { slot, rarity, style: styleOfTrack(t), releaseYear: t.releaseYear ?? null } };
        return { owned: false as const, card: { slot, rarity } };
      }),
    };
  }

  return { pool, invalidate, poolSize, drawTracks, lastStart, recentStarts, playedTogether, missingAt, streak, recordStart, recordFinish, grantCard, creditArtist, creditPodium, ownedPreview, disablePreview, victoryTrack, setVictoryTrack, overview, detail, toCardView };
}

export type OnlineStore = ReturnType<typeof createOnlineStore>;
