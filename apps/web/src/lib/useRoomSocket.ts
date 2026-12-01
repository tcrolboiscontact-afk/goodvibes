import type {
  AckResponse,
  ClientToServerEvents,
  PlaybackEvent,
  PrivatePlayerState,
  PublicRoomState,
  ServerToClientEvents,
} from '@musicover/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { StoredSession } from './session.js';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'unauthorized' | 'closed';

export type RoomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Connexion temps réel à la ROOM : état public, état privé du joueur et statut de connexion. */
export function useRoomSocket(code: string, session: StoredSession | null) {
  const [state, setState] = useState<PublicRoomState | null>(null);
  const [privateState, setPrivateState] = useState<PrivatePlayerState | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const socketRef = useRef<RoomSocket | null>(null);
  /** Socket courant, en état React : permet à d'autres modules (emotes) d'y brancher leurs écouteurs. */
  const [socket, setSocket] = useState<RoomSocket | null>(null);

  useEffect(() => {
    if (!session) return;
    const socket: RoomSocket = io({
      auth: { roomCode: code, playerId: session.playerId, token: session.token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;
    setSocket(socket);
    // « fermée » et « refusée » sont définitifs : la déconnexion qui suit ne doit pas les écraser
    // (sinon l'écran reste figé au lieu de revenir à l'accueil après « Fermer la ROOM »).
    const keepFinal = (next: ConnectionStatus) => (prev: ConnectionStatus) =>
      prev === 'closed' || prev === 'unauthorized' ? prev : next;
    socket.on('connect', () => setStatus(keepFinal('connected')));
    socket.on('disconnect', () => setStatus(keepFinal('reconnecting')));
    socket.on('connect_error', (err) => {
      if (err.message === 'UNAUTHORIZED' || err.message === 'FORBIDDEN') {
        setStatus('unauthorized');
        socket.disconnect();
      } else {
        setStatus(keepFinal('reconnecting'));
      }
    });
    socket.on('room.state', (s) => {
      // Ignore un état plus ancien reçu en retard.
      setState((prev) => (prev && prev.version > s.version ? prev : s));
    });
    socket.on('player.private', setPrivateState);
    socket.on('session.revoked', ({ reason }) => {
      setStatus(reason === 'ROOM_CLOSED' ? 'closed' : 'unauthorized');
      socket.disconnect();
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [code, session]);

  const emitWithAck = useCallback(
    (send: (socket: RoomSocket, cb: (err: Error | null, res?: AckResponse) => void) => void) =>
      new Promise<AckResponse>((resolve) => {
        const socket = socketRef.current;
        if (!socket?.connected) {
          resolve({ ok: false, error: 'NETWORK', message: 'Connexion perdue, réessaie.' });
          return;
        }
        send(socket, (err, res) =>
          resolve(err || !res ? { ok: false, error: 'TIMEOUT', message: 'Le serveur ne répond pas.' } : res),
        );
      }),
    [],
  );

  const closeRegistration = useCallback(
    () => emitWithAck((s, cb) => s.timeout(10_000).emit('room.close_registration', cb)),
    [emitWithAck],
  );

  const sendPlayback = useCallback(
    (event: PlaybackEvent) => emitWithAck((s, cb) => s.timeout(10_000).emit('game.playback', event, cb)),
    [emitWithAck],
  );

  /** Décalage horloge serveur − horloge locale (ms), mis à jour à chaque état reçu. */
  const [clockOffset, setClockOffset] = useState(0);
  useEffect(() => {
    if (state?.game?.serverNow) setClockOffset(Date.parse(state.game.serverNow) - Date.now());
  }, [state?.game?.serverNow]);

  return {
    state,
    privateState,
    setPrivateState,
    status,
    closeRegistration,
    sendPlayback,
    clockOffset,
    emitWithAck,
    socketRef,
    socket,
  };
}
