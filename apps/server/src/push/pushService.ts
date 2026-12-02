import { ONLINE_RULES } from '@musicover/shared';
import { and, eq, gt, inArray, isNull, lte, sql } from 'drizzle-orm';
import webpush from 'web-push';
import { onlineParticipations, pushSubscriptions } from '../db/schema.js';
import type { Db } from '../db/types.js';

/**
 * Notifications sur téléphone (Web Push, demande de Tim, 02/12/2026) :
 * - « ta partie en ligne est de nouveau disponible » ;
 * - « un ami t'invite à jouer » (partie entre amis ou en ligne).
 * Le joueur choisit dans Mon compte, appareil par appareil. Sur iPhone, seulement depuis
 * l'appli installée sur l'écran d'accueil (iOS 16.4+). Clés VAPID dans l'environnement :
 * sans elles, la fonction est masquée.
 */
export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Page à ouvrir au toucher (chemin du site). */
  url: string;
  /** Remplace une notification de même étiquette. */
  tag: string;
}

export type PushKind = 'onlineReady' | 'friendInvites';

/** Envoi effectif (remplaçable en test). Renvoie le code HTTP du service de push. */
export type PushSender = (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string) => Promise<number>;

export function createPushService(
  db: Db,
  opts: { vapid: VapidConfig | null; send?: PushSender; now?: () => Date; log?: { warn: (o: unknown, m?: string) => void } },
) {
  const now = opts.now ?? (() => new Date());
  const vapid = opts.vapid;
  const send: PushSender | null =
    opts.send ??
    (vapid
      ? async (sub, payload) => {
          const res = await webpush.sendNotification(sub, payload, {
            TTL: 3600,
            urgency: 'normal',
            vapidDetails: { subject: vapid.subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey },
          });
          return res.statusCode;
        }
      : null);

  const enabled = !!send && (!!vapid || !!opts.send);

  async function subscribe(
    userId: string,
    input: { endpoint: string; keys: { p256dh: string; auth: string }; onlineReady: boolean; friendInvites: boolean },
  ) {
    const values = { userId, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth, onlineReady: input.onlineReady, friendInvites: input.friendInvites };
    // Un appareil passé d'un compte à l'autre change de propriétaire.
    await db
      .insert(pushSubscriptions)
      .values(values)
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values });
    return { onlineReady: input.onlineReady, friendInvites: input.friendInvites };
  }

  async function lookup(userId: string, endpoint: string) {
    const [row] = await db
      .select({ onlineReady: pushSubscriptions.onlineReady, friendInvites: pushSubscriptions.friendInvites })
      .from(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)))
      .limit(1);
    return row ?? null;
  }

  async function unsubscribe(userId: string, endpoint: string): Promise<void> {
    await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
  }

  /** Envoie à tous les appareils du compte qui ont choisi ce type de notification. */
  async function notify(userId: string, kind: PushKind, message: PushMessage): Promise<number> {
    if (!send) return 0;
    const subs = await db
      .select()
      .from(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), eq(kind === 'onlineReady' ? pushSubscriptions.onlineReady : pushSubscriptions.friendInvites, true)));
    let sent = 0;
    const payload = JSON.stringify(message);
    for (const s of subs) {
      try {
        const status = await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
        if (status >= 200 && status < 300) sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // Abonnement révoqué par le navigateur : on l'oublie.
        if (status === 404 || status === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
        else opts.log?.warn({ status }, 'push send failed');
      }
    }
    return sent;
  }

  /**
   * Passe en revue les parties en ligne dont le délai vient de se terminer et prévient les
   * joueurs abonnés (une fois par partie). Appelé chaque minute. Seule la dernière partie de
   * chaque compte compte, et pas au-delà de 6 h (serveur endormi trop longtemps).
   */
  async function sweepOnlineReady(cooldownFor: (userId: string) => Promise<number>): Promise<number> {
    if (!send) return 0;
    const t = now().getTime();
    const oldest = new Date(t - ONLINE_RULES.cooldownMs - 6 * 3600_000);
    const subscribed = db.selectDistinct({ userId: pushSubscriptions.userId }).from(pushSubscriptions).where(eq(pushSubscriptions.onlineReady, true));
    const latest = await db
      .select({ userId: onlineParticipations.userId, last: sql<Date>`max(${onlineParticipations.startedAt})`.mapWith((v: string | Date) => new Date(v)) })
      .from(onlineParticipations)
      .where(and(gt(onlineParticipations.startedAt, oldest), inArray(onlineParticipations.userId, subscribed)))
      .groupBy(onlineParticipations.userId);
    let sent = 0;
    for (const { userId, last } of latest) {
      if (last.getTime() + (await cooldownFor(userId)) > t) continue;
      const claimed = await db
        .update(onlineParticipations)
        .set({ readyNotifiedAt: now() })
        .where(and(eq(onlineParticipations.userId, userId), eq(onlineParticipations.startedAt, last), isNull(onlineParticipations.readyNotifiedAt), lte(onlineParticipations.startedAt, now())))
        .returning({ id: onlineParticipations.id });
      if (claimed.length === 0) continue;
      sent += await notify(userId, 'onlineReady', {
        title: 'Goodvibes en ligne',
        body: 'Ta partie en ligne est de nouveau disponible. De nouvelles cartes t’attendent !',
        url: '/en-ligne',
        tag: 'online-ready',
      });
    }
    return sent;
  }

  return { enabled, publicKey: vapid?.publicKey ?? null, subscribe, lookup, unsubscribe, notify, sweepOnlineReady };
}

export type PushService = ReturnType<typeof createPushService>;
