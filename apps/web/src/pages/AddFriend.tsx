import { formatFriendCode, isValidFriendCode, normalizeFriendCode } from '@musicover/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { GoogleSignIn } from '../components/GoogleSignIn.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { Button, Notice, Screen, Title } from '../components/ui.js';
import { useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { friendsApi, useFriends } from '../lib/friends.js';

/** Lien partagé /ami/CODE : envoyer une demande d'ami en un geste. */
export function AddFriendPage() {
  const code = normalizeFriendCode(useParams().code ?? '');
  const { account, googleEnabled, loading } = useAccount();
  const { refresh } = useFriends();
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onAdd() {
    setBusy(true);
    setError(null);
    try {
      const r = await friendsApi.add(code);
      setResult(r.status === 'ACCEPTED' ? 'Vous êtes maintenant amis.' : 'Demande envoyée.');
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 md:pt-10">
        <Title subtitle={<span className="font-mono tracking-widest">{formatFriendCode(code)}</span>}>
          Ajouter un ami
        </Title>
        {!isValidFriendCode(code) ? (
          <Notice tone="error">Ce lien n’est pas valide.</Notice>
        ) : loading ? null : !account ? (
          googleEnabled ? (
            <GoogleSignIn />
          ) : (
            <Notice>Les comptes ne sont pas encore activés.</Notice>
          )
        ) : result ? (
          <Notice>{result}</Notice>
        ) : (
          <Button onClick={onAdd} busy={busy}>
            Envoyer une demande d’ami
          </Button>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <Link to="/amis" className="text-sm text-muted underline">
          Mes amis
        </Link>
      </div>
    </Screen>
  );
}
