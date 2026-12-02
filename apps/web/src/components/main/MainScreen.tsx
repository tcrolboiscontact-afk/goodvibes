import {
  INTERMISSION_DURATION_MS,
  REVEAL_DURATION_MS,
  VOTING_DURATION_MS,
  type PublicGameState,
  type PublicPlayer,
} from '@musicover/shared';
import { useState, type ReactNode } from 'react';
import { api, errorMessage } from '../../lib/api.js';
import { useJoinUrl } from '../../lib/joinUrl.js';
import { MAIN_DISPLAY, useEmotes } from '../../lib/emotes.js';
import { useHostPlayer } from '../../lib/useHostPlayer.js';
import type { RoomContext } from '../../pages/RoomLayout.js';
import { Avatar } from '../Avatar.js';
import { BannerBackdrop } from '../cosmetics/Banner.js';
import { QrCode } from '../QrCode.js';
import { EmoteLayer } from '../emotes/EmoteLayer.js';
import { EmoteRailToggle } from '../emotes/EmoteRailToggle.js';
import { SettingsPanel } from '../SettingsPanel.js';
import { Ceremony } from '../game/Ceremony.js';
import { Countdown } from '../game/Countdown.js';
import { HostAudio } from '../game/HostAudio.js';
import { HostControls } from '../game/HostControls.js';
import { Leaderboard } from '../game/Leaderboard.js';
import { RevealPanel } from '../game/RevealPanel.js';
import { AppleMusicLink } from '../brand/AppleMusicLink.js';
import { RoundRecap } from '../game/RoundRecap.js';
import { MoodBackground } from '../game/MoodBackground.js';
import { MenuIcon, PauseIcon, PlayIcon, RestartIcon, SettingsIcon, SkipIcon, StopIcon, CheckIcon } from '../game/icons.js';
import { StyledName, TitleTag } from '../PlayerName.js';

/**
 * Écran principal (double affichage, appareil du MDJ) : paysage 16/9, sans défilement.
 * Gauche : colonne fine d'icônes MDJ. Centre : musique en grand. Droite : classement en grand.
 */
