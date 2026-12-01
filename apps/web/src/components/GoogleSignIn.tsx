import { Link } from 'react-router';

/**
 * Bouton « Se connecter / créer un compte avec Google ». À n'afficher que si la connexion
 * Google est activée côté serveur (useAccount().googleEnabled). Avec `room`, le joueur revient
 * sur l'invitation /r/CODE après Google.
 */
export function GoogleSignIn({ room, label = 'Continuer avec Google', className = '' }: { room?: string; label?: string; className?: string }) {
  const href = room ? `/api/auth/google?room=${encodeURIComponent(room)}` : '/api/auth/google';
  return (
    <a
      href={href}
      className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-bg px-4 text-center font-medium ${className}`}
    >
      <GoogleLogo />
      {label}
    </a>
  );
}

function GoogleLogo() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.3-.4-3.5z" />
    </svg>
  );
}

/** Liens vers les CGU et la politique de confidentialité. */
export function LegalLinks({ className = '' }: { className?: string }) {
  return (
    <p className={`text-xs text-muted ${className}`}>
      <Link to="/CGU" className="underline">
        Conditions d’utilisation
      </Link>
      {' · '}
      <Link to="/confidentialites" className="underline">
        Confidentialité
      </Link>
    </p>
  );
}
