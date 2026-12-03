import {
  DEFAULT_DECOR,
  TROPHY_SLOTS,
  VIP_TROPHY_SLOTS,
  trophyOf,
  type LoungeTrophy,
  type TrophySlot,
  FURNITURE_SPOTS,
  NO_FURNITURE,
  findFurniture,
  fitsSpot,
  type LoungeFurniture,
  avatarUrl,
  findDecor,
  usableSlots,
  type LoungeCard,
  type LoungeLikeResult,
  type LoungeSlotId,
  type LoungeUpdate,
  type LoungeView,
} from '@musicover/shared';
import { and, count, eq, inArray } from 'drizzle-orm';
import { loungeLikes, onlineTracks, userCards, userLounges, userProfiles, type OnlineTrackRow } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import { toCardView } from '../online/collections.js';
import { profileAvatar } from '../accounts/avatar.js';

export interface LoungeServiceDeps {
  /** Cosmétiques possédés (« kind:key »), offerts et VIP compris. */
  ownedCosmetics: (userId: string) => Promise<Set<string>>;
  isVip: (userId: string) => Promise<boolean>;
  /** Clés des succès obtenus (étagère à trophées). */
  unlockedAchievements: (userId: string) => Promise<Set<string>>;
  now?: () => Date;
}

/**
 * « Ma salle » (demande de Tim, 02/12/2026). Ce qui est stocké n'est qu'un souhait : à chaque
 * lecture, le décor doit être possédé, chaque carte possédée et posée sur un emplacement
 * utilisable (VIP seulement pour les emplacements VIP). Sinon on retombe sur le décor offert et
 * la carte n'est pas montrée, sans rien effacer (un VIP qui revient retrouve sa salle).
 */
