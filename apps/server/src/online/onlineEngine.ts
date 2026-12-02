import {
  ONLINE_RULES,
  artistBonusGold,
  matchArtist,
  matchTitle,
  matchWork,
  type EquippedCosmetics,
  type OnlineInvitation,
  podiumReward,
  rankOnline,
  type CardView,
  type CompositionItem,
  type GuessResult,
  type OnlineMyState,
  type OnlinePhase,
  type OnlineResult,
  type VictoryMusic,
  type OnlineRoomState,
} from '@musicover/shared';
import { workNamesOf } from './works.js';
import { randomBytes, randomUUID } from 'node:crypto';
import type { OnlineTrackRow } from '../db/schema.js';
import { DomainError } from '../errors.js';
import { toCardView } from './collections.js';
import type { OnlineStore } from './onlineStore.js';

/**
 * Moteur du mode « Goodvibes en ligne » (demande de Tim, 02/12/2026). En mémoire : une partie
 * dure moins de 6 minutes et un seul serveur tourne (Render). Ce qui doit durer est en base :
 * participations (limite d'une heure), cartes et Disques, écrits au fil de la partie.
 *
 * Sécurité : le titre et l'artiste ne quittent jamais le serveur avant la révélation ; le son
 * passe par une URL opaque à usage limité (online/audio) ; les réponses, les temps et les gains
 * sont calculés ici.
 */

export interface OnlineUser extends EquippedCosmetics {
  userId: string;
  nickname: string;
  photoUrl: string | null;
  composition: CompositionItem[];
  /** Compte de test (code ami de Tim) : délai de 30 s et morceau visible. Décidé côté serveur. */
  tester: boolean;
}

interface Invite {
  id: string;
  roomId: string;
  fromUserId: string;
  fromNickname: string;
  toUserId: string;
  createdAt: Date;
}

interface Player extends OnlineUser {
  connected: boolean;
  left: boolean;
  correct: number;
  totalMs: number;
  /** Manche → réponse trouvée. */
  found: Map<number, { ms: number }>;
  /** Manche → bonus artiste versé. */
  artistFound: Map<number, { gold: number }>;
  artistGold: number;
  guesses: Map<number, number>;
  cards: OnlineMyState['cards'];
  missed: OnlineMyState['missed'];
}

interface Room {
  id: string;
  phase: OnlinePhase;
  createdAt: Date;
  phaseEndsAt: Date | null;
  playingStartedAt: Date | null;
  round: number;
  tracks: OnlineTrackRow[];
  ranked: boolean;
  players: Map<string, Player>;
  /** Jeton audio par manche (1..N). */
  audioTokens: Map<number, string>;
  results: OnlineResult[] | null;
  victoryMusic: VictoryMusic | null;
  busy: boolean;
  /** Échecs d'avancement d'affilée (filet de sécurité). */
  failures?: number;
}

export interface AudioGrant {
  roomId: string;
  previewUrl: string;
  userIds: ReadonlySet<string>;
  expiresAt: Date;
}

export interface OnlineEngineDeps {
  store: OnlineStore;
  now?: () => Date;
  emitState: (userIds: string[], state: OnlineRoomState) => void;
  emitMe: (userId: string, state: OnlineMyState) => void;
  /** Le compte est-il le compte de test ? (statut et délai avant d'avoir une salle) */
  isTester?: (userId: string) => Promise<boolean>;
  /** Délai propre à certains comptes de test (null : délai normal). */
  cooldownOverride?: (userId: string) => Promise<number | null>;
  /** Invitation envoyée : notification (push) du destinataire. */
  onInvite?: (invite: { toUserId: string; fromNickname: string }) => void;
  log?: { error: (obj: unknown, msg?: string) => void };
  /** Nombre minimal de morceaux jouables pour ouvrir le mode. */
  minPool?: number;
  /** Partie terminée : débloque les succès du compte (calculés après coup, sans retarder les autres parties). */
  syncAchievements?: (userId: string, gameId: string) => Promise<unknown>;
}

