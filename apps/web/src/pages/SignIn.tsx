import { isValidRoomCode, normalizeRoomCode } from '@musicover/shared';
import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AuthForm } from '../components/AuthForm.js';
import { LegalLinks } from '../components/GoogleSignIn.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { Card, Notice, Screen, Title } from '../components/ui.js';
import { useAccount } from '../lib/account.js';

/**
 * Page /connexion (?mode=inscription pour créer un compte ; ?room=CODE depuis une invitation :
 * retour dans la ROOM ensuite). Compte sans Google ou avec Google (demande de Tim, 02/12/2026).
 */
export function SignInPage() {
  const { account, googleEnabled, loading } = useAccount();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const rawRoom = normalizeRoomCode(params.get('room') ?? '');
  const room = isValidRoomCode(rawRoom) ? rawRoom : undefined;
  const target = room ? `/r/${room}` : '/compte';
  const signup = params.get('mode') === 'inscription';

  useEffect(() => {
    if (account) navigate(target, { replace: true });
  }, [account, navigate, target]);

  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 md:pt-10">
        <Title subtitle="Garde ton pseudo, ta photo, tes stats et tes succès.">
          {signup ? 'Créer un compte' : 'Se connecter'}
        </Title>
        {loading ? (
          <Notice>Chargement…</Notice>
        ) : (
          <Card>
            <AuthForm
              key={signup ? 'inscription' : 'connexion'}
              googleEnabled={googleEnabled}
              room={room}
              initialMode={signup ? 'inscription' : 'connexion'}
              onSuccess={() => navigate(target, { replace: true })}
            />
          </Card>
        )}
        <Link to={room ? `/r/${room}` : '/'} className="text-sm text-muted underline">
          {room ? 'Retour à l’invitation (jouer en invité)' : 'Retour à l’accueil (jouer en invité)'}
        </Link>
        <LegalLinks />
      </div>
    </Screen>
  );
}
