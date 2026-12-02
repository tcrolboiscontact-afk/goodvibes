import {
  onlineGuessSchema,
  type OnlineClientToServer,
  type OnlineServerToClient,
} from '@musicover/shared';
import type { FastifyBaseLogger } from 'fastify';
import type { Namespace, Server, Socket } from 'socket.io';
import type { AccountService } from '../accounts/accountService.js';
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
  deps: { accounts: AccountService; engine: OnlineEngine; corsOrigins: readonly string[]; log: FastifyBaseLogger },
) {
  const nsp = io.of('/online') as unknown as OnlineNamespace;
  /** Connexion en cours par compte. */
  const sockets = new Map<string, string>();

  nsp.use((socket, next) => {
    const headers = socket.handshake.headers;
    if (!originAllowed(headers.origin, headers.host, deps.corsOrigins)) return next(new Error('FORBIDDEN'));
    deps.accounts
      .fromSession(readCookie(headers.cookie, SESSION_COOKIE))
      .then((row) => {
        if (!row) return next(new Error('UNAUTHORIZED'));
        if (sockets.has(row.user.id)) return next(new Error('ALREADY_CONNECTED'));
        socket.data.user = {
          userId: row.user.id,
          nickname: row.profile.nickname,
          photoUrl: row.profile.photoData ? `/api/online/players/${row.user.id}/photo?v=${row.profile.photoVersion}` : null,
          composition: row.profile.composition,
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

  nsp.on('connection', (socket: OnlineSocket) => {
    const { user } = socket.data;
    void socket.join(userChannel(user.userId));
    let lastGuess = 0;

    socket.on('online.search', (ack) => {
      if (typeof ack !== 'function') return;
      deps.engine
        .search(user)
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