/**
 * Carte gagnée avant la fin de l'extrait, artiste pas encore trouvé : l'artiste (et ce qui le
 * trahit : album, pochette, lien) reste caché jusqu'à la fin du temps (demande de Tim, 02/12/2026).
 */
export function hideArtist(card: CardView): CardView {
  return { ...card, artist: '', album: null, artworkUrl: null, appleMusicUrl: null, artistFans: null };
}

export const audioPath = (token: string) => `/api/online/audio/${token}`;

export function createOnlineEngine(deps: OnlineEngineDeps) {
  const now = deps.now ?? (() => new Date());
  const rooms = new Map<string, Room>();
  const userRoom = new Map<string, string>();
  const audio = new Map<string, AudioGrant>();
  const invites = new Map<string, Invite>();
  const minPool = deps.minPool ?? ONLINE_RULES.rounds;

  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  const active = (r: Room) => [...r.players.values()].filter((p) => !p.left);

  function publicState(r: Room): OnlineRoomState {
    const current = r.tracks[r.round - 1];
    const revealed = r.phase === 'reveal' || r.phase === 'finished';
    const nextRound = r.phase === 'intro' ? 1 : r.phase === 'reveal' ? r.round + 1 : null;
    const nextToken = nextRound ? r.audioTokens.get(nextRound) : undefined;
    const curToken = r.phase === 'playing' ? r.audioTokens.get(r.round) : undefined;
    return {
      roomId: r.id,
      phase: r.phase,
      serverNow: now().toISOString(),
      phaseEndsAt: iso(r.phaseEndsAt),
      playingStartedAt: r.phase === 'playing' ? iso(r.playingStartedAt) : null,
      roundNumber: r.round,
      totalRounds: r.tracks.length || ONLINE_RULES.rounds,
      ranked: r.ranked,
      players: [...r.players.values()]
        .filter((p) => !(r.phase === 'lobby' && p.left))
        .map((p) => ({
          userId: p.userId,
          nickname: p.nickname,
          photoUrl: p.photoUrl,
          composition: p.composition,
          title: p.title,
          nameEffect: p.nameEffect,
          banner: p.banner,
          frame: p.frame,
          podium: p.podium,
          connected: p.connected && !p.left,
          correct: p.correct,
          foundCurrent: r.round > 0 && p.found.has(r.round),
        })),
      audioUrl: curToken ? audioPath(curToken) : null,
      nextAudioUrl: nextToken ? audioPath(nextToken) : null,
      // Le morceau n'est dévoilé qu'à la révélation.
      reveal: revealed && current && r.phase === 'reveal' ? toCardView(current) : null,
      results: r.results,
      victoryMusic: r.victoryMusic,
    };
  }

  function myState(r: Room, p: Player): OnlineMyState {
    const current = r.phase === 'playing' ? r.tracks[r.round - 1] : undefined;
    return {
      userId: p.userId,
      roundNumber: r.round,
      found: p.found.get(r.round) ?? null,
      artistFound: p.artistFound.get(r.round) ?? null,
      artistGold: p.artistGold,
      guessesLeft: Math.max(0, ONLINE_RULES.maxGuessesPerRound - (p.guesses.get(r.round) ?? 0)),
      // Pendant l'extrait, la carte du morceau en cours ne dévoile pas l'artiste s'il reste à trouver.
      cards:
        r.phase === 'playing' && !p.artistFound.has(r.round)
          ? p.cards.map((c) => (c.roundNumber === r.round ? { ...c, card: hideArtist(c.card) } : c))
          : p.cards,
      missed: p.missed,
      // Seul le compte de test voit le morceau en cours (vérification du jeu par Tim).
      peek: p.tester && current ? { title: current.title, artist: current.artist } : null,
      invited: [...invites.values()].filter((i) => i.roomId === r.id && i.fromUserId === p.userId).map((i) => i.toUserId),
    };
  }

  function broadcast(r: Room): void {
    const ids = [...r.players.values()].filter((p) => p.connected && !p.left).map((p) => p.userId);
    deps.emitState(ids, publicState(r));
    for (const p of r.players.values()) if (p.connected && !p.left) deps.emitMe(p.userId, myState(r, p));
  }

  async function cooldownFor(userId: string): Promise<number> {
    const override = await deps.cooldownOverride?.(userId);
    if (override) return override;
    return (await deps.isTester?.(userId)) ? ONLINE_RULES.testerCooldownMs : ONLINE_RULES.cooldownMs;
  }

  async function nextGameAt(userId: string): Promise<Date | null> {
    const last = await deps.store.lastStart(userId);
    if (!last) return null;
    const next = new Date(last.getTime() + (await cooldownFor(userId)));
    return next.getTime() > now().getTime() ? next : null;
  }

  async function checkCanPlay(user: OnlineUser): Promise<void> {
    if (userRoom.has(user.userId)) throw new DomainError('ALREADY_PLAYING', 'Tu es déjà dans une partie en ligne.');
    const next = await nextGameAt(user.userId);
    if (next) throw new DomainError('ONLINE_COOLDOWN', 'Une partie en ligne par heure : reviens un peu plus tard.');
    if ((await deps.store.poolSize()) < minPool) {
      throw new DomainError('POOL_NOT_READY', 'Le catalogue en ligne se prépare. Réessaie dans quelques minutes.');
    }
    // Revérification après les attentes (deux recherches simultanées du même compte).
    if (userRoom.has(user.userId)) throw new DomainError('ALREADY_PLAYING', 'Tu es déjà dans une partie en ligne.');
  }

  function addPlayer(room: Room, user: OnlineUser): void {
    room.players.set(user.userId, {
      ...user,
      connected: true,
      left: false,
      correct: 0,
      totalMs: 0,
      found: new Map(),
      artistFound: new Map(),
      artistGold: 0,
      guesses: new Map(),
      cards: [],
      missed: [],
    });
    userRoom.set(user.userId, room.id);
    for (const [id, i] of invites) if (i.toUserId === user.userId && i.roomId === room.id) invites.delete(id);
    broadcast(room);
  }

  /** Recherche de partie : place le joueur dans une salle d'attente (ou en crée une). */
  async function search(user: OnlineUser): Promise<void> {
    await checkCanPlay(user);
    const t = now().getTime();
    let room = [...rooms.values()].find(
      (r) =>
        r.phase === 'lobby' &&
        !r.busy &&
        active(r).length < ONLINE_RULES.maxPlayers &&
        !!r.phaseEndsAt &&
        r.phaseEndsAt.getTime() - t > ONLINE_RULES.lobbyClosingMs,
    );
    if (!room) {
      room = {
        id: randomUUID(),
        phase: 'lobby',
        createdAt: now(),
        // Départ 30 s après l'arrivée du premier joueur (VALIDÉ).
        phaseEndsAt: new Date(t + ONLINE_RULES.lobbyMs),
        playingStartedAt: null,
        round: 0,
        tracks: [],
        ranked: false,
        players: new Map(),
        audioTokens: new Map(),
        results: null,
        victoryMusic: null,
        busy: false,
      };
      rooms.set(room.id, room);
    }
    addPlayer(room, user);
  }

  /**
   * Invitation d'un ami dans ma salle d'attente (demande de Tim, 02/12/2026). L'amitié est
   * vérifiée par l'appelant. La salle reste ouverte au moins 30 s de plus (2 min au total).
   */
  function invite(fromUserId: string, toUserId: string): OnlineInvitation {
    const r = rooms.get(userRoom.get(fromUserId) ?? '');
    const from = r?.players.get(fromUserId);
    if (!r || !from || r.phase !== 'lobby') throw new DomainError('INVALID_STATE', 'Invite tes amis pendant la recherche de partie.');
    if (r.players.has(toUserId)) throw new DomainError('CONFLICT', 'Ton ami est déjà dans la partie.');
    if (active(r).length >= ONLINE_RULES.maxPlayers) throw new DomainError('ROOM_FULL', 'La partie est complète.');
    const t = now().getTime();
    for (const [id, i] of invites) if (i.roomId === r.id && i.toUserId === toUserId) invites.delete(id);
    const inv: Invite = { id: randomUUID(), roomId: r.id, fromUserId, fromNickname: from.nickname, toUserId, createdAt: now() };
    invites.set(inv.id, inv);
    const latest = Math.min(r.createdAt.getTime() + ONLINE_RULES.lobbyMaxMs, t + ONLINE_RULES.inviteExtensionMs);
    if (r.phaseEndsAt && r.phaseEndsAt.getTime() < latest) r.phaseEndsAt = new Date(latest);
    deps.onInvite?.({ toUserId, fromNickname: from.nickname });
    broadcast(r);
    return toInvitationView(inv, r);
  }

  function toInvitationView(i: Invite, r: Room): OnlineInvitation {
    return { id: i.id, fromNickname: i.fromNickname, createdAt: i.createdAt.toISOString(), expiresAt: (r.phaseEndsAt ?? now()).toISOString() };
  }

  /** Invitations encore valables (salle d'attente ouverte, place libre). */
  function invitationsFor(userId: string): OnlineInvitation[] {
    const out: OnlineInvitation[] = [];
    for (const [id, i] of invites) {
      const r = rooms.get(i.roomId);
      if (!r || r.phase !== 'lobby') {
        invites.delete(id);
        continue;
      }
      if (i.toUserId === userId && active(r).length < ONLINE_RULES.maxPlayers) out.push(toInvitationView(i, r));
    }
    return out;
  }

  /** Rejoindre la salle d'un ami qui m'a invité (même limite d'une partie par heure). */
  async function join(user: OnlineUser, inviteId: string): Promise<void> {
    const inv = invites.get(inviteId);
    if (!inv || inv.toUserId !== user.userId) throw new DomainError('NOT_FOUND', 'Invitation expirée.');
    await checkCanPlay(user);
    const r = rooms.get(inv.roomId);
    if (!r || r.phase !== 'lobby' || r.busy) {
      invites.delete(inviteId);
      throw new DomainError('INVALID_STATE', 'La partie a déjà commencé.');
    }
    if (active(r).length >= ONLINE_RULES.maxPlayers) throw new DomainError('ROOM_FULL', 'La partie est complète.');
    addPlayer(r, user);
  }

  function dismissInvitation(userId: string, inviteId: string): void {
    if (invites.get(inviteId)?.toUserId === userId) invites.delete(inviteId);
  }

  /**
   * Le joueur quitte (bouton, page fermée, appli en arrière-plan) : en salle d'attente il est
   * retiré sans perdre sa partie de l'heure ; en partie il perd seulement la suite (VALIDÉ).
   */
  async function leave(userId: string): Promise<void> {
    const roomId = userRoom.get(userId);
    const r = roomId ? rooms.get(roomId) : undefined;
    userRoom.delete(userId);
    if (!r) return;
    const p = r.players.get(userId);
    if (!p) return;
    if (r.phase === 'lobby') {
      r.players.delete(userId);
      if (r.players.size === 0) rooms.delete(r.id);
      else broadcast(r);
      return;
    }
    p.left = true;
    p.connected = false;
    if (active(r).length === 0 && r.phase !== 'finished') {
      await finish(r);
      return;
    }
    // Plus personne à attendre : on écourte l'écoute.
    maybeEndRoundEarly(r);
    broadcast(r);
  }

  function maybeEndRoundEarly(r: Room): void {
    if (r.phase !== 'playing') return;
    const players = active(r);
    // On écourte seulement quand chacun a trouvé le titre ET l'artiste : il reste toujours le
    // temps de chercher l'artiste après le titre (demande de Tim, 02/12/2026).
    if (players.length > 0 && players.every((p) => p.found.has(r.round) && p.artistFound.has(r.round))) {
      const soon = new Date(now().getTime() + 1_500);
      if (!r.phaseEndsAt || r.phaseEndsAt > soon) r.phaseEndsAt = soon;
    }
  }

  function issueAudio(r: Room, round: number): void {
    const track = r.tracks[round - 1];
    if (!track?.previewUrl) return;
    const token = randomBytes(18).toString('base64url');
    r.audioTokens.set(round, token);
    audio.set(token, {
      roomId: r.id,
      previewUrl: track.previewUrl,
      userIds: new Set(r.players.keys()),
      // Valable jusqu'à la fin de la révélation de cette manche (largement).
      expiresAt: new Date(now().getTime() + ONLINE_RULES.introMs + ONLINE_RULES.revealMs * 2 + ONLINE_RULES.snippetMs + 30_000),
    });
  }

  async function start(r: Room): Promise<void> {
    const players = active(r);
    if (players.length === 0) {
      rooms.delete(r.id);
      return;
    }
    // Bonus de série : moyenne des bonus des joueurs présents (PROPOSITION).
    const streaks = await Promise.all(players.map((p) => deps.store.streak(p.userId)));
    const bonusPct = Math.round(streaks.reduce((s, x) => s + x.bonusPct, 0) / players.length);
    const tracks = await deps.store.drawTracks(ONLINE_RULES.rounds, bonusPct);
    if (tracks.length === 0) {
      for (const p of players) userRoom.delete(p.userId);
      rooms.delete(r.id);
      deps.emitState(
        players.map((p) => p.userId),
        { ...publicState(r), phase: 'finished', results: [] },
      );
      return;
    }
    for (const [id, i] of invites) if (i.roomId === r.id) invites.delete(id);
    r.tracks = tracks;
    r.ranked = players.length >= 2;
    // La limite d'une heure part du début de la partie (VALIDÉ).
    await deps.store.recordStart(
      r.id,
      players.map((p) => p.userId),
      now(),
    );
    r.phase = 'intro';
    r.round = 0;
    r.phaseEndsAt = new Date(now().getTime() + ONLINE_RULES.introMs);
    issueAudio(r, 1);
  }

  function startRound(r: Room, round: number): void {
    r.round = round;
    r.phase = 'playing';
    r.playingStartedAt = now();
    r.phaseEndsAt = new Date(now().getTime() + ONLINE_RULES.snippetMs);
  }

  function revealRound(r: Room): void {
    const track = r.tracks[r.round - 1];
    r.phase = 'reveal';
    r.phaseEndsAt = new Date(now().getTime() + ONLINE_RULES.revealMs);
    if (track) {
      const card = toCardView(track);
      for (const p of r.players.values()) {
        if (!p.left && !p.found.has(r.round)) p.missed.push({ roundNumber: r.round, card });
      }
    }
    if (r.round < r.tracks.length) issueAudio(r, r.round + 1);
  }

  async function finish(r: Room): Promise<void> {
    r.phase = 'finished';
    r.phaseEndsAt = null;
    const ranked = rankOnline(active(r).map((p) => ({ userId: p.userId, correct: p.correct, totalMs: p.totalMs })));
    const rankOf = new Map(ranked.map((x) => [x.userId, x.rank]));
    const results: OnlineResult[] = [];
    for (const p of r.players.values()) {
      const rank = p.left ? null : (rankOf.get(p.userId) ?? null);
      const reward = rank ? podiumReward(rank, p.correct, r.ranked) : null;
      if (reward) {
        try {
          await deps.store.creditPodium(p.userId, r.id, reward);
        } catch (err) {
          deps.log?.error({ err }, 'online podium credit failed');
        }
      }
      results.push({ userId: p.userId, nickname: p.nickname, rank: rank ?? 0, correct: p.correct, totalMs: p.totalMs, left: p.left, reward });
    }
    results.sort((a, b) => (a.left ? 1 : 0) - (b.left ? 1 : 0) || a.rank - b.rank);
    r.results = results;
    // Musique de victoire du gagnant (partie à plusieurs), jouée pour toute la salle.
    const winner = r.ranked ? results.find((x) => !x.left && x.rank === 1) : undefined;
    if (winner) {
      const track = await deps.store.victoryTrack(winner.userId).catch(() => null);
      if (track) {
        const token = randomBytes(18).toString('base64url');
        audio.set(token, {
          roomId: r.id,
          previewUrl: track.previewUrl,
          userIds: new Set(r.players.keys()),
          expiresAt: new Date(now().getTime() + 5 * 60_000),
        });
        r.victoryMusic = { title: track.title, artist: track.artist, nickname: winner.nickname, audioUrl: audioPath(token) };
      }
    }
    await deps.store
      .recordFinish(
        r.id,
        results.map((x) => ({ userId: x.userId, correct: x.correct, rank: x.left ? null : x.rank })),
      )
      .catch((err: unknown) => deps.log?.error({ err }, 'online finish record failed'));
    broadcast(r);
    for (const p of r.players.values()) if (userRoom.get(p.userId) === r.id) userRoom.delete(p.userId);
    for (const token of r.audioTokens.values()) audio.delete(token);
    rooms.delete(r.id);
    void unlockAchievements(r);
  }

  /**
   * Succès du mode en ligne : vérifiés à la fin de la partie pour chaque joueur (même parti), après
   * coup pour ne pas retarder les autres parties. L'écran de fin les relit par l'API des succès.
   */
  async function unlockAchievements(r: Room): Promise<void> {
    const sync = deps.syncAchievements;
    if (!sync) return;
    for (const p of r.players.values()) {
      await sync(p.userId, r.id).catch((err: unknown) => deps.log?.error({ err }, 'online achievements sync failed'));
    }
  }

  async function advance(r: Room): Promise<void> {
    switch (r.phase) {
      case 'lobby':
        await start(r);
        break;
      case 'intro':
        startRound(r, 1);
        break;
      case 'playing':
        revealRound(r);
        break;
      case 'reveal':
        if (r.round < r.tracks.length) startRound(r, r.round + 1);
        else await finish(r);
        break;
      default:
        return;
    }
    if (rooms.has(r.id)) broadcast(r);
  }

  /** Salle qui n'arrive pas à avancer : les joueurs sont libérés et prévenus (partie non comptée si pas commencée). */
  function abandon(r: Room): void {
    const ids = [...r.players.values()].filter((p) => !p.left).map((p) => p.userId);
    for (const id of ids) if (userRoom.get(id) === r.id) userRoom.delete(id);
    for (const [id, i] of invites) if (i.roomId === r.id) invites.delete(id);
    rooms.delete(r.id);
    deps.emitState(ids, { ...publicState(r), phase: 'finished', phaseEndsAt: null, results: [] });
  }

  /** Fait avancer les parties dont l'échéance est passée (appelé ~4 fois par seconde). */
  async function tick(): Promise<void> {
    const t = now().getTime();
    for (const r of [...rooms.values()]) {
      if (r.busy || !r.phaseEndsAt || r.phaseEndsAt.getTime() > t) continue;
      r.busy = true;
      try {
        await advance(r);
        r.failures = 0;
      } catch (err) {
        deps.log?.error({ err, phase: r.phase }, 'online tick failed');
        // Filet de sécurité : une salle ne reste jamais bloquée (compte à rebours à 0 sans départ).
        r.failures = (r.failures ?? 0) + 1;
        if (r.failures >= 3) abandon(r);
      } finally {
        r.busy = false;
      }
    }
    for (const [token, g] of audio) if (g.expiresAt.getTime() < t) audio.delete(token);
  }

  /**
   * Seul le titre débloque la carte (demande de Tim, 02/12/2026). L'artiste reconnu rapporte
   * un bonus de Disques d'or (2 à 15 selon sa notoriété), une fois par morceau, sans compter
   * dans le classement. Après le titre, on peut encore proposer l'artiste.
   */
  async function guess(userId: string, text: string): Promise<GuessResult> {
    const roomId = userRoom.get(userId);
    const r = roomId ? rooms.get(roomId) : undefined;
    const p = r?.players.get(userId);
    if (!r || !p || p.left) return { ok: false, error: 'INVALID_STATE', message: 'Tu n’es pas dans une partie.' };
    if (r.phase !== 'playing' || !r.playingStartedAt) return { ok: false, error: 'INVALID_STATE', message: 'Attends le prochain morceau.' };
    const round = r.round;
    if (p.found.has(round) && p.artistFound.has(round)) return { ok: false, error: 'INVALID_STATE', message: 'Déjà trouvé !' };
    const used = (p.guesses.get(round) ?? 0) + 1;
    if (used > ONLINE_RULES.maxGuessesPerRound) return { ok: false, error: 'VOTE_REJECTED', message: 'Plus d’essais pour ce morceau.' };
    p.guesses.set(round, used);
    const track = r.tracks[round - 1];
    const guessesLeft = ONLINE_RULES.maxGuessesPerRound - used;
    if (!track) return { ok: true, correct: false, artist: null, guessesLeft };

    // Bande originale : le nom du jeu, du film ou de la série débloque aussi la carte.
    if (!p.found.has(round) && (matchTitle(text, track.title) || matchWork(text, workNamesOf(track)))) {
      const ms = Math.max(0, Math.min(ONLINE_RULES.snippetMs, now().getTime() - r.playingStartedAt.getTime()));
      // Marqué avant toute attente : deux réponses simultanées ne comptent qu'une fois.
      p.found.set(round, { ms });
      p.correct += 1;
      p.totalMs += ms;
      const card: CardView = toCardView(track);
      let count = 1;
      let duplicateGold = 0;
      try {
        const granted = await deps.store.grantCard(userId, track, `${r.id}:${round}`);
        count = granted.count;
        duplicateGold = granted.duplicateGold;
      } catch (err) {
        deps.log?.error({ err }, 'online card grant failed');
      }
      p.cards.push({ roundNumber: round, card, count, duplicateGold });
      maybeEndRoundEarly(r);
      broadcast(r);
      return { ok: true, correct: true, by: 'title', ms, card: p.artistFound.has(round) ? card : hideArtist(card), count, duplicateGold };
    }

    if (!p.artistFound.has(round) && matchArtist(text, track.artist)) {
      const gold = artistBonusGold(track.artistFans !== null && track.artistFans >= 0 ? track.artistFans : null);
      p.artistFound.set(round, { gold });
      p.artistGold += gold;
      try {
        await deps.store.creditArtist(userId, `${r.id}:${round}`, gold);
      } catch (err) {
        deps.log?.error({ err }, 'online artist bonus failed');
      }
      maybeEndRoundEarly(r);
      broadcast(r);
      return { ok: true, correct: false, artist: { gold }, guessesLeft };
    }
    deps.emitMe(userId, myState(r, p));
    return { ok: true, correct: false, artist: null, guessesLeft };
  }

  function setConnected(userId: string, connected: boolean): void {
    const r = rooms.get(userRoom.get(userId) ?? '');
    const p = r?.players.get(userId);
    if (p) p.connected = connected;
  }

  /** Droit d'écoute d'un extrait : jeton valide et compte inscrit dans la partie. */
  function audioGrant(token: string, userId: string): AudioGrant | null {
    const g = audio.get(token);
    if (!g || g.expiresAt.getTime() < now().getTime() || !g.userIds.has(userId)) return null;
    return g;
  }

  function stateFor(userId: string): { state: OnlineRoomState; me: OnlineMyState } | null {
    const r = rooms.get(userRoom.get(userId) ?? '');
    const p = r?.players.get(userId);
    if (!r || !p) return null;
    return { state: publicState(r), me: myState(r, p) };
  }

  return {
    search,
    join,
    invite,
    invitationsFor,
    dismissInvitation,
    cooldownFor,
    /** Joueurs actifs de la partie du compte (emotes). */
    roomMates: (userId: string): string[] => {
      const r = rooms.get(userRoom.get(userId) ?? '');
      return r ? active(r).filter((p) => p.connected).map((p) => p.userId) : [];
    },
    roomOf: (userId: string): { id: string; phase: OnlinePhase } | null => {
      const r = rooms.get(userRoom.get(userId) ?? '');
      return r ? { id: r.id, phase: r.phase } : null;
    },
    leave,
    guess,
    tick,
    nextGameAt,
    audioGrant,
    stateFor,
    setConnected,
    isPlaying: (userId: string) => userRoom.has(userId),
    /** Deux comptes dans la même partie (photos des adversaires). */
    sameRoom: (a: string, b: string) => !!userRoom.get(a) && userRoom.get(a) === userRoom.get(b),
    /** Tests et supervision. */
    roomCount: () => rooms.size,
  };
}

export type OnlineEngine = ReturnType<typeof createOnlineEngine>;

