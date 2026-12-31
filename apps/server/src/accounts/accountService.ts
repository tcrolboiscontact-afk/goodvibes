import { PHOTO_MAX_BYTES, generateFriendCode, nicknameSchema, usernameKey, sniffImageType, type CompositionItem, type EquippedCosmetics } from '@musicover/shared';
import { randomBytes, randomInt } from 'node:crypto';
import { and, eq, gt, lt, ne, sql } from 'drizzle-orm';
import { userProfiles, userSessions, users, profileColumns, type ProfileRow, type UserRow } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import { hashToken } from '../security/tokens.js';
import { dummyHash, hashPassword, needsRehash, verifyPassword } from '../security/passwords.js';
import type { GoogleIdentity } from './google.js';
import { equippedFromProfile } from './achievementService.js';
import { profilePicture } from './avatar.js';
import type { PictureMode } from '@musicover/shared';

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
  /** Identifiant de connexion sans Google (null : pas de mot de passe). */
  username: string | null;
  hasPassword: boolean;
  googleLinked: boolean;
  /** Image vue par les autres : la photo, ou l'avatar (choisi, ou faute de photo). */
  pictureUrl: string;
  picture: PictureMode;
}

export function toAccountView(user: UserRow, profile: ProfileRow): AccountView {
  return {
    email: user.email,
    nickname: profile.nickname,
    photoUrl: profile.hasPhoto ? `/api/account/photo?v=${profile.photoVersion}` : null,
    composition: profile.composition,
    equipped: equippedFromProfile(profile),
    friendCode: user.friendCode,
    username: user.username,
    hasPassword: user.passwordHash !== null,
    googleLinked: user.googleSub !== null,
    pictureUrl: profilePicture(profile, `/api/account/photo?v=${profile.photoVersion}`),
    picture: profile.picture,
  };
}

/** Pseudo initial tiré du nom Google (nettoyé, tronqué) ; « Joueur » à défaut. */
export function initialNickname(name: string | null): string {
  const parsed = nicknameSchema.safeParse((name ?? '').slice(0, 20));
  return parsed.success ? parsed.data : 'Joueur';
}

/** Anti-devinette : au 10e échec consécutif, connexion par mot de passe bloquée 15 minutes. */
export const MAX_FAILED_LOGINS = 10;
export const LOCK_MS = 15 * 60_000;
const BAD_CREDENTIALS = 'Identifiant ou mot de passe incorrect.';
const USERNAME_TAKEN = 'Cet identifiant est déjà pris. Choisis-en un autre.';

