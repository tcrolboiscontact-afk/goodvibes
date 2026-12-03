import type {
  CardView,
  CollectionDetail,
  CollectionOverview,
  GuessResult,
  OnlineClientToServer,
  OnlineMyState,
  OnlineRoomState,
  OnlineServerToClient,
  OnlineStatus,
  OnlineSearchOptions,
} from '@musicover/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { call } from './account.js';

export const onlineApi = {
  status: () => call<OnlineStatus>('GET', '/api/online/status'),
  collection: () => call<CollectionOverview>('GET', '/api/collection'),
  victoryTrack: () => call<{ victoryTrackId: string | null }>('GET', '/api/collection/victory-track'),
  setVictoryTrack: (trackId: string | null) =>
    call<{ victoryTrackId: string | null }>('PUT', '/api/collection/victory-track', JSON.stringify({ trackId }), 'application/json'),
  collectionDetail: (key: string) => call<CollectionDetail>('GET', `/api/collection/${encodeURIComponent(key)}`),
  friendCollection: (userId: string) => call<CollectionOverview>('GET', `/api/friends/${encodeURIComponent(userId)}/cards`),
  friendCollectionDetail: (userId: string, key: string) =>
    call<CollectionDetail>('GET', `/api/friends/${encodeURIComponent(userId)}/cards/collections/${encodeURIComponent(key)}`),
  /** Demande d'ami à un joueur croisé dans une partie en ligne (vérifié par le serveur). */
  addPlayerFriend: (userId: string) => call<{ status: 'PENDING' | 'ACCEPTED' }>('POST', `/api/online/players/${encodeURIComponent(userId)}/friend`),
  /** Carte offerte du mois (VIP) : une silhouette d'une collection presque complète. */
  giftCard: (key: string, slot: number) =>
    call<{ card: CardView; completed: string[] }>('POST', `/api/collection/${encodeURIComponent(key)}/gift`, JSON.stringify({ slot }), 'application/json'),
  dismissInvitation: (id: string) => call<{ ok: true }>('POST', `/api/online/invitations/${id}/dismiss`),
};

/** Extrait d'une carte possédée (écoute dans la Collection). */
export const cardAudioUrl = (trackId: string) => `/api/collection/cards/${encodeURIComponent(trackId)}/audio`;

/** Extrait d'une carte d'un ami (réservé aux amis, revérifié par le serveur). */
export const friendCardAudioUrl = (userId: string, trackId: string) =>
  `/api/friends/${encodeURIComponent(userId)}/cards/${encodeURIComponent(trackId)}/audio`;

type OnlineSocket = Socket<OnlineServerToClient, OnlineClientToServer>;

export type OnlineConnection = 'idle' | 'connecting' | 'searching' | 'in-game' | 'left' | 'error';

const ERRORS: Record<string, string> = {
  UNAUTHORIZED: 'Connecte-toi à ton compte pour jouer en ligne.',
  ALREADY_CONNECTED: 'Tu joues déjà en ligne sur un autre appareil ou onglet.',
  FORBIDDEN: 'Connexion refusée.',
};

/** Temps toléré hors de la page avant de quitter la partie (notification, verrouillage bref). */
export const HIDDEN_GRACE_MS = 3_000;

/**
 * Connexion au mode en ligne : ouverte seulement au clic sur « Rechercher une partie ».
 * Pas de reconnexion automatique : quitter la page = quitter la partie (VALIDÉ).
 */
