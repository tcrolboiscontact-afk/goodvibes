import { normalizeRoomCode, type PublicPlayer } from '@musicover/shared';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { QrCode } from '../components/QrCode.js';
import { Button, Card, Notice, Screen, Title } from '../components/ui.js';
import { sessions } from '../lib/session.js';
import { useRoomSocket, type ConnectionStatus } from '../lib/useRoomSocket.js';

const STATUS_LABEL: Record<ConnectionStatus, string | null> = {
  connecting: 'Connexion…',
  connected: null,
  reconnecting: 'Connexion perdue, reconnexion en cours…',
  unauthorized: null,
};

/** Lobby temps réel : /room/:code */
export function LobbyPage() {
  const code = normalizeRoomCode(useParams().code ?? '');
  const session = useMemo(() => sessions.get(code), [code]);
  const { state, status, closeRegistration } = useRoomSocket(code, session);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const joinUrl = `${window.location.origin}/r/${code}`;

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
  const isHost = me?.isHost === true;
  const playerCount = state?.players.length ?? 0;
  const canClose = isHost && state?.registrationOpen && playerCount >= (state?.minPlayers ?? 3);

  async function onClose() {
    setBusy(true);
    setActionError(null);
    const res = await closeRegistration();
    if (!res.ok) setActionError(res.message);
    setBusy(false);
  }

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Screen>
      <Title subtitle={isHost ? 'Tu es le maître du jeu' : me ? `Connecté en tant que ${me.nickname}` : undefined}>
        ROOM <span className="font-mono tracking-widest">{code}</span>
      </Title>

      {STATUS_LABEL[status] && <Notice>{STATUS_LABEL[status]}</Notice>}

      {state?.registrationOpen && (
        <Card className="flex flex-col items-center gap-3">
          <QrCode value={joinUrl} label={`QR code pour rejoindre la ROOM ${code}`} />
          <p className="font-mono text-3xl tracking-[0.3em]">{code}</p>
          <button type="button" onClick={onCopy} className="min-h-11 text-sm text-muted underline">
            {copied ? 'Lien copié' : 'Copier le lien d’invitation'}
          </button>
        </Card>
      )}

      {state && !state.registrationOpen && (
        <Notice>Inscriptions fermées. La sélection musicale arrive bientôt.</Notice>
      )}

      <Card>
        <h2 className="mb-3 text-sm font-medium text-muted">
          Joueurs ({playerCount}
          {state ? ` · minimum ${state.minPlayers}` : ''})
        </h2>
        {!state ? (
          <p className="text-sm text-muted">Chargement…</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {state.players.map((p) => (
              <PlayerRow key={p.id} player={p} isMe={p.id === session.playerId} />
            ))}
          </ul>
        )}
      </Card>

      {isHost && state?.registrationOpen && (
        <div className="flex flex-col gap-2">
          {actionError && <Notice tone="error">{actionError}</Notice>}
          {!canClose && (
            <p className="text-center text-sm text-muted">
              Encore {Math.max(0, state.minPlayers - playerCount)} joueur(s) pour pouvoir fermer les inscriptions.
            </p>
          )}
          <Button onClick={onClose} disabled={!canClose || status !== 'connected'} busy={busy}>
            Fermer les inscriptions
          </Button>
        </div>
      )}
    </Screen>
  );
}

function PlayerRow({ player, isMe }: { player: PublicPlayer; isMe: boolean }) {
  return (
    <li className="flex min-h-11 items-center justify-between gap-3">
      <span className="flex items-center gap-2 truncate">
        <span className="truncate">{player.nickname}</span>
        {isMe && <span className="text-xs text-muted">(toi)</span>}
        {player.isHost && <span className="rounded-md border border-line px-1.5 text-xs">MDJ</span>}
      </span>
      <span className="flex items-center gap-2 text-xs text-muted">
        <span
          aria-hidden
          className={`size-2 rounded-full ${player.connected ? 'bg-success' : 'bg-line'}`}
        />
        {player.connected ? 'connecté' : 'déconnecté'}
      </span>
    </li>
  );
}
