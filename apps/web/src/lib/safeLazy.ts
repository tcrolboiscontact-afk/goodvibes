import { lazy, type ComponentType } from 'react';

/**
 * `lazy` qui ne fait jamais planter la page (écran noir signalé par Tim, 02/12/2026) : après une
 * mise à jour du site, les fichiers découpés de l'ancienne version n'existent plus sur le serveur.
 * On réessaie une fois, puis on affiche `fallback` (rien par défaut) au lieu de casser l'écran.
 */
export function safeLazy<P extends object>(load: () => Promise<{ default: ComponentType<P> }>, fallback?: ComponentType<P>) {
  const Empty: ComponentType<P> = () => null;
  return lazy(() =>
    load()
      .catch(() => new Promise<void>((r) => setTimeout(r, 800)).then(load))
      .catch(() => ({ default: fallback ?? Empty })),
  );
}

/** Précharge un module découpé (sans attendre ni planter) : à appeler au début d'une partie. */
export function preload(load: () => Promise<unknown>): void {
  void load().catch(() => undefined);
}
