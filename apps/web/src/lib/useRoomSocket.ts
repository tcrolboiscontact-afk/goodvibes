import type { AckResponse, ClientToServerEvents, PublicRoomState, ServerToClientEvents } from '@musicover/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { StoredSession } from './session.js';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'unauthorized';

type RoomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Connexion temps réel à la ROOM : état public du lobby + statut de connexion. */
export function useRoomSocket(code: string, session: StoredSession | null) {
  const [state, setState] = useState<PublicRoomState | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const socketRef = useRef<RoomSocket | null>(null);

  useEffect(() => {
    if (!session) return;
    const socket: RoomSocket = io({
      auth: { roomCode: code, playerId: session.playerId, token: session.token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;
    socket.on('connect', () => setStatus('connected'));
    socket.on('disconnect', () => setStatus('reconnecting'));
    socket.on('connect_error', (err) => {
      if (err.message === 'UNAUTHORIZED' || err.message === 'FORBIDDEN') {
        setStatus('unauthorized');
        socket.disconnect();
      } else {
        setStatus('reconnecting');
      }
    });
    socket.on('room.state', (s) => {
      // Ignore un état plus ancien reçu en retard.
      setState((prev) => (prev && prev.version > s.version ? prev : s));
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [code, session]);

  const closeRegistration = useCallback(
    () =>
      new Promise<AckResponse>((resolve) => {
        const socket = socketRef.current;
        if (!socket?.connected) {
          resolve({ ok: false, error: 'NETWORK', message: 'Connexion perdue, réessaie.' });
          return;
        }
        socket.timeout(10_000).emit('room.close_registration', (err: Error | null, res?: AckResponse) => {
          resolve(err || !res ? { ok: false, error: 'TIMEOUT', message: 'Le serveur ne répond pas.' } : res);
        });
      }),
    [],
  );

  return { state, status, closeRegistration };
}
