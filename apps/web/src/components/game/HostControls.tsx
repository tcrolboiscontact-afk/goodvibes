import type { PublicGameState, PublicPlayer } from '@musicover/shared';
import { useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
import type { StoredSession } from '../../lib/session.js';
import { PauseIcon, PlayIcon } from './icons.js';
import { Card, Notice } from '../ui.js';

interface Props {
  code: string;
  session: StoredSession;
  game: PublicGameState;
  players: PublicPlayer[];
  /** Détails ouverts d'emblée (menu de l'écran principal). */
  defaultOpen?: boolean;
}

/** Panneau MDJ permanent. Les actions destructrices demandent confirmation. */
export function HostControls({ code, session, game, players, defaultOpen = false }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adjustFor, setAdjustFor] = useState('');
  const [delta, setDelta] = useState('1');
  const [reason, setReason] = useState('');
  const [open, setOpen] = useState(defaultOpen);

  const phase = game.phase;
  const finished = phase === 'FINISHED';
  const roundActive = phase === 'PLAYING' || phase === 'VOTING';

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

  const btn = 'min-h-11 flex-1 rounded-lg border border-line px-2 text-sm disabled:opacity-40';
  const voted = new Set(game.confirmedVoterIds);
  const active = players.filter((p) => p.status !== 'EXCLUDED' && p.isPlaying);

  return (
    <Card className="flex flex-col gap-3">
      <button
        type="button"
        className="flex min-h-11 items-center justify-between text-sm font-medium"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        Panneau MDJ
        <span aria-hidden>{open ? '▴' : '▾'}</span>
      </button>

      {!finished && (
        <div className="flex gap-2">
          {game.paused ? (
            <button type="button" className={btn} disabled={busy} onClick={() => run(() => api.hostCommand(code, session, 'resume'))}>
              <PlayIcon width={16} height={16} className="mr-1 inline" />
              Reprendre
            </button>
          ) : (
            <button type="button" className={btn} disabled={busy} onClick={() => run(() => api.hostCommand(code, session, 'pause'))}>
              <PauseIcon width={16} height={16} className="mr-1 inline" />
              Pause
            </button>
          )}
          <button
            type="button"
            className={btn}
            disabled={busy || !roundActive}
            onClick={() => run(() => api.hostCommand(code, session, 'restart'), 'Relancer la manche ? Les votes de cette manche seront effacés.')}
          >
            ↻ Relancer
          </button>
          <button
            type="button"
            className={btn}
            disabled={busy || !roundActive}
            onClick={() => run(() => api.hostCommand(code, session, 'skip'), 'Passer ce morceau ? Aucun point ne sera attribué.')}
          >
            ⏭ Passer
          </button>
        </div>
      )}

      {error && <Notice tone="error">{error}</Notice>}

      {open && (
        <>
          <div>
            <h3 className="mb-2 text-xs font-medium text-muted">Joueurs</h3>
            <ul className="flex flex-col gap-1">
              {active.map((p) => (
                <li key={p.id} className="flex min-h-10 items-center gap-2 text-sm">
                  <span aria-hidden className={`size-2 rounded-full ${p.connected ? 'bg-success' : 'bg-line'}`} />
                  <span className="flex-1 truncate">
                    {p.nickname}
                    {p.status === 'LEFT' && ' (parti)'}
                  </span>
                  <span className="text-xs text-muted">
                    {p.connected ? 'connecté' : 'déconnecté'}
                    {phase === 'VOTING' && (voted.has(p.id) ? ' · a voté' : ' · vote en attente')}
                  </span>
                  {!p.isHost && p.status !== 'LEFT' && !finished && (
                    <button
                      type="button"
                      className="min-h-10 px-2 text-xs text-danger underline"
                      onClick={() =>
                        run(
                          () => api.excludePlayer(code, session, p.id),
                          `Exclure ${p.nickname} ? Il ne pourra plus jouer ; ses morceaux et son score restent dans la partie.`,
                        )
                      }
                    >
                      Exclure
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const target = active.find((p) => p.id === adjustFor);
              const d = Number(delta);
              if (!target || !Number.isInteger(d) || d === 0 || !reason.trim()) {
                setError('Choisis un joueur, un nombre de points non nul et un motif.');
                return;
              }
              void run(async () => {
                await api.adjustScore(code, session, target.id, d, reason.trim());
                setReason('');
              }, `Corriger le score de ${target.nickname} de ${d > 0 ? '+' : ''}${d} ? La correction est journalisée.`);
            }}
          >
            <h3 className="text-xs font-medium text-muted">Corriger un score</h3>
            <div className="flex gap-2">
              <select
                aria-label="Joueur"
                className="min-h-11 flex-1 rounded-lg border border-line bg-surface px-2 text-sm"
                value={adjustFor}
                onChange={(e) => setAdjustFor(e.target.value)}
              >
                <option value="">Joueur…</option>
                {active.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nickname}
                  </option>
                ))}
              </select>
              <input
                aria-label="Points"
                type="number"
                inputMode="numeric"
                className="min-h-11 w-20 rounded-lg border border-line bg-surface px-2 text-sm"
                value={delta}
                onChange={(e) => setDelta(e.target.value)}
              />
            </div>
            <input
              aria-label="Motif"
              placeholder="Motif (obligatoire)"
              maxLength={200}
              className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <button type="submit" className="min-h-11 rounded-lg border border-line text-sm" disabled={busy}>
              Appliquer la correction
            </button>
          </form>
        </>
      )}
    </Card>
  );
}