export function useOnlineGame() {
  const socketRef = useRef<OnlineSocket | null>(null);
  const [state, setState] = useState<OnlineRoomState | null>(null);
  const [me, setMe] = useState<OnlineMyState | null>(null);
  const [connection, setConnection] = useState<OnlineConnection>('idle');
  const [error, setError] = useState<string | null>(null);
  /** Écart d'horloge serveur − appareil (ms). */
  const [clockOffset, setClockOffset] = useState(0);
  /** Connexion ouverte (emotes). */
  const [socket, setSocket] = useState<OnlineSocket | null>(null);

  const close = useCallback((next: OnlineConnection) => {
    const s = socketRef.current;
    socketRef.current = null;
    s?.disconnect();
    setSocket(null);
    setConnection(next);
  }, []);

  /** Recherche de partie, ou entrée dans la salle d'un ami qui m'a invité. */
  const start = useCallback((inviteId?: string, opts: OnlineSearchOptions = {}) => {
    if (socketRef.current) return;
    setError(null);
    setState(null);
    setMe(null);
    setConnection('connecting');
    const socket: OnlineSocket = io('/online', { transports: ['websocket', 'polling'], reconnection: false, withCredentials: true });
    socketRef.current = socket;
    setSocket(socket);
    socket.on('connect', () => {
      const done = (res: { ok: true } | { ok: false; message: string }) => {
        if (res.ok) setConnection('searching');
        else {
          setError(res.message);
          close('error');
        }
      };
      if (inviteId) socket.emit('online.join', { inviteId }, done);
      else socket.emit('online.search', opts, done);
    });
    socket.on('connect_error', (err) => {
      setError(ERRORS[err.message] ?? 'Connexion au serveur impossible. Vérifie ton réseau.');
      close('error');
    });
    socket.on('disconnect', () => {
      if (socketRef.current === socket) {
        socketRef.current = null;
        setConnection((c) => (c === 'in-game' || c === 'searching' ? 'left' : c));
      }
    });
    socket.on('online.state', (s) => {
      setClockOffset(new Date(s.serverNow).getTime() - Date.now());
      setState(s);
      if (s.phase === 'finished') {
        setConnection('idle');
        // Partie terminée : plus rien à recevoir.
        socketRef.current = null;
        setSocket(null);
        socket.disconnect();
      } else if (s.phase !== 'lobby') setConnection('in-game');
    });
    socket.on('online.me', setMe);
    socket.on('online.closed', ({ message }) => {
      setError(message);
      close('error');
    });
  }, [close]);

  const leave = useCallback(() => {
    // Partie terminée : la connexion est déjà fermée, mais il faut quand même quitter l'écran
    // de fin (bouton « Retour » qui ne faisait rien, signalé par Tim le 03/12/2026).
    const s = socketRef.current;
    if (s) {
      s.emit('online.cancel', () => undefined);
      close('idle');
    } else setConnection('idle');
    setState(null);
    setMe(null);
  }, [close]);

  const guess = useCallback(async (text: string): Promise<GuessResult> => {
    const s = socketRef.current;
    if (!s) return { ok: false, error: 'DISCONNECTED', message: 'Tu n’es plus dans la partie.' };
    return s.timeout(8_000).emitWithAck('online.guess', { text }).catch(() => ({
      ok: false as const,
      error: 'TIMEOUT',
      message: 'Pas de réponse du serveur.',
    }));
  }, []);

  const invite = useCallback(async (userId: string): Promise<{ ok: true } | { ok: false; message: string }> => {
    const s = socketRef.current;
    if (!s) return { ok: false, message: 'Tu n’es plus dans la partie.' };
    return s
      .timeout(8_000)
      .emitWithAck('online.invite', { userId })
      .catch(() => ({ ok: false as const, message: 'Pas de réponse du serveur.' }));
  }, []);

  // Quitter la page ou l'appli = quitter la partie (après un court délai de grâce).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (!socketRef.current) return;
        timer = setTimeout(() => close('left'), HIDDEN_GRACE_MS);
      } else if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const onHide = () => close('left');
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHide);
      if (timer) clearTimeout(timer);
    };
  }, [close]);

  useEffect(
    () => () => {
      socketRef.current?.disconnect();
    },
    [],
  );

  const search = useCallback((opts: OnlineSearchOptions = {}) => start(undefined, opts), [start]);
  const join = useCallback((inviteId: string) => start(inviteId), [start]);
  return { state, me, connection, error, clockOffset, socket, search, join, invite, leave, guess };
}

/**
 * Temps restant (ms) avant une échéance serveur, recalculé régulièrement et au retour sur la
 * page (un téléphone suspend les minuteurs d'un onglet en arrière-plan).
 * `clockOffset` doit être stable : mesuré une fois à la réception de l'heure serveur.
 */
export function useRemaining(deadline: string | null, clockOffset: number, intervalMs = 250): number {
  const compute = useCallback(
    () => (deadline ? Math.max(0, new Date(deadline).getTime() - (Date.now() + clockOffset)) : 0),
    [deadline, clockOffset],
  );
  const [left, setLeft] = useState(compute);
  useEffect(() => {
    setLeft(compute());
    if (!deadline) return;
    const update = () => setLeft(compute());
    const id = setInterval(update, intervalMs);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    window.addEventListener('pageshow', update);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
      window.removeEventListener('pageshow', update);
    };
  }, [compute, deadline, intervalMs]);
  return left;
}

/** Écart d'horloge serveur − appareil, mesuré à la réception d'une heure serveur. */
export function measureOffset(serverNow: string): number {
  return new Date(serverNow).getTime() - Date.now();
}

export function formatClock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, '0')}` : `${s} s`;
}
