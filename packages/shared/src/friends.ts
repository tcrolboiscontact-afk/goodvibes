import type { OnlineInvitation } from './online/dto.js';
import { z } from 'zod';
import { ROOM_CODE_ALPHABET } from './defaults.js';
import type { AccountStats } from './game/index.js';
import type { AccountAchievements, EquippedCosmetics } from './achievements.js';

/**
 * Amis (demande de Tim, 01/12/2026). Chaque compte a un code ami unique de 8 caractères
 * (plus simple à taper qu'un UUID), affiché « ABCD-EFGH ».
 */
export const FRIEND_CODE_LENGTH = 8;
/** Au-delà, la présence « en ligne » s'éteint (le client signale sa présence toutes les 30 s). */
export const PRESENCE_ONLINE_MS = 90_000;
export const PRESENCE_PING_MS = 30_000;
/** Durée de validité d'une invitation dans une ROOM. */
export const ROOM_INVITATION_TTL_MS = 15 * 60_000;
export const MAX_FRIENDS = 200;

export function generateFriendCode(randomInt: (max: number) => number): string {
  let code = '';
  for (let i = 0; i < FRIEND_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
  return code;
}

/** Saisie utilisateur → code : majuscules, sans espaces ni tirets. */
export function normalizeFriendCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, '');
}

export function isValidFriendCode(code: string): boolean {
  return /^[A-Z0-9]{8}$/.test(code);
}

/** « ABCDEFGH » → « ABCD-EFGH ». */
export function formatFriendCode(code: string): string {
  return code.length === FRIEND_CODE_LENGTH ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

export const addFriendBodySchema = z.object({ code: z.string().min(1).max(20) }).strict();
export const inviteFriendBodySchema = z.object({ userId: z.string().uuid() }).strict();

export type FriendPresence = 'online' | 'in_game' | 'offline';

export interface FriendSummary {
  userId: string;
  nickname: string;
  photoUrl: string | null;
  equipped: EquippedCosmetics;
  presence: FriendPresence;
  /** ROOM où l'ami joue (en partie) ; `joinable` si les inscriptions sont ouvertes. */
  room: { code: string; joinable: boolean } | null;
}

export interface FriendRequest {
  id: string;
  userId: string;
  nickname: string;
  photoUrl: string | null;
  createdAt: string;
}

export interface RoomInvitation {
  id: string;
  roomCode: string;
  fromNickname: string;
  createdAt: string;
}

export interface FriendsOverview {
  friendCode: string;
  friends: FriendSummary[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  invitations: RoomInvitation[];
  /** Invitations dans une partie en ligne (02/12/2026). */
  onlineInvitations: OnlineInvitation[];
}

export interface FriendProfile {
  friend: FriendSummary;
  stats: AccountStats;
  achievements: AccountAchievements;
  /** Collection de l'ami : cosmétiques possédés (« kind:key ») et équipés. */
  cosmetics: { owned: string[]; equipped: EquippedCosmetics };
  /** Code ami de l'ami (demande de Tim, 02/12/2026) : visible par ses amis seulement. */
  friendCode: string;
}
