import { nicknameSchema } from '@musicover/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AccessoryEditor } from '../components/AccessoryEditor.js';
import { AccountStatsPanel } from '../components/AccountStatsPanel.js';
import { Avatar } from '../components/Avatar.js';
import { PhotoCropper } from '../components/PhotoCropper.js';
import { Button, Card, Notice, Screen, TextField, Title } from '../components/ui.js';
import { GoogleSignIn, LegalLinks } from '../components/GoogleSignIn.js';
import { accountApi, useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';

/** Page « Mon compte » : statistiques, profil par défaut (pseudo, photo, accessoires), déconnexion, suppression. */
export function AccountPage() {
  const { account, googleEnabled, loading, refresh } = useAccount();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(params.get('erreur') ? 'La connexion Google a échoué. Réessaie.' : null);
  const [saved, setSaved] = useState(false);
  const [statsKey, setStatsKey] = useState(0);

  useEffect(() => {
    if (account) setNickname(account.nickname);
  }, [account]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onNickname(e: FormEvent) {
    e.preventDefault();
    const parsed = nicknameSchema.safeParse(nickname);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Pseudo invalide');
    await run(() => accountApi.updateNickname(parsed.data));
    setSaved(true);
  }

  if (loading) {
    return (
      <Screen>
        <Notice>Chargement…</Notice>
      </Screen>
    );
  }

  if (!account) {
    return (
      <Screen>
        <Title subtitle="Facultatif : tu peux toujours jouer en invité.">Mon compte</Title>
        {error && <Notice tone="error">{error}</Notice>}
        <Card className="flex flex-col gap-3">
          <p className="text-sm">
            Un compte garde ton pseudo, ta photo et tes accessoires par défaut, pour les retrouver à chaque partie, et
            l’historique de tes parties pour tes statistiques (victoires, bonnes réponses, artistes favoris…). Pas de
            profil public. En invité, rien n’est conservé.
          </p>
          {googleEnabled ? (
            <>
              <GoogleSignIn />
              <p className="text-xs text-muted">
                Pas encore de compte ? Il est créé à ta première connexion. En continuant, tu acceptes les conditions
                d’utilisation et la politique de confidentialité.
              </p>
            </>
          ) : (
            <Notice>La connexion Google n’est pas encore activée sur ce serveur.</Notice>
          )}
        </Card>
        <Link to="/" className="text-sm text-muted underline">
          Retour à l’accueil (jouer en invité)
        </Link>
        <LegalLinks />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title subtitle={account.email ?? undefined}>Mon compte</Title>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-center">
        <Avatar nickname={account.nickname} photoUrl={account.photoUrl} composition={account.composition} size={120} />
      </div>

      <AccountStatsPanel key={statsKey} />

      <Card>
        <form onSubmit={onNickname} className="flex flex-col gap-3">
          <TextField
            label="Pseudo par défaut"
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value);
              setSaved(false);
            }}
            maxLength={20}
          />
          <Button type="submit" variant="secondary">
            {saved ? 'Pseudo enregistré ✓' : 'Enregistrer le pseudo'}
          </Button>
        </form>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Photo par défaut</h2>
        <PhotoCropper onCropped={(blob) => run(() => accountApi.setPhoto(blob))} />
      </Card>

      {account.photoUrl && (
        <Card>
          <h2 className="mb-3 text-sm font-medium">Accessoires par défaut</h2>
          <AccessoryEditor
            key={account.photoUrl}
            nickname={account.nickname}
            photoUrl={account.photoUrl}
            initial={account.composition}
            onSave={(items) => run(() => accountApi.setComposition(items))}
          />
        </Card>
      )}

      <Card className="flex flex-col gap-3 text-sm">
        <h2 className="font-medium">Ce qui est conservé</h2>
        <p className="text-muted">
          Ton identifiant Google, ton e-mail, ton pseudo, ta photo et tes accessoires par défaut, ainsi que l’historique
          de tes parties terminées (ton score, ton rang, tes votes et les morceaux que tu as apportés, rien sur les autres
          joueurs), tant que le compte existe. Les photos utilisées dans une ROOM sont des copies supprimées avec la ROOM.
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            if (window.confirm('Effacer définitivement l’historique de tes parties et tes statistiques ?')) {
              void run(async () => {
                await accountApi.clearHistory();
                setStatsKey((k) => k + 1);
              });
            }
          }}
        >
          Effacer mon historique
        </Button>
        <Button variant="secondary" onClick={() => run(() => accountApi.logout())}>
          Se déconnecter
        </Button>
        <button
          type="button"
          className="min-h-12 rounded-xl border border-danger/50 text-danger"
          onClick={() => {
            if (window.confirm('Supprimer définitivement ton compte, ta photo, tes accessoires et ton historique de parties ? C’est irréversible.')) {
              void run(async () => {
                await accountApi.remove();
                navigate('/');
              });
            }
          }}
        >
          Supprimer mon compte
        </button>
      </Card>

      <Link to="/" className="text-sm text-muted underline">
        Retour à l’accueil
      </Link>
      <LegalLinks />
    </Screen>
  );
}
