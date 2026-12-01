import { normalizeRoomCode, type PrivatePlayerState, type PublicPlayer, type PublicRoomState } from '@musicover/shared';
import { useMemo } from 'react';
import { Link, Outlet, useOutletContext, useParams } from 'react-router';
import { MainScreen } from '../components/main/MainScreen.js';
import { Notice, Screen, Title } from '../components/ui.js';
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

  if (status === 'closed') {
    return (
      <Screen>
        <Title>ROOM fermée</Title>
        <Notice>Merci d’avoir joué ! Les photos ont été supprimées.</Notice>
        <Link to="/" className="underline">
          Retour à l’accueil
        </Link>
      </Screen>
    );
  }

  if (!session || status === 'unauthorized') {
    return (
      <Screen>
        <Title>Session introuvable</Title>
        <Notice tone="error">Ta session pour cette ROOM n’existe pas sur cet appareil ou n’est plus valide.</Notice>
        <Link to={`/r/${code}`} className="underline">
          Rejoindre la ROOM {code}
        </Link>
      </Screen>
    );
  }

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
