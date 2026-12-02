import type {
  CollectionDetail,
  CollectionOverview,
  GuessResult,
  OnlineClientToServer,
  OnlineMyState,
  OnlineRoomState,
  OnlineServerToClient,
  OnlineStatus,
} from '@musicover/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { call } from './account.js';

export const onlineApi = {
  status: () => call<OnlineStatus>('GET', '/api/online/status'),
  collection: () => call<CollectionOverview>('GET', '/api/collection'),
  collectionDetail: (key: string) => call<CollectionDetail>('GET', `/api/collection/${encodeURIComponent(key)}`),
};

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

  const close = useCallback((next: OnlineConnection) => {
    const s = socketRef.current;
    socketRef.current = null;
    s?.disconnect();
    setConnection(next);
  }, []);

  const search = useCallback(() => {
    if (socketRef.current) return;
    setError(null);
    setState(null);
    setMe(null);
    setConnection('connecting');
    const socket: OnlineSocket = io('/online', { transports: ['websocket', 'polling'], reconnection: false, withCredentials: true });
    socketRef.current = socket;
    socket.on('connect', () => {
      socket.emit('online.search', (res) => {
        if (res.ok) setConnection('searching');
        else {
          setError(res.message);
          close('error');
        }
      });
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
    const s = socketRef.current;
    if (!s) return;
    s.emit('online.cancel', () => undefined);
    close('idle');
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

  return { state, me, connection, error, clockOffset, search, leave, guess };
}

/** Temps restant (ms) avant une échéance serveur, recalculé régulièrement. */
export function useRemaining(deadline: string | null, clockOffset: number, intervalMs = 250): number {
  const compute = useCallback(
    () => (deadline ? Math.max(0, new Date(deadline).getTime() - (Date.now() + clockOffset)) : 0),
    [deadline, clockOffset],
  );
  const [left, setLeft] = useState(compute);
  useEffect(() => {
    setLeft(compute());
    if (!deadline) return;
    const id = setInterval(() => setLeft(compute()), intervalMs);
    return () => clearInterval(id);
  }, [compute, deadline, intervalMs]);
  return left;
}

export function formatClock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, '0')}` : `${s} s`;
}
