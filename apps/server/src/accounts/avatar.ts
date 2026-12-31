import {
  DEFAULT_AVATAR,
  avatarKeys,
  avatarUpdateSchema,
  avatarUrl,
  decodeAvatar,
  encodeAvatar,
  findAvatarItem,
  isValidAvatar,
  isVipActive,
  ownedAvatar,
  readAvatar,
  type AvatarConfig,
  type AvatarState,
} from '@musicover/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { profileColumns, userProfiles, type ProfileRow } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import type { AccountService } from './accountService.js';
import { SESSION_COOKIE } from './accountRoutes.js';
import type { AvatarImages } from './avatarImage.js';

type ProfileForPicture = Pick<ProfileRow, 'avatar' | 'picture' | 'hasPhoto' | 'vipSince' | 'vipUntil'>;

/**
 * Avatar du compte tel qu'il est montré : pièces valides, et les exclusivités VIP seulement si le
 * statut est actif. Les autres pièces achetées sont acquises pour toujours (vérifiées à l'enregistrement).
 */
export function profileAvatar(p: Pick<ProfileRow, 'avatar' | 'vipSince' | 'vipUntil'>, now: Date = new Date()): AvatarConfig {
  // Ancien avatar SVG (avant le 03/12/2026) : converti à la lecture, réenregistré au prochain changement.
  const cfg = (p.avatar && readAvatar(p.avatar)) || DEFAULT_AVATAR;
  const vip = isVipActive(p, now);
  return ownedAvatar(cfg, (id) => vip || !findAvatarItem(id.slice('avatar:'.length))?.vip);
}

/** L'avatar est montré si le joueur l'a choisi, ou s'il n'a pas de photo. */
export function showsAvatar(p: Pick<ProfileRow, 'picture' | 'hasPhoto'>): boolean {
  return p.picture === 'avatar' || !p.hasPhoto;
}

/** Image de profil vue par les autres : `photoUrl` (route de la photo selon le contexte) ou l'avatar. */
export function profilePicture(p: ProfileForPicture, photoUrl: string, now: Date = new Date()): string {
  return showsAvatar(p) ? avatarUrl(profileAvatar(p, now)) : photoUrl;
}

export interface AvatarRoutesDeps {
  db: Db;
  accounts: AccountService;
  ownedCosmetics: (userId: string) => Promise<Set<string>>;
  /** Images composées (couches WebP). */
  images: AvatarImages;
  now?: () => Date;
  /** Appelé après un changement (ROOM ouvertes à resynchroniser…). */
  onChanged?: (userId: string) => Promise<void>;
}

/** Avatar en couches et choix photo / avatar (demande de Tim, 02/12/2026). */
export async function registerAvatarRoutes(app: FastifyInstance, deps: AvatarRoutesDeps): Promise<void> {
  const now = deps.now ?? (() => new Date());

  /**
   * Image d'un avatar, calculée à partir de son code : publique (aucune donnée personnelle, seulement
   * des pièces du catalogue) et immuable, donc mise en cache longtemps par le navigateur.
   */
  app.get('/api/avatar/:file', async (req, reply) => {
    const file = String((req.params as { file?: string }).file ?? '');
    const m = /^(.{1,220})\.(webp|svg)$/.exec(file);
    const cfg = m ? decodeAvatar(m[1]!) : null;
    if (!cfg) throw new DomainError('NOT_FOUND', 'Avatar inconnu.');
    const crop = (req.query as { crop?: string }).crop === 'full' ? 'full' : 'head';
    // Anciennes adresses .svg (avant le 03/12/2026) : renvoyées vers l'image illustrée.
    if (m![2] === 'svg') return reply.redirect(avatarUrl(cfg, crop), 301);
    const img = await deps.images.render(cfg, crop, encodeAvatar(cfg));
    return reply
      .header('content-type', 'image/webp')
      .header('cache-control', 'public, max-age=31536000, immutable')
      .header('x-content-type-options', 'nosniff')
      .send(img);
  });

  async function requireAccount(req: FastifyRequest, mutation: boolean) {
    const row = await deps.accounts.fromSession(req.cookies[SESSION_COOKIE]);
    if (!row) throw new DomainError('UNAUTHORIZED', 'Connecte-toi à ton compte.');
    if (mutation && req.headers['x-csrf-token'] !== row.session.csrfToken) throw new DomainError('FORBIDDEN', 'Requête refusée (protection CSRF).');
    return row;
  }

  const stateOf = (p: ProfileRow): AvatarState => ({ avatar: profileAvatar(p, now()), picture: p.picture, hasPhoto: !!p.hasPhoto });

  app.get('/api/account/avatar', async (req) => stateOf((await requireAccount(req, false)).profile));

  app.put('/api/account/avatar', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const row = await requireAccount(req, true);
    const body = avatarUpdateSchema.parse(req.body);
    const set: Partial<Pick<ProfileRow, 'avatar' | 'picture' | 'updatedAt'>> = { updatedAt: now() };
    if (body.avatar) {
      if (!isValidAvatar(body.avatar)) throw new DomainError('VALIDATION', 'Pièce d’avatar inconnue.');
      const owned = await deps.ownedCosmetics(row.user.id);
      for (const key of avatarKeys(body.avatar)) {
        if (!owned.has(`avatar:${key}`)) throw new DomainError('FORBIDDEN', 'Cette pièce ne t’appartient pas encore.');
      }
      set.avatar = body.avatar;
    }
    if (body.picture) set.picture = body.picture;
    const [updated] = await deps.db.update(userProfiles).set(set).where(eq(userProfiles.userId, row.user.id)).returning(profileColumns);
    await deps.onChanged?.(row.user.id);
    return stateOf(updated!);
  });
}
