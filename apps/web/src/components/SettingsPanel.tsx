import { MAX_SONGS_PER_PLAYER, type RoomSettings, type RoomSettingsPatch, type RoomStatus } from '@musicover/shared';
import { useState } from 'react';
import { api, errorMessage } from '../lib/api.js';
import type { StoredSession } from '../lib/session.js';
import { Card, Notice } from './ui.js';

const DISPLAY_LABEL: Record<RoomSettings['display'], string> = {
  PHONES: 'Téléphones',
  BOTH: 'Écran principal + téléphones',
  MAIN_SCREEN: 'Écran principal',
};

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
    `min-h-11 flex-1 rounded-lg border px-2 text-sm ${active ? 'border-fg bg-fg text-bg' : 'border-line'}`;

  if (!editable) {
    return (
      <Card>
        <h2 className="mb-2 text-sm font-medium text-muted">Règles de la partie</h2>
        <ul className="flex flex-col gap-1 text-sm">
          <li>{settings.songsPerPlayer} musique(s) par joueur</li>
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

      <div className="flex items-center justify-between gap-3">
        <span className="text-sm">Musiques par joueur</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Une musique de moins"
            className="size-11 rounded-lg border border-line text-lg"
            disabled={settings.songsPerPlayer <= 1}
            onClick={() => patch({ songsPerPlayer: settings.songsPerPlayer - 1 })}
          >
            −
          </button>
          <span className="w-8 text-center text-lg tabular-nums" aria-live="polite">
            {settings.songsPerPlayer}
          </span>
          <button
            type="button"
            aria-label="Une musique de plus"
            className="size-11 rounded-lg border border-line text-lg"
            disabled={settings.songsPerPlayer >= MAX_SONGS_PER_PLAYER}
            onClick={() => patch({ songsPerPlayer: settings.songsPerPlayer + 1 })}
          >
            +
          </button>
        </div>
      </div>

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

      <label className="flex flex-col gap-2 text-sm">
        Affichage
        <span className="text-xs text-muted">
          {settings.display === 'PHONES'
            ? 'Le MDJ joue sur son téléphone comme les autres.'
            : 'L’appareil du MDJ devient l’écran principal (musique, classement) : le MDJ ne joue pas.'}
        </span>
        <select
          className="min-h-11 rounded-lg border border-line bg-surface px-3"
          disabled={status !== 'LOBBY'}
          value={settings.display}
          onChange={(e) => patch({ display: e.target.value as RoomSettings['display'] })}
        >
          {Object.entries(DISPLAY_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      {error && <Notice tone="error">{error}</Notice>}
    </Card>
  );
}