export function MainScreen({ room }: { room: RoomContext }) {
  const { state, privateState, session, code, socket } = room;
  const [panel, setPanel] = useState<'settings' | 'menu' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hostPlayer = useHostPlayer(code, session, true);
  const emotes = useEmotes(socket.socket, MAIN_DISPLAY);
  const game = state?.game ?? null;

  if (!state) return <div className="fixed inset-0 flex items-center justify-center text-muted">Chargement…</div>;
  const players = state.players.filter((p) => p.isPlaying && p.status !== 'EXCLUDED');

  async function run(action: () => Promise<unknown>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const phase = game?.phase;
  const roundActive = phase === 'PLAYING' || phase === 'VOTING';

  return (
    <div className="fixed inset-0 grid grid-cols-[56px_minmax(0,1fr)_clamp(300px,28vw,480px)] overflow-hidden">
      {game && game.phase !== 'FINISHED' && <MoodBackground artworkUrl={game.song?.artworkUrl?.replace('300x300', '600x600')} seed={game.song?.title} />}
      {/* Colonne d'icônes MDJ */}
      <nav className="flex flex-col items-center gap-2 border-r border-line/60 py-4" aria-label="Commandes MDJ">
        {game && phase !== 'FINISHED' ? (
          <>
            {game.paused ? (
              <RailButton label="Reprendre" onClick={() => run(() => api.hostCommand(code, session, 'resume'))} disabled={busy}>
                <PlayIcon />
              </RailButton>
            ) : (
              <RailButton label="Pause" onClick={() => run(() => api.hostCommand(code, session, 'pause'))} disabled={busy}>
                <PauseIcon />
              </RailButton>
            )}
            <RailButton
              label="Passer ce morceau"
              disabled={busy || !roundActive}
              onClick={() => run(() => api.hostCommand(code, session, 'skip'), 'Passer ce morceau ? Aucun point ne sera attribué.')}
            >
              <SkipIcon />
            </RailButton>
            <RailButton
              label="Relancer la manche"
              disabled={busy || !roundActive}
              onClick={() => run(() => api.hostCommand(code, session, 'restart'), 'Relancer la manche ? Les votes de cette manche seront effacés.')}
            >
              <RestartIcon />
            </RailButton>
            <span className="flex-1" />
            <EmoteRailToggle emotes={emotes} onError={setError} />
            <RailButton label="Autres actions" onClick={() => setPanel(panel === 'menu' ? null : 'menu')} active={panel === 'menu'}>
              <MenuIcon />
            </RailButton>
          </>
        ) : game && phase === 'FINISHED' ? (
          <>
          <EmoteRailToggle emotes={emotes} onError={setError} />
          <RailButton label="Nouvelle partie" onClick={() => run(() => api.newGame(code, session), 'Lancer une nouvelle partie dans cette ROOM ? Les joueurs et les photos sont conservés ; les musiques, les votes et les scores de cette partie seront effacés.')}>
            <RestartIcon />
          </RailButton>
          <RailButton
            label="Fermer la ROOM"
            onClick={() =>
              run(
                () => api.closeRoom(code, session),
                'Fermer la ROOM ? Le récapitulatif ne sera plus consultable et les photos seront supprimées.',
              )
            }
          >
            <StopIcon />
          </RailButton>
          </>
        ) : !game ? (
          <RailButton label="Règles de la partie" onClick={() => setPanel(panel === 'settings' ? null : 'settings')} active={panel === 'settings'}>
            <SettingsIcon />
          </RailButton>
        ) : null}
      </nav>

      {/* Centre */}
      <main className="relative flex min-h-0 flex-col items-center justify-center gap-6 overflow-hidden p-8">
        {error && (
          <p role="alert" className="absolute top-4 rounded-lg bg-danger/15 px-4 py-2 text-danger">
            {error}
          </p>
        )}
        {game?.paused && (
          <span className="absolute top-6 rounded-full bg-surface px-5 py-2 text-xl font-semibold mc-pulse-soft">Pause</span>
        )}
        {!game && state.status === 'LOBBY' && (
          <LobbyCenter code={code} players={players} canClose={players.length >= state.minPlayers} busy={busy} onClose={() => run(() => api.closeRegistration(code, session))} minPlayers={state.minPlayers} />
        )}
        {!game && state.status === 'SELECTION' && (
          <SelectionCenter players={players} busy={busy} onStart={() => run(() => api.startGame(code, session))} />
        )}
        {game && <GameCenter game={game} players={players} clockOffset={socket.clockOffset} code={code} session={session} />}
        {game?.phase === 'FINISHED' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => api.newGame(code, session), 'Lancer une nouvelle partie dans cette ROOM ? Les joueurs et les photos sont conservés ; les musiques, les votes et les scores de cette partie seront effacés.')}
            className="absolute right-6 bottom-6 min-h-12 rounded-2xl bg-fg px-6 text-lg font-medium text-bg disabled:opacity-40"
          >
            Nouvelle partie
          </button>
        )}
        {game && phase !== 'FINISHED' && (
          <div className="absolute inset-x-8 bottom-4">
            <HostAudio
              game={game}
              playback={privateState?.hostPlayback ?? null}
              clockOffset={socket.clockOffset}
              sendPlayback={socket.sendPlayback}
              player={hostPlayer ?? undefined}
              compact
            />
          </div>
        )}

        {panel && (
          <div className="mc-fade-in absolute inset-y-4 left-4 z-20 w-[min(420px,90%)] overflow-y-auto rounded-2xl border border-line bg-bg p-2 shadow-2xl">
            {panel === 'settings' && (
              <SettingsPanel code={code} session={session} settings={state.settings} status={state.status} editable />
            )}
            {panel === 'menu' && game && <HostControls code={code} session={session} game={game} players={state.players} defaultOpen />}
          </div>
        )}
      </main>

      {/* Classement / joueurs */}
      <aside className="flex min-h-0 flex-col gap-3 overflow-hidden border-l border-line/60 p-4">
        <h2 className="text-sm font-medium tracking-wide text-muted uppercase">{game ? 'Classement' : `Joueurs (${players.length})`}</h2>
        <div className="min-h-0 flex-1 overflow-hidden">
          {game ? (
            <Leaderboard entries={game.leaderboard} players={state.players} deltas={game.reveal?.pointsDelta} variant="big" limit={10} />
          ) : (
            <ul className="grid grid-cols-2 gap-3">
              {players.map((p) => (
                <li
                  key={p.id}
                  className={`mc-pop flex items-center gap-2 ${p.banner ? 'relative isolate overflow-hidden rounded-xl px-2 py-1.5 text-white [&_.text-muted]:text-white/75' : ''}`}
                >
                  {p.banner && <BannerBackdrop bannerKey={p.banner} />}
                  <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={44} frame={p.frame} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-lg">
                        <StyledName nickname={p.nickname} effect={p.nameEffect} vip={p.vip} />
                      </span>
                      <TitleTag titleKey={p.title} size="sm" />
                    </span>
                    <span className="block text-xs text-muted">
                      {state.status === 'SELECTION' ? (p.selectionComplete ? 'prêt' : 'choisit…') : p.photoUrl ? 'prêt' : 'photo…'}
                      {!p.connected && ' · hors ligne'}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
      {game && <EmoteLayer items={emotes.items} players={state.players} variant="main" />}
    </div>
  );
}

function RailButton({
  label,
  onClick,
  disabled,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`flex size-11 items-center justify-center rounded-xl text-muted transition hover:bg-surface hover:text-fg disabled:opacity-30 ${
        active ? 'bg-surface text-fg' : ''
      }`}
    >
      {children}
    </button>
  );
}

function LobbyCenter({
  code,
  players,
  canClose,
  busy,
  onClose,
  minPlayers,
}: {
  code: string;
  players: PublicPlayer[];
  canClose: boolean;
  busy: boolean;
  onClose: () => void;
  minPlayers: number;
}) {
  const { url } = useJoinUrl(code);
  return (
    <div className="mc-fade-in flex h-full w-full items-center justify-center gap-[4vw]">
      <div className="aspect-square h-[min(58vh,28vw)] flex-none">{url && <QrCode value={url} label={`QR code pour rejoindre la ROOM ${code}`} />}</div>
      <div className="flex min-w-0 flex-col gap-4">
        <p className="text-2xl text-muted">Rejoignez la partie</p>
        <p className="font-mono text-[min(6vw,8rem)] leading-none font-semibold tracking-[0.15em]">{code}</p>
        {url && <p className="font-mono text-[min(1.6vw,1.5rem)] break-all text-muted">{url}</p>}
        <p className="text-lg text-muted">
          {players.length} joueur{players.length > 1 ? 's' : ''} · minimum {minPlayers}
        </p>
        <button
          type="button"
          onClick={onClose}
          disabled={!canClose || busy}
          className="mt-2 min-h-14 rounded-2xl bg-fg px-8 text-xl font-medium text-bg disabled:opacity-40"
        >
          Fermer les inscriptions
        </button>
      </div>
    </div>
  );
}

function SelectionCenter({ players, busy, onStart }: { players: PublicPlayer[]; busy: boolean; onStart: () => void }) {
  const ready = players.filter((p) => p.selectionComplete).length;
  return (
    <div className="mc-fade-in flex flex-col items-center gap-6 text-center">
      <p className="text-5xl font-semibold">Choisissez vos musiques</p>
      <p className="text-2xl text-muted">Sur vos téléphones, en secret.</p>
      <p className="text-3xl tabular-nums">
        {ready}/{players.length} prêts
      </p>
      <button
        type="button"
        onClick={onStart}
        disabled={busy}
        className="min-h-14 rounded-2xl bg-fg px-10 text-xl font-medium text-bg disabled:opacity-40"
      >
        Lancer la partie
      </button>
    </div>
  );
}

function GameCenter({
  game,
  players,
  clockOffset,
  code,
  session,
}: {
  game: PublicGameState;
  players: PublicPlayer[];
  clockOffset: number;
  code: string;
  session: RoomContext['session'];
}) {
  const frozen = game.paused ? game.pausedRemainingMs : null;
  if (game.phase === 'FINISHED') return <Ceremony game={game} players={players} variant="main" playSound code={code} session={session} />;
  if ((game.phase === 'REVEAL' || game.phase === 'INTERMISSION') && game.reveal) {
    return (
      <div key={`reveal-${game.roundNumber}`} className="flex w-full flex-col items-center gap-6">
        {game.phase === 'INTERMISSION' ? (
          <div className="w-full max-w-3xl">
            <h2 className="mb-3 text-center text-2xl font-semibold">Récap de la manche {game.roundNumber}</h2>
            <RoundRecap reveal={game.reveal} players={players} variant="main" />
          </div>
        ) : (
          <RevealPanel reveal={game.reveal} players={players} variant="main" />
        )}
        <Countdown
          deadlineAt={game.deadlineAt}
          clockOffset={clockOffset}
          totalMs={game.phase === 'INTERMISSION' ? INTERMISSION_DURATION_MS : REVEAL_DURATION_MS}
          label={game.phase === 'INTERMISSION' ? 'Prochaine manche' : 'Révélation'}
          frozenMs={frozen}
        />
      </div>
    );
  }
  const voting = game.phase === 'VOTING';
  const art = voting ? 'min(34vh, 26vw)' : 'min(48vh, 34vw)';
  return (
    <div key={`round-${game.roundNumber}`} className="flex h-full w-full flex-col items-center justify-center gap-6">
      <p className="text-xl text-muted">
        Manche {game.roundNumber}/{game.totalRounds}
      </p>
      <div className="flex items-center gap-10">
        <div className="mc-pop overflow-hidden rounded-3xl shadow-2xl" style={{ width: art, height: art }}>
          {game.song && <ArtworkFill url={game.song.artworkUrl} seed={game.song.title} />}
        </div>
        <div className="flex max-w-[40vw] flex-col gap-3">
          {game.song && (
            <>
              <p className="mc-slide-up text-5xl leading-tight font-semibold">{game.song.title}</p>
              <p className="mc-slide-up text-3xl text-muted" style={{ animationDelay: '120ms' }}>
                {game.song.artistName}
              </p>
              {/* Cet écran diffuse le son : lien inactif pendant l'écoute. */}
              <AppleMusicLink url={game.song.appleMusicUrl} variant="main" clickable={voting} />
            </>
          )}
          <div className="mt-4">
            {game.phase === 'PLAYING' && !game.playbackStarted ? (
              <p className="mc-pulse-soft text-2xl text-muted">Préparez-vous…</p>
            ) : (
              <Countdown
                deadlineAt={game.deadlineAt}
                clockOffset={clockOffset}
                totalMs={voting ? VOTING_DURATION_MS : (game.listeningDurationMs ?? 30_000)}
                label={voting ? 'Votez sur vos téléphones !' : 'À qui appartient cette musique ?'}
                frozenMs={frozen}
                size={128}
              />
            )}
          </div>
        </div>
      </div>
      {voting && (
        <ul className="flex flex-wrap justify-center gap-3" aria-label="Votes confirmés">
          {players.map((p) => {
            const done = game.confirmedVoterIds.includes(p.id);
            return (
              <li key={p.id} className={`relative transition ${done ? '' : 'opacity-40'}`}>
                <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={56} frame={p.frame} />
                {done && (
                  <span className="mc-pop absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full bg-success text-xs text-black">
                    <CheckIcon width={14} height={14} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ArtworkFill({ url, seed }: { url: string | null; seed: string }) {
  if (url) return <img src={url.replace('300x300', '600x600')} alt="Pochette du morceau" className="h-full w-full object-cover" />;
  let h = 0;
  for (const ch of seed) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 360;
  return (
    <div
      role="img"
      aria-label="Pochette du morceau"
      className="h-full w-full"
      style={{ background: `linear-gradient(135deg, hsl(${h} 70% 55%), hsl(${(h + 60) % 360} 70% 35%))` }}
    />
  );
}
