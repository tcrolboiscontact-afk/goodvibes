import { useCoverMood } from '../../lib/coverMood.js';

/**
 * Fond d'ambiance : teinte douce tirée de la pochette, fondu d'environ 1 s entre les manches,
 * avec un dégradé vers la couleur de fond pour garder le texte lisible.
 */
export function MoodBackground({ artworkUrl, seed }: { artworkUrl: string | null | undefined; seed?: string }) {
  const color = useCoverMood(artworkUrl, seed);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
      <div className="absolute inset-0 transition-colors duration-1000 ease-out" style={{ backgroundColor: color ?? 'var(--color-bg)' }} />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 90% at 50% 0%, transparent 0%, color-mix(in srgb, var(--color-bg) 55%, transparent) 70%, var(--color-bg) 100%)',
        }}
      />
    </div>
  );
}
