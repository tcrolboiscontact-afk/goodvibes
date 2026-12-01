import { Link, NavLink } from 'react-router';
import type { Account } from '../lib/account.js';
import { Avatar } from './Avatar.js';

interface Props {
  account: Account | null;
  googleEnabled: boolean;
  loading: boolean;
}

/**
 * En-tête du site (hors partie). Téléphone : logo + compte. Ordinateur : menu horizontal
 * (règles, modes, jouer) en plus, pour naviguer sans faire défiler.
 */
export function SiteHeader({ account, googleEnabled, loading }: Props) {
  const navLink = 'rounded-full px-3 py-2 text-muted transition hover:bg-surface hover:text-fg';
  return (
    <nav aria-label="Navigation principale" className="flex min-h-10 items-center justify-between gap-3 text-sm">
      <Link to="/" className="text-base font-semibold tracking-tight">
        Musicover
      </Link>
      <div className="hidden items-center gap-1 md:flex">
        <Link to="/#regles" className={navLink}>
          Comment jouer
        </Link>
        <Link to="/#modes" className={navLink}>
          Les modes
        </Link>
        <NavLink to="/?jouer" className={navLink}>
          Jouer
        </NavLink>
      </div>
      <div className="flex min-w-0 items-center justify-end gap-2">
        {loading ? null : account ? (
          <Link
            to="/compte"
            className="flex items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1 hover:bg-surface"
          >
            <Avatar
              nickname={account.nickname}
              photoUrl={account.photoUrl}
              composition={account.composition}
              size={28}
            />
            Mon compte
          </Link>
        ) : googleEnabled ? (
          <>
            <a href="/api/auth/google" className="rounded-full px-3 py-2 hover:bg-surface">
              Se connecter
            </a>
            <a href="/api/auth/google" className="rounded-full bg-fg px-3 py-2 font-medium text-bg hover:opacity-90">
              Créer un compte
            </a>
          </>
        ) : (
          <span className="text-muted">Mode invité</span>
        )}
      </div>
    </nav>
  );
}
