import {
  EMOTE_PLAYER_LIMIT,
  EMOTE_ROOM_LIMIT,
  emoteSendSchema,
  fullBucket,
  isBaseEmote,
  onlineGuessSchema,
  onlineInviteSchema,
  onlineJoinSchema,
  onlineSearchSchema,
  type MusicStyleKey,
  takeToken,
  type EmoteAck,
  type TokenBucket,
  type OnlineClientToServer,
  type OnlineServerToClient,
} from '@musicover/shared';
import type { FastifyBaseLogger } from 'fastify';
import { profilePicture, showsAvatar } from '../accounts/avatar.js';
import type { Namespace, Server, Socket } from 'socket.io';
import { randomUUID } from 'node:crypto';
import type { AccountService } from '../accounts/accountService.js';
import { equippedFromProfile } from '../accounts/achievementService.js';
import { SESSION_COOKIE } from '../accounts/accountRoutes.js';
import { DomainError } from '../errors.js';
import type { OnlineEngine, OnlineUser } from './onlineEngine.js';

interface OnlineSocketData {
  user: OnlineUser;
}

type OnlineNamespace = Namespace<OnlineClientToServer, OnlineServerToClient, Record<string, never>, OnlineSocketData>;
type OnlineSocket = Socket<OnlineClientToServer, OnlineServerToClient, Record<string, never>, OnlineSocketData>;

export const userChannel = (userId: string) => `online-user:${userId}`;

