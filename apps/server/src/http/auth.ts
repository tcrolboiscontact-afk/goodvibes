import { reconnectTokenSchema, uuidSchema } from '@musicover/shared';
import type { FastifyRequest } from 'fastify';
import { DomainError } from '../errors.js';

/** Lit `Authorization: Bearer <playerId>.<token>`. Ne journalise jamais la valeur. */
export function readBearer(req: FastifyRequest): { playerId: string; token: string } {
  const header = req.headers.authorization;
  const match = typeof header === 'string' ? /^Bearer ([^.\s]+)\.([^.\s]+)$/.exec(header) : null;
  const playerId = uuidSchema.safeParse(match?.[1]);
  const token = reconnectTokenSchema.safeParse(match?.[2]);
  if (!playerId.success || !token.success) {
    throw new DomainError('UNAUTHORIZED', 'Session invalide ou expirée.');
  }
  return { playerId: playerId.data, token: token.data };
}
