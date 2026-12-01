import { emoteGlyph } from '@musicover/shared';
import { useState } from 'react';
import type { EmotesApi } from '../../lib/emotes.js';

/** Écran principal : interrupteur MDJ des emotes, dans la colonne d'icônes. */
export function EmoteRailToggle({ emotes, onError }: { emotes: EmotesApi; onError: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const label = emotes.enabled ? 'Couper les emotes' : 'Réactiver les emotes';
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={!emotes.enabled}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const res = await emotes.toggle(!emotes.enabled);
        setBusy(false);
        if (!res.ok) onError(res.message);
      }}
      className="relative flex size-11 items-center justify-center rounded-xl text-xl transition hover:bg-surface disabled:opacity-30"
    >
      <span aria-hidden className={emotes.enabled ? '' : 'opacity-40 grayscale'}>
        {emoteGlyph('laugh')}
      </span>
      {!emotes.enabled && (
        <span aria-hidden className="absolute h-0.5 w-8 rotate-45 rounded bg-danger" />
      )}
    </button>
  );
}
