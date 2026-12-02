export type ErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'ROOM_NOT_FOUND'
  | 'REGISTRATION_CLOSED'
  | 'ROOM_FULL'
  | 'NICKNAME_TAKEN'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_ENOUGH_PLAYERS'
  | 'INVALID_STATE'
  | 'INVALID_PHOTO'
  | 'PAYLOAD_TOO_LARGE'
  | 'DUPLICATE_SONG'
  | 'SELECTION_FULL'
  | 'SONG_UNAVAILABLE'
  | 'START_CONDITIONS'
  | 'VOTE_REJECTED'
  | 'CATALOG_UNAVAILABLE'
  | 'CATALOG_RATE_LIMITED'
  | 'CONFLICT'
  | 'INSUFFICIENT_FUNDS'
  | 'TOO_MANY_ATTEMPTS'
  | 'INTERNAL';

const HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400,
  CONFLICT: 409,
  INSUFFICIENT_FUNDS: 409,
  TOO_MANY_ATTEMPTS: 429,
  NOT_FOUND: 404,
  ROOM_NOT_FOUND: 404,
  REGISTRATION_CLOSED: 409,
  ROOM_FULL: 409,
  NICKNAME_TAKEN: 409,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_ENOUGH_PLAYERS: 409,
  INVALID_STATE: 409,
  INVALID_PHOTO: 400,
  PAYLOAD_TOO_LARGE: 413,
  DUPLICATE_SONG: 409,
  SELECTION_FULL: 409,
  SONG_UNAVAILABLE: 409,
  START_CONDITIONS: 409,
  VOTE_REJECTED: 409,
  CATALOG_UNAVAILABLE: 503,
  CATALOG_RATE_LIMITED: 429,
  INTERNAL: 500,
};

/** Erreur métier : son message est destiné à l'utilisateur et ne contient aucune donnée sensible. */
export class DomainError extends Error {
  readonly httpStatus: number;
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
    this.httpStatus = HTTP_STATUS[code];
  }
}
