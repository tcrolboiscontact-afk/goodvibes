import { and, eq, ne } from 'drizzle-orm';
import { players } from './db/schema.js';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import { registerAccountRoutes } from './accounts/accountRoutes.js';
import { createAccountService } from './accounts/accountService.js';
import { createAchievementService } from './accounts/achievementService.js';
import { createHistoryService } from './accounts/historyService.js';
import { createDeezerArtistImages } from './artists/deezerArtistImages.js';
import { createFriendService } from './accounts/friendService.js';
import { createGoogleAuth, type GoogleAuth } from './accounts/google.js';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { PURGE_INTERVAL_MS, type OnlineInvitation, type RandomInt } from '@musicover/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ZodError } from 'zod';
import type { AppleMusicCatalog } from './apple-music/catalog.js';
import { registerCelebrationRoute } from './apple-music/celebration.js';
import { registerDeveloperTokenRoute } from './apple-music/developerTokenRoute.js';
import { withLocalCatalog } from './apple-music/localFirstCatalog.js';
import { createCatalog } from './apple-music/source.js';
import type { AppConfig } from './config.js';
import type { Db } from './db/types.js';
import { DomainError } from './errors.js';
import { createGameScheduler, type GameScheduler } from './game/scheduler.js';
import { createGameService, type GameService } from './game/gameService.js';
import { registerGameRoutes, type GameRoutesDeps } from './http/gameRoutes.js';
import { registerPlayerRoutes } from './http/playerRoutes.js';
import { resolveJoinBaseUrl } from './network.js';
import { registerRoomRoutes } from './http/roomRoutes.js';
import { registerSelectionRoutes } from './http/selectionRoutes.js';
import { createPhotoService } from './players/photoService.js';
import { attachEmotes } from './realtime/emotes.js';
import { createSocketServer, type MusicoverIo } from './realtime/socketServer.js';
import { createRetentionService, type RetentionService } from './rooms/retention.js';
import { createRoomService, type RoomService } from './rooms/roomService.js';
import { requirePlayer } from './http/deps.js';
import { createSelectionService } from './selection/selectionService.js';
import { createOnlineEngine, type OnlineEngine } from './online/onlineEngine.js';
import { attachOnlineSocket } from './online/onlineSocket.js';
import { registerOnlineRoutes } from './online/onlineRoutes.js';
import { createOnlineStore, type OnlineStore } from './online/onlineStore.js';
import { createPoolBuilder, poolNeedsBuild, recomputeRaritiesIn, seedDemoPool } from './online/poolBuilder.js';
import { isOnlineTester, onlineCooldownOverride } from './accounts/creators.js';
import { createVipService, isVip } from './accounts/vip.js';
import { registerAdminRoutes } from './accounts/adminRoutes.js';
import { createVipPerks } from './accounts/vipPerks.js';
import { createLoungeService } from './lounge/loungeService.js';
import { registerLoungeRoutes } from './lounge/loungeRoutes.js';
import { registerAvatarRoutes } from './accounts/avatar.js';
import { avatarAssetsDir, createAvatarImages } from './accounts/avatarImage.js';
import { createChestService, type ChestService } from './chests/chestService.js';
import { registerChestRoutes } from './chests/chestRoutes.js';
import { ownedEmoteKeys } from './realtime/emotes.js';
import { createPushService, type PushSender } from './push/pushService.js';
import { registerPushRoutes } from './push/pushRoutes.js';

export interface BuildOverrides {
  catalog?: AppleMusicCatalog;
  randomInt?: RandomInt;
  /** Horloge injectable (tests du moteur de jeu). */
  now?: () => Date;
  /** Désactive les minuteurs automatiques (tests : on appelle game.tick à la main). */
  manualTimers?: boolean;
  /** Connexion Google simulée (tests). */
  google?: GoogleAuth | null;
  /** Photos d'artistes simulées (tests). */
  artistImage?: (artistName: string) => Promise<string | null>;
  /** Extraits du mode en ligne simulés (tests). */
  onlineFetchAudio?: (url: string) => Promise<{ body: Buffer; contentType: string } | null | 'gone'>;
  /** Envoi des notifications simulé (tests). */
  pushSender?: PushSender;
}

