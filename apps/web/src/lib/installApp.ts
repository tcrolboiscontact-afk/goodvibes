import { useSyncExternalStore } from 'react';

/**
 * Appli installable (raccourci sur l'écran d'accueil) : enregistrement du service worker
 * minimal (public/sw.js) et état de l'invitation « Ajouter à l'écran d'accueil ».
 *
 * - Android / Chrome / Edge : le navigateur envoie `beforeinstallprompt`, on le garde pour
 *   ouvrir sa fenêtre d'installation au clic sur notre bouton.
 * - iPhone / iPad : pas d'installation par script, on affiche la marche à suivre
 *   (Partager, puis Sur l'écran d'accueil).
 * - Déjà installé (ouvert depuis l'écran d'accueil) ou masqué par le joueur : rien.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallMode = 'prompt' | 'ios' | null;

const DISMISS_KEY = 'musicover.installHidden';

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIos(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints ?? 0): boolean {
  // iPadOS se présente comme un Mac, mais avec un écran tactile.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
}

function isDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/** À appeler une fois au démarrage (main.tsx). */
export function setupInstallApp(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // pas de bandeau automatique : notre invitation discrète suffit
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    emit();
  });
  // Seulement en production : en développement, Vite sert les fichiers à la volée.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
    });
  }
}

function snapshot(): InstallMode {
  if (installed || isStandalone() || isDismissed()) return null;
  if (deferred) return 'prompt';
  if (isIos()) return 'ios';
  return null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInstallApp() {
  const mode = useSyncExternalStore(subscribe, snapshot, () => null);
  return {
    mode,
    async install() {
      const e = deferred;
      if (!e) return;
      deferred = null;
      await e.prompt();
      const { outcome } = await e.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
      if (outcome === 'accepted') installed = true;
      emit();
    },
    hide() {
      try {
        localStorage.setItem(DISMISS_KEY, '1');
      } catch {
        /* navigation privée : masqué pour cette visite seulement */
      }
      installed = true; // masque immédiatement, même sans localStorage
      emit();
    },
  };
}
