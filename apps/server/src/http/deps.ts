import { roomCodeSchema } from '@musicover/shared';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AppleMusicCatalog } from '../apple-music/catalog.js';
import type { PhotoService } from '../players/photoService.js';
import type { AuthContext, RoomService } from '../rooms/roomService.js';
import type { SelectionService } from '../selection/selectionService.js';
import { readBearer } from './auth.js';

export interface HttpDeps {
  rooms: RoomService;
  photos: PhotoService;
  selection: SelectionService;
  catalog: AppleMusicCatalog;
  /** Base des liens d'invitation (PUBLIC_BASE_URL ou IP locale), null si introuvable. */
  joinBaseUrl: () => string | null;
  /** Diffuse l'état public de la ROOM et l'état privé de chacun de ses joueurs. */
  syncRoom: (roomId: string) => Promise<void>;
}

export const codeParams = z.object({ code: roomCodeSchema });

/** Limite stricte sur les routes sensibles (sans effet si le plugin n'est pas enregistré, ex. en test). */
export const strictLimit = { rateLimit: { max: 20, timeWindow: '1 minute' } };

/** Authentifie le joueur de la requête dans la ROOM de l'URL. */
export async function requirePlayer(deps: HttpDeps, req: FastifyRequest): Promise<AuthContext> {
  const { code } = codeParams.parse(req.params);
  const { playerId, token } = readBearer(req);
  return deps.rooms.authenticate(code, playerId, token);
}
