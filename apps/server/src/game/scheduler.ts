import type { FastifyBaseLogger } from 'fastify';
import type { GameService } from './gameService.js';

/** Plafond de setTimeout (~24,8 jours). */
const MAX_DELAY_MS = 2 ** 31 - 1;

/**
 * Minuteurs des phases. L'échéance de référence est en base (rooms.phase_deadline_at) :
 * après un redémarrage du serveur, `recover` réarme les minuteurs et `tick` rattrape le retard.
 */
export function createGameScheduler(
  game: GameService,
  sync: (roomId: string) => Promise<void>,
  log: FastifyBaseLogger,
) {
  const timers = new Map<string, NodeJS.Timeout>();
  let stopped = false;

  function clear(roomId: string) {
    const t = timers.get(roomId);
    if (t) clearTimeout(t);
    timers.delete(roomId);
  }

  async function fire(roomId: string) {
    timers.delete(roomId);
    if (stopped) return;
    try {
      if (await game.tick(roomId)) await sync(roomId);
    } catch (err) {
      log.error({ err }, 'game tick failed');
    }
    try {
      await refresh(roomId);
    } catch (err) {
      log.error({ err }, 'game scheduler refresh failed');
    }
  }

  /** (Re)programme le minuteur d'une ROOM d'après son échéance en base. */
  async function refresh(roomId: string): Promise<void> {
    clear(roomId);
    if (stopped) return;
    const deadline = await game.getDeadline(roomId);
    if (!deadline) return;
    const delay = Math.min(MAX_DELAY_MS, Math.max(0, deadline.getTime() - Date.now()) + 20);
    timers.set(
      roomId,
      setTimeout(() => void fire(roomId), delay),
    );
  }

  async function recover(): Promise<void> {
    for (const r of await game.roomsWithDeadline()) await refresh(r.id);
  }

  function stop() {
    stopped = true;
    for (const id of [...timers.keys()]) clear(id);
  }

  return { refresh, recover, stop };
}

export type GameScheduler = ReturnType<typeof createGameScheduler>;