/**
 * Photos des artistes favoris du profil : Apple Music API si elle est configurée, sinon Deezer
 * (demande de Tim, 01/12/2026). Démo hors ligne : aucune (le client montre les pochettes).
 */
export function artistImageSource(catalog: AppleMusicCatalog): ((artistName: string) => Promise<string | null>) | undefined {
  if (catalog.mode === 'demo') return undefined;
  const deezer = createDeezerArtistImages();
  const apple = catalog.getArtistImage?.bind(catalog);
  if (!apple) return deezer;
  return async (name) => (await apple(name)) ?? deezer(name);
}

export interface BuiltApp {
  app: FastifyInstance;
  io: MusicoverIo;
  rooms: RoomService;
  game: GameService;
  scheduler: GameScheduler;
  retention: RetentionService;
  online: { engine: OnlineEngine; store: OnlineStore };
  push: ReturnType<typeof createPushService>;
  chests: ChestService;
}

export async function buildApp(db: Db, config: AppConfig, overrides: BuildOverrides = {}): Promise<BuiltApp> {
  const app = Fastify({
    logger: config.logger
      ? { redact: ['req.headers.authorization', 'req.headers.cookie', '*.token', '*.reconnectTokenHash'] }
      : false,
    bodyLimit: 64 * 1024,
    trustProxy: true,
  });

  const baseCatalog = overrides.catalog ?? createCatalog(config.music);
  // Recherche d'abord dans le catalogue du mode en ligne, puis chez Apple (Tim, 03/12/2026).
  const catalog = baseCatalog.mode === 'demo' ? baseCatalog : withLocalCatalog(baseCatalog, db);
  const game = createGameService(db, { catalog, now: overrides.now, randomInt: overrides.randomInt });
  const rooms = createRoomService(db, {
    maxPlayersPerRoom: config.maxPlayersPerRoom,
    randomInt: overrides.randomInt,
    game,
  });
  const photos = createPhotoService(db);
  const selection = createSelectionService(db, catalog);

  await app.register(cors, { origin: config.corsOrigins, credentials: true });
  await app.register(cookie);
  if (config.rateLimit) await app.register(rateLimit, { global: true, max: 300, timeWindow: '1 minute' });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof DomainError) {
      return reply.code(err.httpStatus).send({ error: err.code, message: err.message });
    }
    if (err instanceof ZodError) {
      const message = err.issues[0]?.message ?? 'Requête invalide.';
      return reply.code(400).send({ error: 'VALIDATION', message });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 413) return reply.code(413).send({ error: 'PAYLOAD_TOO_LARGE', message: 'Fichier trop lourd.' });
    if (status === 429) return reply.code(429).send({ error: 'RATE_LIMITED', message: 'Trop de requêtes, patiente.' });
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ error: 'BAD_REQUEST', message: 'Requête refusée.' });
    }
    req.log.error({ err }, 'unhandled error');
    return reply.code(500).send({ error: 'INTERNAL', message: 'Erreur interne.' });
  });

  // Les minuteurs ont besoin de la diffusion temps réel, et inversement : liaison tardive.
  const sockets = createSocketServer(app.server, {
    rooms,
    corsOrigins: config.corsOrigins,
    log: app.log,
    onPlayback: async (roomId, playerId, event) => {
      if (await game.playbackEvent(roomId, playerId, event)) {
        await sockets.syncRoom(roomId);
        await scheduler.refresh(roomId);
      }
    },
  });
  attachEmotes({ db, sockets, log: app.log, now: overrides.now });
  const scheduler: GameScheduler = overrides.manualTimers
    ? { refresh: async () => undefined, recover: async () => undefined, stop: () => undefined }
    : createGameScheduler(game, sockets.syncRoom, app.log);
  sockets.onPresence((roomId, playerId, connected) => {
    if (connected) return;
    void game
      .autoPauseIfHost(roomId, playerId)
      // Un joueur déconnecté ne bloque plus le vote écourté.
      .then(async (paused) => paused || (await game.checkVotingComplete(roomId)))
      .then(async (changed) => {
        if (changed) {
          await sockets.syncRoom(roomId);
          await scheduler.refresh(roomId);
        }
      })
      .catch((err: unknown) => app.log.error({ err }, 'auto-pause failed'));
  });
  // Rétention : fermeture automatique et purge périodiques (PROPOSITION).
  const retention = createRetentionService(db, overrides.now);
  let purgeInvitations: (() => Promise<void>) | null = null;
  const runRetention = async () => {
    try {
      const { closedRoomIds } = await retention.run();
      await accounts.purgeExpiredSessions();
      await purgeInvitations?.();
      for (const id of closedRoomIds) sockets.closeRoomChannel(id);
    } catch (err) {
      app.log.error({ err }, 'retention run failed');
    }
  };
  let retentionTimer: NodeJS.Timeout | null = null;
  app.addHook('onReady', async () => {
    await scheduler.recover();
    if (!overrides.manualTimers) {
      void runRetention();
      retentionTimer = setInterval(() => void runRetention(), PURGE_INTERVAL_MS);
    }
  });
  app.addHook('onClose', async () => {
    if (retentionTimer) clearInterval(retentionTimer);
  });
  app.addHook('onClose', async () => {
    scheduler.stop();
    await sockets.close();
  });

  const deps: GameRoutesDeps = {
    rooms,
    photos,
    selection,
    catalog,
    joinBaseUrl: () => resolveJoinBaseUrl({ publicBaseUrl: config.publicBaseUrl, devWebPort: config.devWebPort }),
    syncRoom: sockets.syncRoom,
    game,
    scheduler,
    revoke: sockets.revoke,
  };

  app.get('/api/health', async () => ({ ok: true, catalog: catalog.mode }));
  /** Base des liens d'invitation / QR code : jamais localhost (voir network.ts). */
  app.get('/api/config', async () => ({
    joinBaseUrl: deps.joinBaseUrl(),
    musicSource: catalog.mode,
    /** MusicKit JS utilisable sur l'appareil du MDJ (identifiants Apple configurés). */
    musicKit: catalog.mode === 'apple-music' && !!config.music.apple,
  }));
  await registerDeveloperTokenRoute(app, deps, catalog.mode === 'apple-music' ? config.music.apple : undefined);
  await registerRoomRoutes(app, deps);
  await registerPlayerRoutes(app, deps);
  await registerSelectionRoutes(app, deps);
  await registerGameRoutes(app, deps);
  const accounts = createAccountService(db, overrides.now);
  const googleBase = config.publicBaseUrl ?? `http://localhost:${config.devWebPort}`;
  const google =
    overrides.google !== undefined
      ? overrides.google
      : config.google
        ? createGoogleAuth({ ...config.google, redirectUri: `${googleBase}/api/auth/google/callback` })
        : null;
  const history = createHistoryService({ artistImage: overrides.artistImage ?? artistImageSource(catalog) });
  const achievements = createAchievementService(db, history, overrides.now);
  const friends = createFriendService(db, { history, achievements }, overrides.now);
  purgeInvitations = friends.purgeExpiredInvitations;
  // Notifications sur téléphone (02/12/2026).
  const push = createPushService(db, { vapid: config.vapid ?? null, send: overrides.pushSender, now: overrides.now, log: app.log });
  await registerPushRoutes(app, { accounts, push });
  await registerAdminRoutes(app, { db, accounts, vip: createVipService(db, overrides.now) });
  /** Branché plus bas, une fois le moteur en ligne créé. */
  const late: { onlineInvitations: (userId: string) => OnlineInvitation[] } = { onlineInvitations: () => [] };
  await registerAccountRoutes(app, {
    onlineInvitations: (userId) => late.onlineInvitations(userId),
    onRoomInvite: (toUserId, fromNickname) =>
      void push
        .notify(toUserId, 'friendInvites', { title: 'Invitation Goodvibes', body: `${fromNickname} t’invite dans sa partie entre amis.`, url: '/', tag: 'friend-invite' })
        .catch(() => undefined),
    ...deps,
    accounts,
    history,
    achievements,
    friends,
    db,
    photos,
    google,
    secureCookies: config.secureCookies ?? false,
  });
  // ---------- Ma salle (demande de Tim, 02/12/2026) ----------
  const lounge = createLoungeService(db, {
    ownedCosmetics: (userId) => achievements.ownedIds(userId),
    isVip: (userId) => isVip(db, userId, overrides.now?.() ?? new Date()),
    unlockedAchievements: (userId) => achievements.unlockedAchievements(userId),
    now: overrides.now,
  });
  await registerLoungeRoutes(app, { accounts, lounge, requireFriend: (a, b) => friends.requireFriend(a, b) });
  await registerAvatarRoutes(app, {
    db,
    accounts,
    ownedCosmetics: (userId) => achievements.ownedIds(userId),
    images: createAvatarImages(avatarAssetsDir(config.webDistDir)),
    now: overrides.now,
  });
  // ---------- Mode en ligne et collection (demande de Tim, 02/12/2026) ----------
  const onlineStore = createOnlineStore(db, {
    now: overrides.now,
    randomInt: overrides.randomInt ?? ((n) => randomInt(n)),
    requirePreview: catalog.mode !== 'demo',
  });
  // Démonstration hors ligne : catalogue de démonstration semé à la première demande.
  if (catalog.mode === 'demo') {
    const baseSize = onlineStore.poolSize;
    let seeded: Promise<void> | null = null;
    onlineStore.poolSize = async () => {
      const n = await baseSize();
      if (n > 0) return n;
      seeded ??= seedDemoPool(db).then(() => onlineStore.invalidate());
      await seeded;
      return baseSize();
    };
  }
  const chests = createChestService(db, {
    ownedCosmetics: (userId) => achievements.ownedIds(userId),
    cards: {
      draw: async () => (await onlineStore.drawTracks(1, 0, { guarantees: false }))[0] ?? null,
      grant: (userId, track, ref) => onlineStore.grantCard(userId, track, ref),
    },
    randomInt: overrides.randomInt ?? ((n) => randomInt(n)),
    log: app.log,
    now: overrides.now,
  });
  await registerChestRoutes(app, { accounts, chests });
  const emit: { state: Parameters<typeof createOnlineEngine>[0]['emitState']; me: Parameters<typeof createOnlineEngine>[0]['emitMe'] } = {
    state: () => undefined,
    me: () => undefined,
  };
  const vipPerks = createVipPerks(db, overrides.now);
  const onlineEngine = createOnlineEngine({
    store: onlineStore,
    now: overrides.now,
    emitState: (ids, state) => emit.state(ids, state),
    emitMe: (id, me) => emit.me(id, me),
    log: app.log,
    isTester: (userId) => isOnlineTester(db, userId),
    cooldownOverride: (userId) => onlineCooldownOverride(db, userId),
    isVip: (userId) => isVip(db, userId, overrides.now?.() ?? new Date()),
    vipPerks,
    syncAchievements: (userId, gameId) => history.syncAchievements(db, userId, gameId),
    grantChest: (userId, source, gameId) => chests.grant(userId, source, gameId),
    randomInt: overrides.randomInt,
    onInvite: ({ toUserId, fromNickname }) =>
      void push
        .notify(toUserId, 'friendInvites', {
          title: 'Goodvibes en ligne',
          body: `${fromNickname} t’invite dans sa partie en ligne. Vite, elle démarre bientôt !`,
          url: '/en-ligne',
          tag: 'online-invite',
        })
        .catch(() => undefined),
  });
  late.onlineInvitations = (userId) => onlineEngine.invitationsFor(userId);
  const onlineIo = attachOnlineSocket(sockets.io as never, {
    accounts,
    engine: onlineEngine,
    corsOrigins: config.corsOrigins,
    log: app.log,
    isTester: (userId) => isOnlineTester(db, userId),
    ownedEmotes: (userId) => ownedEmoteKeys(db, userId),
    requireFriend: (a, b) => friends.requireFriend(a, b),
  });
  emit.state = onlineIo.emitState;
  emit.me = onlineIo.emitMe;
  await registerOnlineRoutes(app, { db, accounts, engine: onlineEngine, store: onlineStore, fetchAudio: overrides.onlineFetchAudio, now: overrides.now, requireFriend: (a, b) => friends.requireFriend(a, b), addFriend: (a, b) => friends.addById(a, b), isVip: (userId) => isVip(db, userId, overrides.now?.() ?? new Date()), vipPerks });
  const onlineTimers: NodeJS.Timeout[] = [];
  let building = false;
  let raritiesChecked = false;
  /** Catalogue réel : construit (ou repris) en arrière-plan s'il le faut. */
  async function buildPoolIfNeeded(): Promise<void> {
    if (building || catalog.mode === 'demo') return;
    const builder = createPoolBuilder(db, { log: app.log });
    if (!(await poolNeedsBuild(db, new Date(), builder.sourceKeys()))) {
      // Règle de rareté changée depuis le dernier calcul (ex. univers à part) : appliquée au démarrage.
      if (!raritiesChecked) {
        raritiesChecked = true;
        if ((await recomputeRaritiesIn(db).catch(() => 0)) > 0) onlineStore.invalidate();
      }
      return;
    }
    building = true;
    try {
      await builder.build();
    } catch (err) {
      app.log.error({ err }, 'online pool build failed');
    } finally {
      building = false;
      onlineStore.invalidate();
    }
  }
  app.addHook('onReady', async () => {
    if (overrides.manualTimers) return;
    onlineTimers.push(setInterval(() => void onlineEngine.tick(), 250));
    onlineTimers.push(
      setInterval(
        () => void push.sweepOnlineReady((id) => onlineEngine.cooldownFor(id)).catch((err: unknown) => app.log.warn({ err }, 'push sweep failed')),
        30_000,
      ),
    );
    onlineTimers.push(setInterval(() => void buildPoolIfNeeded(), 6 * 3600_000));
    void buildPoolIfNeeded();
  });
  app.addHook('onClose', async () => {
    for (const t of onlineTimers) clearInterval(t);
  });

  await registerCelebrationRoute(
    app,
    deps,
    overrides.randomInt ?? ((n) => randomInt(n)),
    // Champions de la partie entre amis liés à un compte (meilleur score, pas les exclus).
    async (roomId) => {
      const rows = await db
        .select({ userId: players.userId, nickname: players.nickname, score: players.scoreTotal })
        .from(players)
        .where(and(eq(players.roomId, roomId), ne(players.status, 'EXCLUDED')));
      const best = Math.max(...rows.map((r) => r.score));
      return rows.filter((r) => r.score === best && r.userId).map((r) => ({ userId: r.userId!, nickname: r.nickname }));
    },
    (userId) => onlineStore.victoryTrack(userId),
  );
  app.post('/api/rooms/:code/close', async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    await retention.closeRoom(room.id, player.id);
    sockets.closeRoomChannel(room.id);
    return { ok: true };
  });

  // Production : le serveur sert aussi le front (SPA).
  if (config.webDistDir) {
    const root = resolve(config.webDistDir);
    if (existsSync(root)) {
      await app.register(fastifyStatic, {
        root,
        wildcard: false,
        // Appli installable : le service worker, le manifeste et les pages sont toujours
        // revérifiés, pour qu'une mise à jour du site ne reste jamais bloquée sur un téléphone.
        // Les fichiers de assets/ portent une empreinte dans leur nom (Vite) : cache long sans risque.
        // Images : sept jours sans rien redemander, puis simple revérification (304, quelques octets).
        // Versions .br / .gz produites au build (apps/web/vite.config.ts) : servies si le navigateur les accepte.
        cacheControl: false,
        preCompressed: true,
        setHeaders(res, path) {
          const p = path.replaceAll('\\', '/').replace(/\.(?:br|gz)$/, '');
          if (p.includes('/assets/')) res.setHeader('cache-control', 'public, max-age=31536000, immutable');
          else if (/(?:sw\.js|\.html|\.webmanifest)$/.test(p)) res.setHeader('cache-control', 'no-cache');
          else if (/\.(?:webp|png|jpe?g|svg|ico)$/.test(p)) {
            res.setHeader('cache-control', 'public, max-age=604800, stale-while-revalidate=2592000');
          } else res.setHeader('cache-control', 'public, max-age=0');
        },
      });
      app.setNotFoundHandler((req, reply) => {
        if (req.method === 'GET' && !req.url.startsWith('/api/') && !req.url.startsWith('/socket.io/')) {
          return reply.sendFile('index.html');
        }
        return reply.code(404).send({ error: 'NOT_FOUND', message: 'Ressource introuvable.' });
      });
    } else {
      app.log.warn('WEB_DIST_DIR introuvable, front non servi');
    }
  }

  return { app, io: sockets.io, rooms, game, scheduler, retention, online: { engine: onlineEngine, store: onlineStore }, push, chests };
}
