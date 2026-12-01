import { normalizeRoomCode, type PrivatePlayerState, type PublicPlayer, type PublicRoomState } from '@musicover/shared';
import { useEffect, useMemo } from 'react';
import { Navigate, Outlet, useNavigate, useOutletContext, useParams } from 'react-router';
import { MainScreen } from '../components/main/MainScreen.js';
import { Notice, Screen } from '../components/ui.js';
import { sessions, type StoredSession } from '../lib/session.js';
import { useRoomSocket, type ConnectionStatus } from '../lib/useRoomSocket.js';

export interface RoomContext {
  code: string;
  session: StoredSession;
  state: PublicRoomState | null;
  privateState: PrivatePlayerState | null;
  setPrivateState: (s: PrivatePlayerState) => void;
  me: PublicPlayer | undefined;
  isHost: boolean;
  status: ConnectionStatus;
  socket: ReturnType<typeof useRoomSocket>;
}

export const useRoom = () => useOutletContext<RoomContext>();

const STATUS_LABEL: Record<ConnectionStatus, string | null> = {
  connecting: 'Connexion…',
  connected: null,
  reconnecting: 'Connexion perdue, reconnexion en cours…',
  unauthorized: null,
  closed: null,
};

/** Conteneur des écrans d'une ROOM : session locale + connexion temps réel partagées. */
export function RoomLayout() {
  const code = normalizeRoomCode(useParams().code ?? '');
  const session = useMemo(() => sessions.get(code), [code]);
  const socket = useRoomSocket(code, session);
  const { state, privateState, setPrivateState, status } = socket;
  const navigate = useNavigate();

  // ROOM fermée ou disparue (ou session refusée) : retour à l'accueil avec un message.
  const gone = status === 'closed' || status === 'unauthorized';
  useEffect(() => {
    if (!gone) return;
    sessions.clear(code);
    navigate('/', {
      replace: true,
      state: { notice: status === 'closed' ? 'La partie est terminée, la ROOM a été fermée.' : 'Cette ROOM n’existe plus.' },
    });
  }, [gone, status, code, navigate]);

  // Pas de session sur cet appareil : passage par la page d'invitation.
  if (!session) return <Navigate to={`/r/${code}`} replace />;
  if (gone) return null;

  const me = state?.players.find((p) => p.id === session.playerId);
  const ctx: RoomContext = {
    code,
    session,
    state,
    privateState,
    setPrivateState,
    me,
    isHost: me?.isHost === true,
    status,
    socket,
  };

  // Double affichage : l'appareil du MDJ devient l'écran principal (plein écran, sans défilement).
  if (ctx.isHost && me && !me.isPlaying) {
    return (
      <>
        {STATUS_LABEL[status] && (
          <div className="fixed top-2 left-1/2 z-30 -translate-x-1/2">
            <Notice>{STATUS_LABEL[status]}</Notice>
          </div>
        )}
        <MainScreen room={ctx} />
      </>
    );
  }

  return (
    <Screen width="wide">
      {STATUS_LABEL[status] && <Notice>{STATUS_LABEL[status]}</Notice>}
      <Outlet context={ctx} />
    </Screen>
  );
}
