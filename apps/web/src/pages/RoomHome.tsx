import { usesSongRange } from '@musicover/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { InviteFriendsCard } from '../components/InviteFriendsCard.js';
import { PlayerList } from '../components/PlayerList.js';
import { QrCode } from '../components/QrCode.js';
import { SelectionPanel } from '../components/SelectionPanel.js';
import { SettingsPanel } from '../components/SettingsPanel.js';
import { Button, Card, Notice, Title } from '../components/ui.js';
import { GameView } from '../components/game/GameView.js';
import { api, errorMessage } from '../lib/api.js';
import { useJoinUrl } from '../lib/joinUrl.js';
import { useRoom } from './RoomLayout.js';

/** Écran principal d'une ROOM avant lancement : lobby (LOBBY) puis sélection (SELECTION). */
export function RoomHome() {
  const room = useRoom();
  const { code, session, state, privateState, me, isHost } = room;
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const { url: joinUrl, loading: joinLoading } = useJoinUrl(code);

  if (!state) return <Notice>Chargement…</Notice>;
  if (state.game) return <GameView room={room} />;

  const playerCount = state.players.filter((p) => p.isPlaying).length;
  const canClose = isHost && state.registrationOpen && playerCount >= state.minPlayers;

  async function onClose() {
    setBusy(true);
    setActionError(null);
    const res = await room.socket.closeRegistration();
    if (!res.ok) setActionError(res.message);
    setBusy(false);
  }

  async function onStart() {
    setBusy(true);
    setActionError(null);
    try {
      await api.startGame(code, session);
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function onCopy() {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <Title subtitle={isHost ? 'Tu es le maître du jeu' : me ? `Connecté en tant que ${me.nickname}` : undefined}>
        ROOM <span className="font-mono tracking-widest">{code}</span>
      </Title>

      {me && me.isPlaying && !me.photoUrl && (
        <Notice tone="error">
          La photo est obligatoire.{' '}
          <Link to="profil" className="underline">
            Ajouter ma photo
          </Link>
        </Notice>
      )}
      {me?.photoUrl && (
        <Link to="profil" className="text-sm text-muted underline">
          Modifier mon pseudo, ma photo, mes accessoires
        </Link>
      )}

      {/* Ordinateur : invitation, sélection et réglages à gauche ; joueurs et actions du MDJ à droite. */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
      {state.status === 'LOBBY' && (
        <Card className="flex flex-col items-center gap-3">
          {joinUrl ? (
            <QrCode value={joinUrl} label={`QR code pour rejoindre la ROOM ${code}`} />
          ) : (
            !joinLoading && (
              <Notice tone="error">
                Adresse réseau du PC introuvable : ouvre le jeu via l’adresse IP du PC (voir DEMARRAGE.md) ou
                définis PUBLIC_BASE_URL.
              </Notice>
            )
          )}
          <p className="font-mono text-3xl tracking-[0.3em]">{code}</p>
          {joinUrl && (
            <>
              <p className="text-center text-sm break-all text-muted">
                ou tape <span className="font-mono text-fg select-all">{joinUrl}</span>
              </p>
              <button type="button" onClick={onCopy} className="min-h-11 text-sm text-muted underline">
                {copied ? 'Lien copié' : 'Copier le lien d’invitation'}
              </button>
            </>
          )}
        </Card>
      )}

      {state.status === 'SELECTION' && privateState && privateState.requiredSongCount > 0 && (
        <SelectionPanel
          code={code}
          session={session}
          privateState={privateState}
          randomCount={usesSongRange(state.settings)}
          onChange={room.setPrivateState}
        />
      )}

      {(state.status === 'LOBBY' || state.status === 'SELECTION') && (
        <SettingsPanel code={code} session={session} settings={state.settings} status={state.status} editable={isHost} />
      )}
      </div>

      <div className="flex flex-col gap-6 lg:sticky lg:top-6">

      {isHost && state.status === 'SELECTION' && (
        <div className="flex flex-col gap-2">
          {actionError && <Notice tone="error">{actionError}</Notice>}
          <p className="text-center text-sm text-muted">
            {state.players.filter((p) => p.isPlaying).every((p) => p.selectionComplete && p.photoUrl)
              ? 'Tout le monde est prêt.'
              : 'Le lancement est possible quand chaque joueur a sa photo et une sélection complète.'}
          </p>
          <Button onClick={onStart} busy={busy}>
            Lancer la partie
          </Button>
        </div>
      )}

      <Card>
        <h2 className="mb-3 text-sm font-medium text-muted">
          Joueurs ({playerCount} · minimum {state.minPlayers})
        </h2>
        <PlayerList players={state.players} meId={session.playerId} showSelection={state.status === 'SELECTION'} />
      </Card>

      {state.status === 'LOBBY' && <InviteFriendsCard code={code} session={session} />}

      {isHost && state.registrationOpen && (
        <div className="flex flex-col gap-2">
          {actionError && <Notice tone="error">{actionError}</Notice>}
          {!canClose && (
            <p className="text-center text-sm text-muted">
              Encore {Math.max(0, state.minPlayers - playerCount)} joueur(s) pour pouvoir fermer les inscriptions.
            </p>
          )}
          <Button onClick={onClose} disabled={!canClose || room.status !== 'connected'} busy={busy}>
            Fermer les inscriptions
          </Button>
        </div>
      )}
      </div>
      </div>
    </>
  );
}
