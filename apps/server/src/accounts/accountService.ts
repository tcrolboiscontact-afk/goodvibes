import { PHOTO_MAX_BYTES, generateFriendCode, nicknameSchema, sniffImageType, type CompositionItem, type EquippedCosmetics } from '@musicover/shared';
import { randomBytes, randomInt } from 'node:crypto';
import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { userProfiles, userSessions, users, type UserProfileRow, type UserRow } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import { hashToken } from '../security/tokens.js';
import type { GoogleIdentity } from './google.js';
import { equippedFromProfile } from './achievementService.js';

/** Durée d'une session de compte. */
export const ACCOUNT_SESSION_TTL_MS = 30 * 24 * 3600_000;

export interface AccountView {
  email: string | null;
  nickname: string;
  photoUrl: string | null;
  composition: CompositionItem[];
  equipped: EquippedCosmetics;
  /** Code ami à partager (demande de Tim, 01/12/2026). */
  friendCode: string;
}

export function toAccountView(user: UserRow, profile: UserProfileRow): AccountView {
  return {
    email: user.email,
    nickname: profile.nickname,
    photoUrl: profile.photoData ? `/api/account/photo?v=${profile.photoVersion}` : null,
    composition: profile.composition,
    equipped: equippedFromProfile(profile),
    friendCode: user.friendCode,
  };
}

/** Pseudo initial tiré du nom Google (nettoyé, tronqué) ; « Joueur » à défaut. */
export function initialNickname(name: string | null): string {
  const parsed = nicknameSchema.safeParse((name ?? '').slice(0, 20));
  return parsed.success ? parsed.data : 'Joueur';
}

export function createAccountService(db: Db, now: () => Date = () => new Date()) {
  /** Crée ou retrouve le compte lié à l'identité Google. */
  async function upsertFromGoogle(id: GoogleIdentity): Promise<UserRow> {
    return db.transaction(async (tx) => {
      const [existing] = await tx.select().from(users).where(eq(users.googleSub, id.sub)).limit(1);
      if (existing) {
        const [u] = await tx
          .update(users)
          .set({ lastLoginAt: now(), email: id.email ?? existing.email })
          .where(eq(users.id, existing.id))
          .returning();
        return u ?? existing;
      }
      const [u] = await tx.insert(users).values({ googleSub: id.sub, email: id.email, friendCode: generateFriendCode(randomInt) }).returning();
      if (!u) throw new DomainError('INTERNAL', 'Création du compte impossible.');
      await tx.insert(userProfiles).values({ userId: u.id, nickname: initialNickname(id.name) });
      return u;
    });
  }

  async function createSession(userId: string): Promise<{ token: string; csrf: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const csrf = randomBytes(24).toString('base64url');
    const expiresAt = new Date(now().getTime() + ACCOUNT_SESSION_TTL_MS);
    await db.insert(userSessions).values({ userId, tokenHash: hashToken(token), csrfToken: csrf, expiresAt });
    return { token, csrf, expiresAt };
  }

  /** Session valide → compte et profil ; null sinon. */
  async function fromSession(token: string | undefined) {
    if (!token || token.length > 100) return null;
    const [row] = await db
      .select({ session: userSessions, user: users, profile: userProfiles })
      .from(userSessions)
      .innerJoin(users, eq(users.id, userSessions.userId))
      .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(and(eq(userSessions.tokenHash, hashToken(token)), gt(userSessions.expiresAt, now())))
      .limit(1);
    return row ?? null;
  }

  async function logout(token: string | undefined): Promise<void> {
    if (token) await db.delete(userSessions).where(eq(userSessions.tokenHash, hashToken(token)));
  }

  async function updateNickname(userId: string, nickname: string): Promise<void> {
    await db.update(userProfiles).set({ nickname, updatedAt: now() }).where(eq(userProfiles.userId, userId));
  }

  async function setPhoto(userId: string, bytes: Buffer): Promise<void> {
    if (bytes.length === 0) throw new DomainError('INVALID_PHOTO', 'Photo vide.');
    if (bytes.length > PHOTO_MAX_BYTES) throw new DomainError('PAYLOAD_TOO_LARGE', 'Photo trop lourde.');
    const mime = sniffImageType(bytes);
    if (!mime) throw new DomainError('INVALID_PHOTO', 'Format d’image non reconnu (JPEG, PNG ou WebP).');
    await db
      .update(userProfiles)
      .set({ photoData: bytes, photoMimeType: mime, photoVersion: sql`${userProfiles.photoVersion} + 1`, updatedAt: now() })
      .where(eq(userProfiles.userId, userId));
  }

  async function setComposition(userId: string, items: CompositionItem[]): Promise<void> {
    await db.update(userProfiles).set({ composition: items, updatedAt: now() }).where(eq(userProfiles.userId, userId));
  }

  /** Suppression définitive : compte, profil, photo et sessions (cascade). */
  async function deleteAccount(userId: string): Promise<void> {
    await db.delete(users).where(eq(users.id, userId));
  }

  async function purgeExpiredSessions(): Promise<void> {
    await db.delete(userSessions).where(lt(userSessions.expiresAt, now()));
  }

  return { upsertFromGoogle, createSession, fromSession, logout, updateNickname, setPhoto, setComposition, deleteAccount, purgeExpiredSessions };
}

export type AccountService = ReturnType<typeof createAccountService>;
