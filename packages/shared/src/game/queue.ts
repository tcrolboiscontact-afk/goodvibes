import { shuffle, type RandomInt } from '../random.js';

export interface QueueItem {
  /** Identifiant de la sélection. */
  id: string;
  /** Propriétaire (privé, côté serveur uniquement). */
  ownerId: string;
}

/**
 * Contrainte validée par Tim : les deux dernières musiques de la file ne doivent jamais
 * appartenir à la même personne. Deux morceaux consécutifs du même joueur restent permis ailleurs.
 *
 * PROPOSITION (formalisation) : une file est valide si owner(avant-dernière) != owner(dernière).
 */
export function isValidQueue(queue: readonly QueueItem[]): boolean {
  if (queue.length < 2) return true;
  return queue[queue.length - 2]!.ownerId !== queue[queue.length - 1]!.ownerId;
}

/** Vrai si une file valide existe : au moins deux propriétaires distincts (ou moins de 2 morceaux). */
export function canBuildValidQueue(items: readonly QueueItem[]): boolean {
  return items.length < 2 || new Set(items.map((i) => i.ownerId)).size >= 2;
}

const MAX_REJECTION_ATTEMPTS = 1000;

/**
 * Génère une file aléatoire respectant la contrainte finale.
 * Mélange uniforme puis rejet des files invalides (la distribution obtenue est uniforme
 * parmi les files valides). Au-delà de MAX_REJECTION_ATTEMPTS (quasi impossible en pratique),
 * repli déterministe : on échange la dernière musique avec une musique d'un autre propriétaire.
 */
export function buildQueue<T extends QueueItem>(items: readonly T[], randomInt: RandomInt): T[] {
  if (!canBuildValidQueue(items)) {
    throw new Error('Impossible de construire une file valide : un seul propriétaire.');
  }
  for (let attempt = 0; attempt < MAX_REJECTION_ATTEMPTS; attempt++) {
    const q = shuffle(items, randomInt);
    if (isValidQueue(q)) return q;
  }
  const q = shuffle(items, randomInt);
  const last = q.length - 1;
  const penultimateOwner = q[last - 1]!.ownerId;
  const swapIndex = q.findIndex((x, i) => i < last - 1 && x.ownerId !== penultimateOwner);
  // Existe forcément : sinon tous les morceaux auraient le même propriétaire (exclu plus haut).
  if (swapIndex < 0) throw new Error('File invalide');
  [q[swapIndex], q[last]] = [q[last]!, q[swapIndex]!];
  return q;
}