export function createLoungeService(db: Db, deps: LoungeServiceDeps) {
  const now = deps.now ?? (() => new Date());

  async function ownedTracks(userId: string, trackIds: string[]): Promise<Map<string, OnlineTrackRow>> {
    if (trackIds.length === 0) return new Map();
    const rows = await db
      .select({ track: onlineTracks })
      .from(userCards)
      .innerJoin(onlineTracks, eq(onlineTracks.id, userCards.trackId))
      .where(and(eq(userCards.userId, userId), inArray(userCards.trackId, trackIds)));
    return new Map(rows.map((r) => [r.track.id, r.track]));
  }

  async function likesOf(ownerId: string, viewerId: string): Promise<LoungeLikeResult> {
    const [total] = await db.select({ n: count() }).from(loungeLikes).where(eq(loungeLikes.ownerId, ownerId));
    const [mine] =
      viewerId === ownerId
        ? []
        : await db
            .select({ ownerId: loungeLikes.ownerId })
            .from(loungeLikes)
            .where(and(eq(loungeLikes.ownerId, ownerId), eq(loungeLikes.likerId, viewerId)))
            .limit(1);
    return { likes: Number(total?.n ?? 0), likedByMe: !!mine };
  }

  async function view(ownerId: string, viewerId: string): Promise<LoungeView> {
    const [[row], [profile], owned, vip, unlocked] = await Promise.all([
      db.select().from(userLounges).where(eq(userLounges.userId, ownerId)).limit(1),
      db
        .select({
          nickname: userProfiles.nickname,
          nameEffect: userProfiles.equippedNameEffect,
          title: userProfiles.equippedTitle,
          avatar: userProfiles.avatar,
          vipSince: userProfiles.vipSince,
          vipUntil: userProfiles.vipUntil,
        })
        .from(userProfiles)
        .where(eq(userProfiles.userId, ownerId))
        .limit(1),
      deps.ownedCosmetics(ownerId),
      deps.isVip(ownerId),
      deps.unlockedAchievements(ownerId),
    ]);
    if (!profile) throw new DomainError('NOT_FOUND', 'Salle introuvable.');
    const decor = row && findDecor(row.decor) && owned.has(`decor:${row.decor}`) ? row.decor : DEFAULT_DECOR;
    const slots = new Set<string>(usableSlots(decor, vip).map((s) => s.id));
    const stored = (row?.cards ?? []).filter((c) => slots.has(c.slot));
    const ids = [...new Set([...stored.map((c) => c.trackId), ...(row?.ambientTrackId ? [row.ambientTrackId] : [])])];
    const tracks = await ownedTracks(ownerId, ids);
    const cards: LoungeCard[] = stored.flatMap((c) => {
      const t = tracks.get(c.trackId);
      return t ? [{ slot: c.slot as LoungeSlotId, card: toCardView(t) }] : [];
    });
    const amb = row?.ambientTrackId ? tracks.get(row.ambientTrackId) : undefined;
    // Meubles : possédés (VIP actif pour les exclusivités) et à la bonne place, sinon masqués.
    const furniture: LoungeFurniture = { ...NO_FURNITURE };
    for (const spot of FURNITURE_SPOTS) {
      const item = findFurniture(row?.furniture?.[spot]);
      if (item && fitsSpot(item, spot) && owned.has(`furniture:${item.key}`)) furniture[spot] = item.key;
    }
    // Trophées : succès obtenus, places VIP seulement pour un VIP actif.
    const trophies: LoungeTrophy[] = (row?.trophies ?? []).flatMap((t) => {
      const def = unlocked.has(t.achievement) ? trophyOf(t.achievement) : null;
      const slot = t.slot as TrophySlot;
      if (!def || !TROPHY_SLOTS.includes(slot) || (!vip && VIP_TROPHY_SLOTS.includes(slot))) return [];
      return [{ ...def, slot }];
    });
    const likes = await likesOf(ownerId, viewerId);
    return {
      ownerId,
      nickname: profile.nickname,
      nameEffect: owned.has(`nameEffect:${profile.nameEffect}`) ? profile.nameEffect : null,
      title: owned.has(`title:${profile.title}`) ? profile.title : null,
      vip,
      avatarUrl: avatarUrl(profileAvatar(profile, now()), 'full'),
      mine: ownerId === viewerId,
      decor,
      cards,
      furniture,
      trophies,
      ambient: amb?.previewUrl ? { trackId: amb.id, title: amb.title, artist: amb.artist } : null,
      ...likes,
    };
  }

  /** Modifie sa salle. Tout est validé ici : le client ne choisit que parmi ce qu'il possède. */
  async function update(userId: string, body: LoungeUpdate): Promise<LoungeView> {
    const [row] = await db.select().from(userLounges).where(eq(userLounges.userId, userId)).limit(1);
    const owned = await deps.ownedCosmetics(userId);
    let decor = row?.decor ?? DEFAULT_DECOR;
    if (body.decor !== undefined) {
      if (!findDecor(body.decor)) throw new DomainError('VALIDATION', 'Décor inconnu.');
      if (!owned.has(`decor:${body.decor}`)) throw new DomainError('FORBIDDEN', 'Ce décor ne t’appartient pas encore.');
      decor = body.decor;
    }
    let cards = row?.cards ?? [];
    if (body.cards !== undefined) {
      const slots = new Map(usableSlots(decor, true).map((s) => [s.id as string, s]));
      const seenSlots = new Set<string>();
      const seenTracks = new Set<string>();
      for (const c of body.cards) {
        if (!slots.has(c.slot)) throw new DomainError('VALIDATION', 'Emplacement inconnu.');
        if (seenSlots.has(c.slot)) throw new DomainError('VALIDATION', 'Un seul morceau par emplacement.');
        if (seenTracks.has(c.trackId)) throw new DomainError('VALIDATION', 'Cette carte est déjà exposée.');
        seenSlots.add(c.slot);
        seenTracks.add(c.trackId);
      }
      if (body.cards.some((c) => slots.get(c.slot)?.vip) && !(await deps.isVip(userId))) {
        throw new DomainError('FORBIDDEN', 'Emplacement réservé aux VIP.');
      }
      const tracks = await ownedTracks(
        userId,
        body.cards.map((c) => c.trackId),
      );
      if (tracks.size !== body.cards.length) throw new DomainError('NOT_FOUND', 'Carte introuvable dans ta collection.');
      cards = body.cards;
    }
    let ambientTrackId = row?.ambientTrackId ?? null;
    if (body.ambientTrackId !== undefined) {
      if (body.ambientTrackId) {
        const t = (await ownedTracks(userId, [body.ambientTrackId])).get(body.ambientTrackId);
        if (!t) throw new DomainError('NOT_FOUND', 'Carte introuvable dans ta collection.');
        if (!t.previewUrl) throw new DomainError('VALIDATION', 'Pas d’extrait pour ce morceau.');
      }
      ambientTrackId = body.ambientTrackId;
    }
    const furniture = { ...(row?.furniture ?? {}) };
    if (body.furniture !== undefined) {
      for (const [spot, key] of Object.entries(body.furniture) as Array<[keyof LoungeFurniture, string | null | undefined]>) {
        if (key === undefined) continue;
        if (key === null) {
          furniture[spot] = null;
          continue;
        }
        const item = findFurniture(key);
        if (!item) throw new DomainError('VALIDATION', 'Meuble inconnu.');
        if (!fitsSpot(item, spot)) throw new DomainError('VALIDATION', item.place === 'sign' ? 'Une enseigne se pose au mur.' : 'Ce meuble se pose au sol.');
        if (!owned.has(`furniture:${key}`)) throw new DomainError('FORBIDDEN', 'Ce meuble ne t’appartient pas encore.');
        furniture[spot] = key;
      }
      const placed = FURNITURE_SPOTS.map((s) => furniture[s]).filter((k): k is string => !!k);
      if (new Set(placed).size !== placed.length) throw new DomainError('VALIDATION', 'Ce meuble est déjà posé ailleurs dans la salle.');
    }
    let trophies = row?.trophies ?? [];
    if (body.trophies !== undefined) {
      const unlocked = await deps.unlockedAchievements(userId);
      const seenSlots = new Set<string>();
      const seenKeys = new Set<string>();
      for (const t of body.trophies) {
        if (seenSlots.has(t.slot)) throw new DomainError('VALIDATION', 'Un seul trophée par place.');
        if (seenKeys.has(t.achievement)) throw new DomainError('VALIDATION', 'Ce trophée est déjà sur l’étagère.');
        seenSlots.add(t.slot);
        seenKeys.add(t.achievement);
        if (!trophyOf(t.achievement)) throw new DomainError('VALIDATION', 'Succès inconnu.');
        if (!unlocked.has(t.achievement)) throw new DomainError('FORBIDDEN', 'Ce succès n’est pas encore obtenu.');
      }
      if (body.trophies.some((t) => VIP_TROPHY_SLOTS.includes(t.slot)) && !(await deps.isVip(userId))) {
        throw new DomainError('FORBIDDEN', 'Place réservée aux VIP.');
      }
      trophies = body.trophies;
    }
    await db
      .insert(userLounges)
      .values({ userId, decor, cards, ambientTrackId, furniture, trophies, updatedAt: now() })
      .onConflictDoUpdate({ target: userLounges.userId, set: { decor, cards, ambientTrackId, furniture, trophies, updatedAt: now() } });
    return view(userId, userId);
  }

  async function like(ownerId: string, likerId: string, on: boolean): Promise<LoungeLikeResult> {
    if (ownerId === likerId) throw new DomainError('VALIDATION', 'Tu ne peux pas aimer ta propre salle.');
    if (on) await db.insert(loungeLikes).values({ ownerId, likerId, createdAt: now() }).onConflictDoNothing();
    else await db.delete(loungeLikes).where(and(eq(loungeLikes.ownerId, ownerId), eq(loungeLikes.likerId, likerId)));
    return likesOf(ownerId, likerId);
  }

  return { view, update, like };
}

export type LoungeService = ReturnType<typeof createLoungeService>;
