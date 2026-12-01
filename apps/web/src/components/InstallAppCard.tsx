import { useState } from 'react';
import { useInstallApp } from '../lib/installApp.js';

/**
 * Invitation discrète « Ajouter à l'écran d'accueil ». Invisible si l'appli est déjà installée,
 * si le joueur l'a masquée, ou si l'appareil ne propose pas l'installation.
 */
export function InstallAppCard({ className = '' }: { className?: string }) {
  const { mode, install, hide } = useInstallApp();
  const [help, setHelp] = useState(false);
  if (!mode) return null;

  return (
    <aside
      aria-label="Installer Goodvibes"
      className={`flex flex-col gap-2 rounded-xl border border-line bg-surface/70 p-3 text-sm backdrop-blur ${className}`}
    >
      <div className="flex items-center gap-3">
        <img src="/icons/icon-192.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg" />
        <p className="min-w-0 flex-1 text-left">
          <span className="font-medium">Goodvibes sur ton écran d’accueil</span>
          <span className="block text-muted">Ouvre le jeu en un geste, comme une appli.</span>
        </p>
        {mode === 'prompt' ? (
          <button
            type="button"
            onClick={() => void install()}
            className="min-h-10 shrink-0 rounded-full bg-fg px-4 font-medium text-bg hover:opacity-90"
          >
            Installer
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setHelp((h) => !h)}
            aria-expanded={help}
            className="min-h-10 shrink-0 rounded-full bg-fg px-4 font-medium text-bg hover:opacity-90"
          >
            Ajouter
          </button>
        )}
      </div>
      {mode === 'ios' && help && (
        <ol className="flex flex-col gap-1 pl-[3.25rem] text-left text-muted">
          <li>
            1. Touche <ShareIcon /> <span className="text-fg">Partager</span> dans Safari.
          </li>
          <li>
            2. Choisis <span className="text-fg">Sur l’écran d’accueil</span>.
          </li>
        </ol>
      )}
      <button type="button" onClick={hide} className="self-end text-xs text-muted underline-offset-2 hover:underline">
        Ne plus afficher
      </button>
    </aside>
  );
}

function ShareIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="inline size-4 -translate-y-px align-middle"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}
