import { call } from './account.js';
import { isIos, isStandalone } from './installApp.js';

/**
 * Notifications sur téléphone (Web Push, demande de Tim, 02/12/2026) : partie en ligne de
 * nouveau disponible, invitation d'un ami. Choisies appareil par appareil dans Mon compte.
 */
export interface PushPrefs {
  onlineReady: boolean;
  friendInvites: boolean;
}

export type PushSupport = 'ok' | 'ios-install' | 'unsupported' | 'disabled';

const json = (body: unknown) => JSON.stringify(body);
const api = {
  config: () => call<{ enabled: boolean; publicKey: string | null }>('GET', '/api/push/config'),
  lookup: (endpoint: string) => call<{ subscription: PushPrefs | null }>('POST', '/api/push/lookup', json({ endpoint }), 'application/json'),
  save: (sub: PushSubscriptionJSON, prefs: PushPrefs) =>
    call<{ subscription: PushPrefs }>('PUT', '/api/push/subscription', json({ endpoint: sub.endpoint, keys: sub.keys, ...prefs }), 'application/json'),
  remove: (endpoint: string) => call<{ ok: true }>('POST', '/api/push/unsubscribe', json({ endpoint }), 'application/json'),
};

function browserSupports(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** Sur iPhone, les notifications ne marchent que depuis l'appli installée (iOS 16.4+). */
export async function pushSupport(): Promise<{ support: PushSupport; publicKey: string | null }> {
  if (isIos() && !isStandalone()) return { support: 'ios-install', publicKey: null };
  if (!browserSupports()) return { support: 'unsupported', publicKey: null };
  const cfg = await api.config().catch(() => ({ enabled: false, publicKey: null }));
  if (!cfg.enabled || !cfg.publicKey) return { support: 'disabled', publicKey: null };
  return { support: 'ok', publicKey: cfg.publicKey };
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  return navigator.serviceWorker.ready;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Réglages de cet appareil (null : notifications non activées ici). */
export async function currentPrefs(): Promise<PushPrefs | null> {
  if (!browserSupports() || Notification.permission !== 'granted') return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return null;
  return (await api.lookup(sub.endpoint)).subscription;
}

/** Active (ou met à jour) les notifications de cet appareil. Doit suivre un geste du joueur. */
export async function enablePush(publicKey: string, prefs: PushPrefs): Promise<PushPrefs> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications refusées. Autorise-les dans les réglages du navigateur.');
  const reg = await registration();
  const subscribe = () => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  let sub = await reg.pushManager.getSubscription();
  try {
    sub ??= await subscribe();
  } catch (err) {
    // Abonnement créé avec d'anciennes clés du serveur : on le remplace une fois.
    const old = await reg.pushManager.getSubscription();
    if (!old) throw pushError(err);
    await old.unsubscribe().catch(() => false);
    sub = await subscribe().catch((e: unknown) => {
      throw pushError(e);
    });
  }
  return (await api.save(sub.toJSON(), prefs)).subscription;
}

/** Erreurs du navigateur traduites (« push service error » : service de notifications du navigateur injoignable). */
function pushError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (/push service|AbortError|registration failed/i.test(msg)) {
    return new Error(
      'Ton navigateur n’arrive pas à joindre son service de notifications. Sur Brave : active « Utiliser les services Google pour la messagerie push » dans les réglages (Confidentialité). Coupe aussi ton VPN ou bloqueur le temps de l’activation, puis réessaie.',
    );
  }
  if (/applicationServerKey|not valid/i.test(msg)) return new Error('Clé de notifications du serveur invalide : vérifie VAPID_PUBLIC_KEY sur Render.');
  return err instanceof Error ? err : new Error(msg);
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await api.remove(sub.endpoint).catch(() => undefined);
  await sub.unsubscribe().catch(() => false);
}
