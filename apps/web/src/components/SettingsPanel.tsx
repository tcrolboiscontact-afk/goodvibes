import { MAX_SONGS_PER_PLAYER, usesSongRange, type RoomSettings, type RoomSettingsPatch, type RoomStatus } from '@musicover/shared';
import { useState } from 'react';
import { api, errorMessage } from '../lib/api.js';
import type { StoredSession } from '../lib/session.js';
import { Card, Notice } from './ui.js';

const DISPLAY_LABEL: Record<RoomSettings['display'], string> = {
  PHONES: 'Téléphones',
  BOTH: 'Écran principal + téléphones',
  MAIN_SCREEN: 'Écran principal',
};

interface StepperProps {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}

/** Réglage numérique − / + (cibles tactiles de 44 px). */
function Stepper({ label, hint, value, min, max, disabled, onChange }: StepperProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`${label} : une de moins`}
          className="size-11 rounded-lg border border-line text-lg disabled:opacity-40"
          disabled={disabled || value <= min}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <span className="w-8 text-center text-lg tabular-nums" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          aria-label={`${label} : une de plus`}
          className="size-11 rounded-lg border border-line text-lg disabled:opacity-40"
          disabled={disabled || value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}

/** Résumé lisible du nombre de musiques par joueur. */
export function songCountLabel(settings: RoomSettings): string {
  if (usesSongRange(settings)) {
    return `Entre ${settings.minSongsPerPlayer} et ${settings.maxSongsPerPlayer} musiques par joueur (tiré au sort, secret)`;
  }
  return `${settings.songsPerPlayer} musique(s) par joueur`;
}

interface Props {
  code: string;
  session: StoredSession;
  settings: RoomSettings;
  status: RoomStatus;
  editable: boolean;
}

/** Réglages de la partie : modifiables par le MDJ jusqu'au lancement, visibles par tous. */
export function SettingsPanel({ code, session, settings, status, editable }: Props) {
  const [error, setError] = useState<string | null>(null);

  async function patch(p: RoomSettingsPatch) {
    setError(null);
    try {
      await api.updateSettings(code, session, p);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const choice = (active: boolean) =>
    `min-h-11 flex-1 rounded-lg border px-2 text-sm disabled:opacity-60 ${active ? 'border-fg bg-fg text-bg' : 'border-line'}`;
  const range = usesSongRange(settings);
  /** Le tirage a lieu à la fermeture des inscriptions : ensuite ces réglages sont figés. */
  const drawLocked = status !== 'LOBBY';

  if (!editable) {
    return (
      <Card>
        <h2 className="mb-2 text-sm font-medium text-muted">Règles de la partie</h2>
        <ul className="flex flex-col gap-1 text-sm">
          <li>{songCountLabel(settings)}</li>
          <li>
            Mode {settings.mode === 'BASIC' ? 'Basique' : `+18 · ${settings.adultVariant === 'PETITE_SOIF' ? 'Petite soif' : 'Bois la tasse'}`}
          </li>
          <li>Malicieux : {settings.malicious ? 'activé' : 'désactivé'}</li>
          <li>Affichage : {DISPLAY_LABEL[settings.display]}</li>
        </ul>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-sm font-medium text-muted">Règles de la partie (MDJ)</h2>

      {range ? (
        <p className="text-sm">
          Musiques par joueur : <strong>tirées au sort</strong> entre {settings.minSongsPerPlayer} et{' '}
          {settings.maxSongsPerPlayer} (voir Mode Malicieux).
        </p>
      ) : (
        <Stepper
          label="Musiques par joueur"
          value={settings.songsPerPlayer}
          min={1}
          max={MAX_SONGS_PER_PLAYER}
          onChange={(v) => patch({ songsPerPlayer: v })}
        />
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm">Mode</legend>
        <div className="flex gap-2">
          <button type="button" className={choice(settings.mode === 'BASIC')} onClick={() => patch({ mode: 'BASIC' })}>
            Basique
          </button>
          <button type="button" className={choice(settings.mode === 'ADULT')} onClick={() => patch({ mode: 'ADULT' })}>
            +18
          </button>
        </div>
        {settings.mode === 'ADULT' && (
          <div className="flex gap-2">
            <button
              type="button"
              className={choice(settings.adultVariant === 'PETITE_SOIF')}
              onClick={() => patch({ adultVariant: 'PETITE_SOIF' })}
            >
              Petite soif
            </button>
            <button
              type="button"
              className={choice(settings.adultVariant === 'BOIS_LA_TASSE')}
              onClick={() => patch({ adultVariant: 'BOIS_LA_TASSE' })}
            >
              Bois la tasse
            </button>
          </div>
        )}
      </fieldset>

      <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
        <span>
          Mode Malicieux
          <span className="block text-xs text-muted">
            {status === 'LOBBY' ? 'Tirage à la fermeture des inscriptions.' : 'Tirage effectué, réglage figé.'}
          </span>
        </span>
        <input
          type="checkbox"
          className="size-6"
          checked={settings.malicious}
          disabled={status !== 'LOBBY'}
          onChange={(e) => patch({ malicious: e.target.checked })}
        />
      </label>

      {settings.malicious && (
        <fieldset className="flex flex-col gap-3 rounded-lg border border-line p-3">
          <legend className="px-1 text-sm">Nombre de musiques (Malicieux)</legend>
          <div className="flex gap-2">
            <button
              type="button"
              className={choice(settings.maliciousCount === 'BONUS')}
              disabled={drawLocked}
              onClick={() => patch({ maliciousCount: 'BONUS' })}
            >
              +1 pour un tiers
            </button>
            <button
              type="button"
              className={choice(settings.maliciousCount === 'RANGE')}
              disabled={drawLocked}
              onClick={() => patch({ maliciousCount: 'RANGE' })}
            >
              Aléatoire min–max
            </button>
          </div>
          <p className="text-xs text-muted">
            {range
              ? 'Chaque joueur reçoit en secret un nombre de musiques tiré au sort entre le minimum et le maximum.'
              : 'Un joueur sur trois, tiré au sort, choisit une musique de plus (en secret).'}
          </p>
          {range && (
            <>
              <Stepper
                label="Minimum"
                value={settings.minSongsPerPlayer}
                min={1}
                max={settings.maxSongsPerPlayer}
                disabled={drawLocked}
                onChange={(v) => patch({ minSongsPerPlayer: v })}
              />
              <Stepper
                label="Maximum"
                value={settings.maxSongsPerPlayer}
                min={settings.minSongsPerPlayer}
                max={MAX_SONGS_PER_PLAYER}
                disabled={drawLocked}
                onChange={(v) => patch({ maxSongsPerPlayer: v })}
              />
            </>
          )}
        </fieldset>
      )}

      <fieldset className="flex flex-col gap-2 text-sm" disabled={status !== 'LOBBY'}>
        <legend className="mb-1 text-sm">Affichage</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(Object.keys(DISPLAY_LABEL) as RoomSettings['display'][]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={settings.display === value}
              className={choice(settings.display === value)}
              onClick={() => patch({ display: value })}
            >
              {DISPLAY_LABEL[value]}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted">
          {settings.display === 'PHONES'
            ? 'Le son sort sur tous les téléphones. Le MDJ joue avec les autres.'
            : 'L’appareil du MDJ devient l’écran principal et diffuse le son. Le MDJ ne joue pas.'}
        </span>
      </fieldset>

      {error && <Notice tone="error">{error}</Notice>}
    </Card>
  );
}
