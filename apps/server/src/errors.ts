export type ErrorCode =
  | 'VALIDATION'
  | 'ROOM_NOT_FOUND'
  | 'REGISTRATION_CLOSED'
  | 'ROOM_FULL'
  | 'NICKNAME_TAKEN'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_ENOUGH_PLAYERS'
  | 'INVALID_STATE'
  | 'INTERNAL';

const HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400,
  ROOM_NOT_FOUND: 404,
  REGISTRATION_CLOSED: 409,
  ROOM_FULL: 409,
  NICKNAME_TAKEN: 409,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_ENOUGH_PLAYERS: 409,
  INVALID_STATE: 409,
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
