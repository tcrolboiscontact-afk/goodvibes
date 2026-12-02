import { Link, NavLink } from 'react-router';
import type { Account } from '../lib/account.js';
import { useFriends } from '../lib/friends.js';
import { Avatar } from './Avatar.js';
import { NotificationBell } from './NotificationBell.js';

interface Props {
  account: Account | null;
  /** Plus utilisé par l'en-tête (la page /connexion propose Google si activé). */
  googleEnabled: boolean;
  loading: boolean;
}

/**
 * En-tête du site (hors partie). Téléphone : logo + compte. Ordinateur : menu horizontal
 * (règles, modes, jouer) en plus, pour naviguer sans faire défiler.
 */
export function SiteHeader({ account, loading }: Props) {
  const navLink = 'rounded-full px-3 py-2 text-muted transition hover:bg-surface hover:text-fg';
  const { data } = useFriends();
  const pending = data ? data.incoming.length + data.invitations.length : 0;
  return (
    <nav aria-label="Navigation principale" className="flex min-h-10 items-center justify-between gap-3 text-sm">
      <Link to="/" className="shrink-0 text-base font-semibold tracking-tight">
        Goodvibes
      </Link>
      <div className="hidden items-center gap-1 md:flex">
        <Link to="/#regles" className={navLink}>
          Comment jouer
        </Link>
        <Link to="/#modes" className={navLink}>
          Les modes
        </Link>
        <NavLink to="/?jouer" className={navLink}>
          Entre amis
        </NavLink>
        <NavLink to="/en-ligne" className={navLink}>
          En ligne
        </NavLink>
      </div>
      <div className="flex min-w-0 items-center justify-end gap-1 sm:gap-2">
        {loading ? null : account ? (
          <>
            <NotificationBell />
            <Link to="/collection" className="flex min-h-9 items-center rounded-full px-2 text-muted hover:bg-surface hover:text-fg sm:px-3">
              Collection
            </Link>
            <Link
              to="/amis"
              className="relative flex min-h-9 items-center rounded-full px-2 text-muted hover:bg-surface hover:text-fg sm:px-3"
            >
              Amis
              {pending > 0 && (
                <span
                  aria-label={`${pending} en attente`}
                  className="ml-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-semibold text-white"
                >
                  {pending}
                </span>
              )}
            </Link>
            <Link
              to="/compte"
              className="flex shrink-0 items-center gap-2 rounded-full border border-line p-1 whitespace-nowrap hover:bg-surface sm:pr-3"
            >
              <Avatar
                nickname={account.nickname}
                photoUrl={account.pictureUrl}
                composition={account.picture === 'photo' && account.photoUrl ? account.composition : []}
                size={28}
              />
              <span aria-hidden className="hidden sm:inline">Mon compte</span>
              <span className="sr-only">Mon compte</span>
            </Link>
          </>
        ) : (
          // Comptes avec ou sans Google (demande de Tim, 02/12/2026) : toujours proposés.
          <>
            <Link to="/connexion" className="rounded-full px-3 py-2 whitespace-nowrap hover:bg-surface">
              Se connecter
            </Link>
            <Link
              to="/connexion?mode=inscription"
              className="rounded-full bg-fg px-3 py-2 font-medium whitespace-nowrap text-bg hover:opacity-90"
            >
              Créer un compte
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}
