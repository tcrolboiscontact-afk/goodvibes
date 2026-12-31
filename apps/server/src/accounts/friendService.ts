import {
  MAX_FRIENDS,
  PRESENCE_ONLINE_MS,
  ROOM_INVITATION_TTL_MS,
  isValidFriendCode,
  normalizeFriendCode,
  type FriendProfile,
  type FriendRequest,
  type FriendsOverview,
  type FriendSummary,
} from '@musicover/shared';
import { and, eq, gt, inArray, lt, ne, or } from 'drizzle-orm';
import { profilePicture } from './avatar.js';
import { friendships, players, roomInvitations, profileColumns, rooms, userProfiles, users, type FriendshipRow } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import type { createAchievementService } from './achievementService.js';
import type { HistoryService } from './historyService.js';
import { equippedFromProfile } from './achievementService.js';

type AchievementService = ReturnType<typeof createAchievementService>;

/**
 * Amis (demande de Tim, 01/12/2026) : code ami, demandes, présence, profil d'un ami (stats et
 * succès) et invitations dans une ROOM. Toutes les vérifications d'amitié se font ici, côté serveur.
 */
export function createFriendService(
  db: Db,
  deps: { history: HistoryService; achievements: AchievementService },
  now: () => Date = () => new Date(),
) {
  const otherOf = (f: FriendshipRow, me: string) => (f.requesterId === me ? f.addresseeId : f.requesterId);

  async function relationsOf(userId: string) {
    return db
      .select()
      .from(friendships)
      .where(or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId)));
  }

  async function relationBetween(a: string, b: string) {
    const [row] = await db
      .select()
      .from(friendships)
      .where(
        or(
          and(eq(friendships.requesterId, a), eq(friendships.addresseeId, b)),
          and(eq(friendships.requesterId, b), eq(friendships.addresseeId, a)),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async function areFriends(a: string, b: string): Promise<boolean> {
    return (await relationBetween(a, b))?.status === 'ACCEPTED';
  }

  /** Présence : mise à jour au plus toutes les 20 s par compte. */
  async function touch(userId: string, lastSeenAt: Date | null): Promise<void> {
    const t = now();
    if (lastSeenAt && t.getTime() - lastSeenAt.getTime() < 20_000) return;
    await db.update(users).set({ lastSeenAt: t }).where(eq(users.id, userId));
  }

  async function summaries(userIds: string[]): Promise<Map<string, FriendSummary>> {
    const out = new Map<string, FriendSummary>();
    if (!userIds.length) return out;
    const rows = await db
      .select({ user: users, profile: profileColumns })
      .from(users)
      .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(inArray(users.id, userIds));
    // ROOM ouvertes où l'ami est connecté en ce moment.
    const inRooms = await db
      .select({ userId: players.userId, code: rooms.joinCode, status: rooms.status })
      .from(players)
      .innerJoin(rooms, eq(rooms.id, players.roomId))
      .where(and(inArray(players.userId, userIds), eq(players.status, 'CONNECTED'), ne(rooms.status, 'CLOSED')));
    const roomOf = new Map(inRooms.map((r) => [r.userId, r]));
    const t = now().getTime();
    for (const { user, profile } of rows) {
      const room = roomOf.get(user.id);
      const online = !!user.lastSeenAt && t - user.lastSeenAt.getTime() < PRESENCE_ONLINE_MS;
      out.set(user.id, {
        userId: user.id,
        nickname: profile.nickname,
        // Photo, ou avatar (choisi, ou faute de photo : plus de pastille vide).
        photoUrl: profilePicture(profile, `/api/friends/${user.id}/photo?v=${profile.photoVersion}`, now()),
        equipped: equippedFromProfile(profile),
        presence: room ? 'in_game' : online ? 'online' : 'offline',
        room: room ? { code: room.code, joinable: room.status === 'LOBBY' } : null,
      });
    }
    return out;
  }

  async function overview(userId: string): Promise<FriendsOverview> {
    const [me] = await db.select({ friendCode: users.friendCode }).from(users).where(eq(users.id, userId)).limit(1);
    if (!me) throw new DomainError('UNAUTHORIZED', 'Compte introuvable.');
    const rels = await relationsOf(userId);
    const info = await summaries(rels.map((r) => otherOf(r, userId)));
    const request = (r: FriendshipRow): FriendRequest | null => {
      const s = info.get(otherOf(r, userId));
      return s ? { id: r.id, userId: s.userId, nickname: s.nickname, photoUrl: s.photoUrl, createdAt: r.createdAt.toISOString() } : null;
    };
    const order = { in_game: 0, online: 1, offline: 2 } as const;
    const friends = rels
      .filter((r) => r.status === 'ACCEPTED')
      .map((r) => info.get(otherOf(r, userId)))
      .filter((s): s is FriendSummary => !!s)
      .sort((a, b) => order[a.presence] - order[b.presence] || a.nickname.localeCompare(b.nickname, 'fr'));

    const invites = await db
      .select({ id: roomInvitations.id, code: rooms.joinCode, from: userProfiles.nickname, createdAt: roomInvitations.createdAt })
      .from(roomInvitations)
      .innerJoin(rooms, eq(rooms.id, roomInvitations.roomId))
      .innerJoin(userProfiles, eq(userProfiles.userId, roomInvitations.fromUserId))
      .where(and(eq(roomInvitations.toUserId, userId), gt(roomInvitations.expiresAt, now()), eq(rooms.status, 'LOBBY')));

    return {
      friendCode: me.friendCode,
      friends,
      incoming: rels.filter((r) => r.status === 'PENDING' && r.addresseeId === userId).map(request).filter((x) => !!x),
      outgoing: rels.filter((r) => r.status === 'PENDING' && r.requesterId === userId).map(request).filter((x) => !!x),
      invitations: invites.map((i) => ({ id: i.id, roomCode: i.code, fromNickname: i.from, createdAt: i.createdAt.toISOString() })),
      onlineInvitations: [],
    };
  }

  /** Demande d'ami par code. Si l'autre m'avait déjà demandé, l'amitié est acceptée directement. */
  async function addByCode(userId: string, rawCode: string): Promise<{ status: 'PENDING' | 'ACCEPTED' }> {
    const code = normalizeFriendCode(rawCode);
    if (!isValidFriendCode(code)) throw new DomainError('VALIDATION', 'Le code ami fait 8 caractères.');
    const [target] = await db.select({ id: users.id }).from(users).where(eq(users.friendCode, code)).limit(1);
    if (!target) throw new DomainError('NOT_FOUND', 'Aucun joueur avec ce code.');
    if (target.id === userId) throw new DomainError('VALIDATION', 'C’est ton propre code.');
    return addById(userId, target.id);
  }

  /** Demande d'ami vers un compte connu (code ami, ou joueur croisé en ligne : vérifié par l'appelant). */
  async function addById(userId: string, targetId: string): Promise<{ status: 'PENDING' | 'ACCEPTED' }> {
    if (targetId === userId) throw new DomainError('VALIDATION', 'C’est ton propre compte.');
    const target = { id: targetId };
    const existing = await relationBetween(userId, target.id);
    if (existing?.status === 'ACCEPTED') throw new DomainError('CONFLICT', 'Vous êtes déjà amis.');
    if (existing && existing.requesterId === userId) return { status: 'PENDING' };
    if (existing) {
      await db.update(friendships).set({ status: 'ACCEPTED', respondedAt: now() }).where(eq(friendships.id, existing.id));
      return { status: 'ACCEPTED' };
    }
    const count = (await relationsOf(userId)).length;
    if (count >= MAX_FRIENDS) throw new DomainError('CONFLICT', `Maximum ${MAX_FRIENDS} amis et demandes.`);
    await db.insert(friendships).values({ requesterId: userId, addresseeId: target.id });
    return { status: 'PENDING' };
  }

  async function accept(userId: string, requestId: string): Promise<void> {
    const res = await db
      .update(friendships)
      .set({ status: 'ACCEPTED', respondedAt: now() })
      .where(and(eq(friendships.id, requestId), eq(friendships.addresseeId, userId), eq(friendships.status, 'PENDING')))
      .returning({ id: friendships.id });
    if (!res.length) throw new DomainError('NOT_FOUND', 'Demande introuvable.');
  }

  /** Refuser une demande reçue ou annuler une demande envoyée. */
  async function dropRequest(userId: string, requestId: string): Promise<void> {
    await db
      .delete(friendships)
      .where(
        and(
          eq(friendships.id, requestId),
          eq(friendships.status, 'PENDING'),
          or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId)),
        ),
      );
  }

  async function remove(userId: string, friendId: string): Promise<void> {
    const rel = await relationBetween(userId, friendId);
    if (rel) await db.delete(friendships).where(eq(friendships.id, rel.id));
  }

  async function requireFriend(userId: string, friendId: string): Promise<void> {
    if (!(await areFriends(userId, friendId))) throw new DomainError('FORBIDDEN', 'Réservé à tes amis.');
  }

  /** Profil d'un ami : stats et succès (lecture seule). */
  async function profile(userId: string, friendId: string): Promise<FriendProfile> {
    await requireFriend(userId, friendId);
    const friend = (await summaries([friendId])).get(friendId);
    if (!friend) throw new DomainError('NOT_FOUND', 'Ami introuvable.');
    const [stats, achievements] = await Promise.all([
      deps.history.statsFor(db, friendId),
      deps.achievements.overview(friendId),
    ]);
    // Après overview (rattrapage des succès) : la collection est à jour.
    const cosmetics = await deps.achievements.collection(friendId);
    const [u] = await db.select({ code: users.friendCode }).from(users).where(eq(users.id, friendId)).limit(1);
    return { friend, stats, achievements, cosmetics, friendCode: u?.code ?? '' };
  }

  async function photo(userId: string, friendId: string) {
    await requireFriend(userId, friendId);
    const [p] = await db
      .select({ data: userProfiles.photoData, mime: userProfiles.photoMimeType })
      .from(userProfiles)
      .where(eq(userProfiles.userId, friendId))
      .limit(1);
    return p?.data && p.mime ? p : null;
  }

  /** Invitation d'un ami dans une ROOM ouverte aux inscriptions. */
  async function invite(fromUserId: string, roomId: string, toUserId: string): Promise<void> {
    await requireFriend(fromUserId, toUserId);
    const [room] = await db.select({ status: rooms.status }).from(rooms).where(eq(rooms.id, roomId)).limit(1);
    if (room?.status !== 'LOBBY') throw new DomainError('INVALID_STATE', 'Les inscriptions sont fermées.');
    const [already] = await db
      .select({ id: players.id })
      .from(players)
      .where(and(eq(players.roomId, roomId), eq(players.userId, toUserId), ne(players.status, 'EXCLUDED')))
      .limit(1);
    if (already) throw new DomainError('CONFLICT', 'Ton ami est déjà dans la ROOM.');
    const expiresAt = new Date(now().getTime() + ROOM_INVITATION_TTL_MS);
    await db
      .insert(roomInvitations)
      .values({ roomId, fromUserId, toUserId, expiresAt })
      .onConflictDoUpdate({ target: [roomInvitations.roomId, roomInvitations.toUserId], set: { fromUserId, expiresAt, createdAt: now() } });
  }

  /** Amis déjà invités dans cette ROOM (invitations encore valides). */
  async function invitedIn(fromUserId: string, roomId: string): Promise<string[]> {
    const rows = await db
      .select({ to: roomInvitations.toUserId })
      .from(roomInvitations)
      .where(and(eq(roomInvitations.roomId, roomId), eq(roomInvitations.fromUserId, fromUserId), gt(roomInvitations.expiresAt, now())));
    return rows.map((r) => r.to);
  }

  async function dismissInvitation(userId: string, invitationId: string): Promise<void> {
    await db.delete(roomInvitations).where(and(eq(roomInvitations.id, invitationId), eq(roomInvitations.toUserId, userId)));
  }

  /** En entrant dans la ROOM, les invitations correspondantes n'ont plus lieu d'être. */
  async function clearInvitations(userId: string, roomId: string): Promise<void> {
    await db.delete(roomInvitations).where(and(eq(roomInvitations.roomId, roomId), eq(roomInvitations.toUserId, userId)));
  }

  async function purgeExpiredInvitations(): Promise<void> {
    await db.delete(roomInvitations).where(lt(roomInvitations.expiresAt, now()));
  }

  return {
    touch,
    overview,
    addByCode,
    addById,
    accept,
    dropRequest,
    remove,
    areFriends,
    requireFriend,
    profile,
    photo,
    invite,
    invitedIn,
    dismissInvitation,
    clearInvitations,
    purgeExpiredInvitations,
  };
}

export type FriendService = ReturnType<typeof createFriendService>;