/** Lit un cookie de l'en-tête brut (pas de dépendance supplémentaire). */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** Origine autorisée : même hôte que la requête, ou origine configurée (dev). */
export function originAllowed(origin: string | undefined, host: string | undefined, allowed: readonly string[]): boolean {
  if (!origin) return true;
  if (allowed.includes(origin)) return true;
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Canal temps réel du mode en ligne : espace Socket.IO « /online », authentifié par la session
 * de compte (cookie httpOnly). Compte obligatoire, une seule connexion par compte (VALIDÉ).
 */
export function attachOnlineSocket(
  io: Server,
  deps: {
    accounts: AccountService;
    engine: OnlineEngine;
    corsOrigins: readonly string[];
    log: FastifyBaseLogger;
    isTester: (userId: string) => Promise<boolean>;
    ownedEmotes: (userId: string) => Promise<Set<string>>;
    requireFriend: (userId: string, friendId: string) => Promise<void>;
  },
) {
  const nsp = io.of('/online') as unknown as OnlineNamespace;
  /** Connexion en cours par compte. */
  const sockets = new Map<string, string>();

  nsp.use((socket, next) => {
    const headers = socket.handshake.headers;
    if (!originAllowed(headers.origin, headers.host, deps.corsOrigins)) return next(new Error('FORBIDDEN'));
    deps.accounts
      .fromSession(readCookie(headers.cookie, SESSION_COOKIE))
      .then(async (row) => {
        if (!row) return next(new Error('UNAUTHORIZED'));
        if (sockets.has(row.user.id)) return next(new Error('ALREADY_CONNECTED'));
        socket.data.user = {
          userId: row.user.id,
          nickname: row.profile.nickname,
          // Photo, ou avatar en couches (au choix du joueur, et toujours faute de photo).
          photoUrl: profilePicture(row.profile, `/api/online/players/${row.user.id}/photo?v=${row.profile.photoVersion}`),
          // Les accessoires sont placés sur la photo : pas sur l'avatar.
          composition: showsAvatar(row.profile) ? [] : row.profile.composition,
          // Cosmétiques équipés, visibles par les autres joueurs comme entre amis.
          ...equippedFromProfile(row.profile),
          tester: await deps.isTester(row.user.id),
        };
        sockets.set(row.user.id, socket.id);
        next();
      })
      .catch(() => next(new Error('UNAUTHORIZED')));
  });

  const fail = (err: unknown) =>
    err instanceof DomainError
      ? { ok: false as const, error: err.code, message: err.message }
      : { ok: false as const, error: 'INTERNAL', message: 'Erreur interne.' };

  /** Débit des emotes par partie (en mémoire, comme entre amis). */
  const roomBuckets = new Map<string, TokenBucket>();
  const ownedCache = new Map<string, { keys: Set<string>; at: number }>();

  async function sendEmote(userId: string, payload: unknown, bucket: { value: TokenBucket }): Promise<EmoteAck> {
    const parsed = emoteSendSchema.safeParse(payload);
    if (!parsed.success) return { ok: false, error: 'VALIDATION', message: 'Emote inconnue.' };
    const room = deps.engine.roomOf(userId);
    if (!room || room.phase === 'finished') return { ok: false, error: 'INVALID_STATE', message: 'Les emotes sont disponibles pendant la partie.' };
    const t = Date.now();
    const mine = takeToken(bucket.value, EMOTE_PLAYER_LIMIT, t);
    bucket.value = mine.bucket;
    if (!mine.ok) return { ok: false, error: 'RATE_LIMITED', message: 'Doucement ! Attends un instant.', retryAfterMs: mine.retryAfterMs };
    const shared = takeToken(roomBuckets.get(room.id) ?? fullBucket(EMOTE_ROOM_LIMIT, t), EMOTE_ROOM_LIMIT, t);
    if (!shared.ok) {
      roomBuckets.set(room.id, shared.bucket);
      return { ok: false, error: 'RATE_LIMITED', message: 'Trop d’emotes en même temps, réessaie.', retryAfterMs: shared.retryAfterMs };
    }
    if (!isBaseEmote(parsed.data.emote)) {
      let owned = ownedCache.get(userId);
      if (!owned || t - owned.at > 30_000) {
        owned = { keys: await deps.ownedEmotes(userId), at: t };
        ownedCache.set(userId, owned);
      }
      if (!owned.keys.has(parsed.data.emote)) return { ok: false, error: 'FORBIDDEN', message: 'Cette emote n’est pas à toi.' };
    }
    roomBuckets.set(room.id, shared.bucket);
    const shown = { id: randomUUID(), playerId: userId, emote: parsed.data.emote };
    for (const id of deps.engine.roomMates(userId)) nsp.to(userChannel(id)).emit('emote.shown', shown);
    return { ok: true };
  }

  nsp.on('connection', (socket: OnlineSocket) => {
    const { user } = socket.data;
    void socket.join(userChannel(user.userId));
    let lastGuess = 0;
    const emoteBucket = { value: fullBucket(EMOTE_PLAYER_LIMIT, Date.now()) };
    socket.emit('emote.config', { enabled: true });

    socket.on('emote.send', (payload, ack) => {
      if (typeof ack !== 'function') return;
      sendEmote(user.userId, payload, emoteBucket)
        .then(ack)
        .catch((err: unknown) => {
          deps.log.error({ err }, 'online emote failed');
          ack({ ok: false, error: 'INTERNAL', message: 'Erreur interne.' });
        });
    });

    socket.on('online.join', (payload, ack) => {
      if (typeof ack !== 'function') return;
      const parsed = onlineJoinSchema.safeParse(payload);
      if (!parsed.success) return ack({ ok: false, error: 'VALIDATION', message: 'Invitation invalide.' });
      deps.engine
        .join(user, parsed.data.inviteId)
        .then(() => ack({ ok: true }))
        .catch((err: unknown) => {
          if (!(err instanceof DomainError)) deps.log.error({ err }, 'online join failed');
          ack(fail(err));
        });
    });

    socket.on('online.invite', (payload, ack) => {
      if (typeof ack !== 'function') return;
      const parsed = onlineInviteSchema.safeParse(payload);
      if (!parsed.success) return ack({ ok: false, error: 'VALIDATION', message: 'Ami invalide.' });
      deps
        .requireFriend(user.userId, parsed.data.userId)
        .then(() => {
          deps.engine.invite(user.userId, parsed.data.userId);
          ack({ ok: true });
        })
        .catch((err: unknown) => {
          if (!(err instanceof DomainError)) deps.log.error({ err }, 'online invite failed');
          ack(fail(err));
        });
    });

    socket.on('online.search', (payload, maybeAck) => {
      // Ancienne page (avant les options VIP) : l'accusé de réception vient en premier.
      const ack = typeof payload === 'function' ? (payload as typeof maybeAck) : maybeAck;
      if (typeof ack !== 'function') return;
      const parsed = onlineSearchSchema.safeParse(typeof payload === 'function' || payload == null ? {} : payload);
      if (!parsed.success) return ack({ ok: false, error: 'VALIDATION', message: 'Recherche invalide.' });
      deps.engine
        .search(user, { dailyBonus: parsed.data.dailyBonus, style: (parsed.data.style ?? null) as MusicStyleKey | null })
        .then(() => ack({ ok: true }))
        .catch((err: unknown) => {
          if (!(err instanceof DomainError)) deps.log.error({ err }, 'online search failed');
          ack(fail(err));
        });
    });

    socket.on('online.cancel', (ack) => {
      if (typeof ack !== 'function') return;
      deps.engine
        .leave(user.userId)
        .then(() => ack({ ok: true }))
        .catch((err: unknown) => ack(fail(err)));
    });

    socket.on('online.guess', (payload, ack) => {
      if (typeof ack !== 'function') return;
      const parsed = onlineGuessSchema.safeParse(payload);
      if (!parsed.success) return ack({ ok: false, error: 'VALIDATION', message: 'Réponse invalide.' });
      // Anti-rafale : une réponse toutes les 300 ms au plus.
      const t = Date.now();
      if (t - lastGuess < 300) return ack({ ok: false, error: 'RATE_LIMITED', message: 'Doucement !' });
      lastGuess = t;
      deps.engine
        .guess(user.userId, parsed.data.text)
        .then(ack)
        .catch((err: unknown) => {
          deps.log.error({ err }, 'online guess failed');
          ack(fail(err));
        });
    });

    socket.on('disconnect', () => {
      if (sockets.get(user.userId) === socket.id) sockets.delete(user.userId);
      ownedCache.delete(user.userId);
      const room = deps.engine.roomOf(user.userId);
      if (room && deps.engine.roomMates(user.userId).length <= 1) roomBuckets.delete(room.id);
      // Quitter la page ou l'appli = quitter la partie (seule la suite est perdue).
      void deps.engine.leave(user.userId).catch((err: unknown) => deps.log.error({ err }, 'online leave failed'));
    });
  });

  return {
    emitState: (userIds: string[], state: Parameters<OnlineServerToClient['online.state']>[0]) => {
      for (const id of userIds) nsp.to(userChannel(id)).emit('online.state', state);
    },
    emitMe: (userId: string, me: Parameters<OnlineServerToClient['online.me']>[0]) => {
      nsp.to(userChannel(userId)).emit('online.me', me);
    },
  };
}