/** Violation d'unicité PostgreSQL (course entre deux inscriptions). */
function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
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

  async function usernameTaken(key: string): Promise<boolean> {
    const [row] = await db.select({ id: users.id }).from(users).where(eq(users.usernameKey, key)).limit(1);
    return Boolean(row);
  }

  /** Compte sans Google : identifiant + mot de passe. Le pseudo initial est l'identifiant. */
  async function register(username: string, password: string): Promise<UserRow> {
    const key = usernameKey(username);
    if (await usernameTaken(key)) throw new DomainError('CONFLICT', USERNAME_TAKEN);
    const passwordHash = await hashPassword(password);
    try {
      return await db.transaction(async (tx) => {
        const [u] = await tx
          .insert(users)
          .values({ username, usernameKey: key, passwordHash, friendCode: generateFriendCode(randomInt) })
          .returning();
        if (!u) throw new DomainError('INTERNAL', 'Création du compte impossible.');
        await tx.insert(userProfiles).values({ userId: u.id, nickname: initialNickname(username) });
        return u;
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new DomainError('CONFLICT', USERNAME_TAKEN);
      throw err;
    }
  }

  /** Échec de mot de passe : compteur, puis blocage temporaire. */
  async function recordFailure(user: UserRow): Promise<void> {
    const failed = user.failedLogins + 1;
    await db
      .update(users)
      .set(
        failed >= MAX_FAILED_LOGINS
          ? { failedLogins: 0, lockedUntil: new Date(now().getTime() + LOCK_MS) }
          : { failedLogins: failed },
      )
      .where(eq(users.id, user.id));
  }

  function assertNotLocked(user: UserRow): void {
    if (user.lockedUntil && user.lockedUntil > now()) {
      const minutes = Math.ceil((user.lockedUntil.getTime() - now().getTime()) / 60_000);
      throw new DomainError('TOO_MANY_ATTEMPTS', `Trop d’essais. Réessaie dans ${minutes} minute${minutes > 1 ? 's' : ''}.`);
    }
  }

  /** Vérifie le mot de passe d'un compte (compte bloqué après trop d'échecs). */
  async function checkPassword(user: UserRow, password: string): Promise<boolean> {
    assertNotLocked(user);
    if (!user.passwordHash) {
      await verifyPassword(password, await dummyHash());
      return false;
    }
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      await recordFailure(user);
      return false;
    }
    const patch: Partial<typeof users.$inferInsert> = { failedLogins: 0, lockedUntil: null, lastLoginAt: now() };
    if (needsRehash(user.passwordHash)) patch.passwordHash = await hashPassword(password);
    await db.update(users).set(patch).where(eq(users.id, user.id));
    return true;
  }

  /** Connexion sans Google. Même message que l'identifiant existe ou non. */
  async function loginWithPassword(username: string, password: string): Promise<UserRow> {
    const [user] = await db.select().from(users).where(eq(users.usernameKey, usernameKey(username))).limit(1);
    if (!user) {
      await verifyPassword(password, await dummyHash()); // même durée de réponse
      throw new DomainError('UNAUTHORIZED', BAD_CREDENTIALS);
    }
    if (!(await checkPassword(user, password))) throw new DomainError('UNAUTHORIZED', BAD_CREDENTIALS);
    return user;
  }

  /** Compte Google sans mot de passe : ajoute un identifiant et un mot de passe. */
  async function addPassword(userId: string, username: string, password: string): Promise<void> {
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user) throw new DomainError('NOT_FOUND', 'Compte introuvable.');
    if (user.passwordHash) throw new DomainError('CONFLICT', 'Ce compte a déjà un mot de passe.');
    const key = usernameKey(username);
    if (await usernameTaken(key)) throw new DomainError('CONFLICT', USERNAME_TAKEN);
    const passwordHash = await hashPassword(password);
    try {
      await db.update(users).set({ username, usernameKey: key, passwordHash, failedLogins: 0, lockedUntil: null }).where(eq(users.id, userId));
    } catch (err) {
      if (isUniqueViolation(err)) throw new DomainError('CONFLICT', USERNAME_TAKEN);
      throw err;
    }
  }

  /** Change le mot de passe (l'ancien est exigé) et ferme les autres sessions du compte. */
  async function changePassword(userId: string, currentSessionId: string, current: string, next: string): Promise<void> {
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user?.passwordHash) throw new DomainError('INVALID_STATE', 'Ce compte n’a pas encore de mot de passe.');
    if (!(await checkPassword(user, current))) throw new DomainError('FORBIDDEN', 'Mot de passe actuel incorrect.');
    await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, userId));
    await db.delete(userSessions).where(and(eq(userSessions.userId, userId), ne(userSessions.id, currentSessionId)));
  }

  /** Lie un compte Google au compte connecté. Un compte Google ne peut servir qu'à un seul compte. */
  async function linkGoogle(userId: string, id: GoogleIdentity): Promise<void> {
    const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.googleSub, id.sub)).limit(1);
    if (owner && owner.id !== userId) {
      throw new DomainError('CONFLICT', 'Ce compte Google est déjà utilisé par un autre compte Goodvibes.');
    }
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user) throw new DomainError('NOT_FOUND', 'Compte introuvable.');
    if (user.googleSub && user.googleSub !== id.sub) throw new DomainError('CONFLICT', 'Un autre compte Google est déjà lié.');
    try {
      await db.update(users).set({ googleSub: id.sub, email: id.email ?? user.email, lastLoginAt: now() }).where(eq(users.id, userId));
    } catch (err) {
      if (isUniqueViolation(err)) throw new DomainError('CONFLICT', 'Ce compte Google est déjà utilisé par un autre compte Goodvibes.');
      throw err;
    }
  }

  /** Délie Google : seulement si le compte a un mot de passe (sinon il deviendrait inaccessible). */
  async function unlinkGoogle(userId: string): Promise<void> {
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user?.googleSub) throw new DomainError('INVALID_STATE', 'Aucun compte Google lié.');
    if (!user.passwordHash) throw new DomainError('INVALID_STATE', 'Ajoute d’abord un mot de passe, sinon tu ne pourrais plus te connecter.');
    await db.update(users).set({ googleSub: null, email: null }).where(eq(users.id, userId));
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
      .select({ session: userSessions, user: users, profile: profileColumns })
      .from(userSessions)
      .innerJoin(users, eq(users.id, userSessions.userId))
      .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(and(eq(userSessions.tokenHash, hashToken(token)), gt(userSessions.expiresAt, now())))
      .limit(1);
    return row ?? null;
  }

  /** Photo par défaut du compte, lue seulement pour être envoyée ou copiée dans une ROOM. */
  async function photoOf(userId: string): Promise<{ data: Buffer; mime: string } | null> {
    const [row] = await db
      .select({ data: userProfiles.photoData, mime: userProfiles.photoMimeType })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);
    return row?.data && row.mime ? { data: row.data, mime: row.mime } : null;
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

  return {
    upsertFromGoogle,
    register,
    loginWithPassword,
    addPassword,
    changePassword,
    linkGoogle,
    unlinkGoogle,
    createSession, fromSession, photoOf, logout, updateNickname, setPhoto, setComposition, deleteAccount, purgeExpiredSessions };
}

export type AccountService = ReturnType<typeof createAccountService>;
