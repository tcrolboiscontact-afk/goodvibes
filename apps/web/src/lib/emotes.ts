import {
  EMOTE_PLAYER_LIMIT,
  fullBucket,
  takeToken,
  type EmoteKey,
  type EmoteShown,
  type TokenBucket,
} from '@musicover/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomSocket } from './useRoomSocket.js';

/** Emote affichée à l'écran (horodatée localement pour son retrait). */
export interface DisplayedEmote extends EmoteShown {
  shownAt: number;
}

export interface DisplayLimits {
  /** Emotes visibles en même temps sur l'écran. */
  max: number;
  /** Emotes visibles en même temps pour un même joueur. */
  perPlayer: number;
}

/** Téléphone : petit écran, on reste discret. Écran principal : plus de place, plus de monde. */
export const PHONE_DISPLAY: DisplayLimits = { max: 6, perPlayer: 2 };
export const MAIN_DISPLAY: DisplayLimits = { max: 14, perPlayer: 3 };
/** Durée de vie d'une emote à l'écran (ms). */
export const EMOTE_LIFETIME_MS = 2800;

/**
 * Ajoute une emote à la file d'affichage en respectant les plafonds :
 * on retire d'abord la plus ancienne du même joueur, puis la plus ancienne tout court.
 */
export function pushEmote(list: readonly DisplayedEmote[], item: DisplayedEmote, limits: DisplayLimits): DisplayedEmote[] {
  if (list.some((e) => e.id === item.id)) return [...list];
  let next = [...list, item];
  const mine = next.filter((e) => e.playerId === item.playerId);
  if (mine.length > limits.perPlayer) {
    const drop = new Set(mine.slice(0, mine.length - limits.perPlayer).map((e) => e.id));
    next = next.filter((e) => !drop.has(e.id));
  }
  return next.length > limits.max ? next.slice(next.length - limits.max) : next;
}

/** Position horizontale stable (0–1) dérivée de l'identifiant : répartit les emotes sans hasard côté rendu. */
export function laneOf(id: string): number {
  // FNV-1a 32 bits puis mélange final : des identifiants proches donnent des positions éloignées.
  let h = 0x811c9dc5;
  for (const ch of id) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 2 ** 32;
}

// ---------- Masquage local (par appareil) ----------

const HIDE_KEY = 'musicover.emotes.hidden';

function readHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHidden(hidden: boolean): void {
  try {
    if (hidden) localStorage.setItem(HIDE_KEY, '1');
    else localStorage.removeItem(HIDE_KEY);
  } catch {
    /* stockage indisponible : préférence non conservée */
  }
}

export type SendResult = { ok: true } | { ok: false; message: string };

/**
 * Emotes d'une ROOM : réception, file d'affichage plafonnée, envoi avec anti-flood local
 * (miroir du seau à jetons serveur : le serveur reste seul juge), coupure MDJ, masquage local.
 */
export function useEmotes(socket: RoomSocket | null, limits: DisplayLimits) {
  const [enabled, setEnabled] = useState(true);
  const [items, setItems] = useState<DisplayedEmote[]>([]);
  const [hidden, setHiddenState] = useState(readHidden);
  /** Instant (horloge locale) jusqu'auquel l'envoi est bloqué. */
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const bucket = useRef<TokenBucket>(fullBucket(EMOTE_PLAYER_LIMIT, Date.now()));
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    if (!socket) return;
    const onShown = (e: EmoteShown) => {
      setItems((list) => pushEmote(list, { ...e, shownAt: Date.now() }, limits));
      const t = setTimeout(() => {
        timers.current.delete(t);
        setItems((list) => list.filter((x) => x.id !== e.id));
      }, EMOTE_LIFETIME_MS);
      timers.current.add(t);
    };
    const onConfig = ({ enabled: on }: { enabled: boolean }) => {
      setEnabled(on);
      if (!on) setItems([]);
    };
    socket.on('emote.shown', onShown);
    socket.on('emote.config', onConfig);
    const pending = timers.current;
    return () => {
      socket.off('emote.shown', onShown);
      socket.off('emote.config', onConfig);
      for (const t of pending) clearTimeout(t);
      pending.clear();
    };
  }, [socket, limits]);

  // Fin du délai d'attente : on réactive les boutons.
  useEffect(() => {
    const wait = cooldownUntil - Date.now();
    if (wait <= 0) return;
    const t = setTimeout(() => setCooldownUntil(0), wait);
    return () => clearTimeout(t);
  }, [cooldownUntil]);

  const send = useCallback(
    (emote: EmoteKey) =>
      new Promise<SendResult>((resolve) => {
        if (!socket?.connected) return resolve({ ok: false, message: 'Connexion perdue, réessaie.' });
        const now = Date.now();
        const local = takeToken(bucket.current, EMOTE_PLAYER_LIMIT, now);
        bucket.current = local.bucket;
        if (!local.ok) {
          setCooldownUntil(now + local.retryAfterMs);
          return resolve({ ok: false, message: 'Doucement ! Attends un instant.' });
        }
        socket.timeout(5000).emit('emote.send', { emote }, (err, res) => {
          if (err || !res) return resolve({ ok: false, message: 'Le serveur ne répond pas.' });
          if (res.ok) return resolve({ ok: true });
          if (res.retryAfterMs) setCooldownUntil(Date.now() + res.retryAfterMs);
          if (res.error === 'EMOTES_DISABLED') setEnabled(false);
          resolve({ ok: false, message: res.message });
        });
      }),
    [socket],
  );

  /** MDJ : coupe ou rétablit les emotes pour toute la ROOM. */
  const toggle = useCallback(
    (on: boolean) =>
      new Promise<SendResult>((resolve) => {
        if (!socket?.connected) return resolve({ ok: false, message: 'Connexion perdue, réessaie.' });
        socket.timeout(5000).emit('emote.toggle', { enabled: on }, (err, res) => {
          if (err || !res) return resolve({ ok: false, message: 'Le serveur ne répond pas.' });
          resolve(res.ok ? { ok: true } : { ok: false, message: res.message });
        });
      }),
    [socket],
  );

  const setHidden = useCallback((h: boolean) => {
    writeHidden(h);
    setHiddenState(h);
  }, []);

  return { enabled, items: hidden ? [] : items, hidden, setHidden, send, toggle, cooldownUntil };
}

export type EmotesApi = ReturnType<typeof useEmotes>;
