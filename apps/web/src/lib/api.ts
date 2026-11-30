import type {
  ApiError,
  CatalogSong,
  CompositionItem,
  PrivatePlayerState,
  PublicRoomState,
  RoomPreview,
  RoomSettingsPatch,
  SessionResponse,
} from '@musicover/shared';
import type { StoredSession } from './session.js';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

interface RequestOptions {
  body?: unknown;
  raw?: { data: Blob; contentType: string };
  session?: StoredSession;
}

async function request<T>(method: string, url: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;
  if (opts.raw) {
    headers['content-type'] = opts.raw.contentType;
    body = opts.raw.data;
  } else if (opts.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  if (opts.session) headers.authorization = `Bearer ${opts.session.playerId}.${opts.session.token}`;
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body });
  } catch {
    throw new ApiRequestError(0, 'NETWORK', 'Connexion au serveur impossible. Vérifie ton réseau.');
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(res.status, err?.error ?? 'UNKNOWN', err?.message ?? 'Une erreur est survenue.');
  }
  return (await res.json()) as T;
}

const room = (code: string) => `/api/rooms/${encodeURIComponent(code)}`;

export const api = {
  createRoom: (nickname: string) => request<SessionResponse>('POST', '/api/rooms', { body: { nickname } }),
  previewRoom: (code: string) => request<RoomPreview>('GET', room(code)),
  joinRoom: (code: string, nickname: string) =>
    request<SessionResponse>('POST', `${room(code)}/players`, { body: { nickname } }),
  reconnect: (code: string, s: StoredSession) =>
    request<SessionResponse>('POST', `${room(code)}/reconnect`, { body: { playerId: s.playerId, token: s.token } }),
  closeRegistration: (code: string, s: StoredSession) =>
    request<PublicRoomState>('POST', `${room(code)}/close-registration`, { session: s }),
  updateSettings: (code: string, s: StoredSession, patch: RoomSettingsPatch) =>
    request<PublicRoomState>('PATCH', `${room(code)}/settings`, { session: s, body: patch }),
  me: (code: string, s: StoredSession) => request<PrivatePlayerState>('GET', `${room(code)}/me`, { session: s }),
  updateNickname: (code: string, s: StoredSession, nickname: string) =>
    request<{ ok: true }>('PATCH', `${room(code)}/players/me`, { session: s, body: { nickname } }),
  uploadPhoto: (code: string, s: StoredSession, blob: Blob) =>
    request<{ photoUrl: string }>('PUT', `${room(code)}/players/me/photo`, {
      session: s,
      raw: { data: blob, contentType: blob.type || 'image/jpeg' },
    }),
  setComposition: (code: string, s: StoredSession, items: CompositionItem[]) =>
    request<{ ok: true }>('PUT', `${room(code)}/players/me/composition`, { session: s, body: { items } }),
  search: (code: string, s: StoredSession, term: string) =>
    request<{ results: CatalogSong[]; mode: 'demo' | 'itunes' | 'apple-music' }>('GET', `${room(code)}/catalog/search?term=${encodeURIComponent(term)}`, {
      session: s,
    }),
  addSong: (code: string, s: StoredSession, catalogId: string) =>
    request<PrivatePlayerState>('POST', `${room(code)}/songs`, { session: s, body: { catalogId } }),
  removeSong: (code: string, s: StoredSession, selectionId: string) =>
    request<PrivatePlayerState>('DELETE', `${room(code)}/songs/${encodeURIComponent(selectionId)}`, { session: s }),

  // ---------- Partie ----------
  startGame: (code: string, s: StoredSession) => request<{ ok: true }>('POST', `${room(code)}/start`, { session: s }),
  vote: (code: string, s: StoredSession, guessedPlayerId: string) =>
    request<PrivatePlayerState>('PUT', `${room(code)}/rounds/current/vote`, { session: s, body: { guessedPlayerId } }),
  confirmVote: (code: string, s: StoredSession, guessedPlayerId?: string) =>
    request<PrivatePlayerState>('POST', `${room(code)}/rounds/current/vote/confirm`, {
      session: s,
      body: guessedPlayerId ? { guessedPlayerId } : {},
    }),
  hostCommand: (code: string, s: StoredSession, command: 'pause' | 'resume' | 'restart' | 'skip') =>
    request<{ ok: true }>(
      'POST',
      `${room(code)}${command === 'restart' || command === 'skip' ? `/rounds/current/${command}` : `/${command}`}`,
      { session: s },
    ),
  excludePlayer: (code: string, s: StoredSession, playerId: string) =>
    request<{ ok: true; status: string }>('POST', `${room(code)}/players/${encodeURIComponent(playerId)}/exclude`, {
      session: s,
    }),
  newGame: (code: string, s: StoredSession) => request<{ ok: true }>('POST', `${room(code)}/new-game`, { session: s }),
  closeRoom: (code: string, s: StoredSession) => request<{ ok: true }>('POST', `${room(code)}/close`, { session: s }),
  adjustScore: (code: string, s: StoredSession, playerId: string, delta: number, reason: string) =>
    request<{ ok: true }>('POST', `${room(code)}/scores/adjust`, { session: s, body: { playerId, delta, reason } }),
};

export function errorMessage(err: unknown): string {
  return err instanceof ApiRequestError ? err.message : 'Une erreur est survenue.';
}
