import type { ApiError, PublicRoomState, RoomPreview, SessionResponse } from '@musicover/shared';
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

async function request<T>(method: string, url: string, body?: unknown, session?: StoredSession): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (session) headers.authorization = `Bearer ${session.playerId}.${session.token}`;
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiRequestError(0, 'NETWORK', 'Connexion au serveur impossible. Vérifie ton réseau.');
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(res.status, err?.error ?? 'UNKNOWN', err?.message ?? 'Une erreur est survenue.');
  }
  return (await res.json()) as T;
}

export const api = {
  createRoom: (nickname: string) => request<SessionResponse>('POST', '/api/rooms', { nickname }),
  previewRoom: (code: string) => request<RoomPreview>('GET', `/api/rooms/${encodeURIComponent(code)}`),
  joinRoom: (code: string, nickname: string) =>
    request<SessionResponse>('POST', `/api/rooms/${encodeURIComponent(code)}/players`, { nickname }),
  reconnect: (code: string, s: StoredSession) =>
    request<SessionResponse>('POST', `/api/rooms/${encodeURIComponent(code)}/reconnect`, {
      playerId: s.playerId,
      token: s.token,
    }),
  closeRegistration: (code: string, s: StoredSession) =>
    request<PublicRoomState>('POST', `/api/rooms/${encodeURIComponent(code)}/close-registration`, undefined, s),
};
