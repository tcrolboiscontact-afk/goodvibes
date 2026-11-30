import type { FastifyInstance } from 'fastify';
import { DomainError } from '../errors.js';
import { requirePlayer, type HttpDeps } from '../http/deps.js';

/**
 * Musique de fête pour l'écran de fin : quelques titres festifs connus, de styles variés,
 * résolus via le catalogue Apple (extrait de 30 s, jamais téléchargé ni hébergé).
 * Même risque juridique que les autres extraits (OPEN_QUESTIONS.md §1).
 */
export const CELEBRATION_TRACKS: ReadonlyArray<{ term: string; artist: string }> = [
  { term: 'Daft Punk One More Time', artist: 'daft punk' },
  { term: 'Kool and the Gang Celebration', artist: 'kool' },
  { term: 'Queen We Are the Champions', artist: 'queen' },
  { term: 'Pharrell Williams Happy', artist: 'pharrell' },
  { term: 'Earth Wind and Fire September', artist: 'earth' },
  { term: 'Mark Ronson Uptown Funk', artist: 'ronson' },
  { term: 'Gloria Gaynor I Will Survive', artist: 'gaynor' },
  { term: 'Avicii Levels', artist: 'avicii' },
];

export interface CelebrationTrack {
  title: string;
  artistName: string;
  previewUrl: string;
}

/** Réservé au MDJ : son appareil est le seul à diffuser du son. */
export async function registerCelebrationRoute(app: FastifyInstance, deps: HttpDeps, randomIndex: (n: number) => number) {
  app.get('/api/rooms/:code/celebration', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    if (room.hostPlayerId !== player.id) throw new DomainError('FORBIDDEN', 'Réservé au MDJ.');
    const start = randomIndex(CELEBRATION_TRACKS.length);
    // Deux essais au plus (quota Apple) : si rien n'est trouvé ou hors ligne, pas de musique.
    for (let k = 0; k < 2; k++) {
      const pick = CELEBRATION_TRACKS[(start + k) % CELEBRATION_TRACKS.length]!;
      try {
        const results = await deps.catalog.search(pick.term, 5);
        const hit = results.find((r) => r.artistName.toLowerCase().includes(pick.artist)) ?? results[0];
        if (!hit) continue;
        const song = await deps.catalog.getSong(hit.catalogId);
        if (song?.previewUrl && /^https:\/\//.test(song.previewUrl)) {
          const track: CelebrationTrack = { title: song.title, artistName: song.artistName, previewUrl: song.previewUrl };
          return { track };
        }
      } catch {
        /* réseau ou quota : on tente le suivant, puis on abandonne */
      }
    }
    return { track: null };
  });
}
