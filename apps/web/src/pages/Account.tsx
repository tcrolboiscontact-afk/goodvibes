import { nicknameSchema } from '@musicover/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AccessoryEditor } from '../components/AccessoryEditor.js';
import { Avatar } from '../components/Avatar.js';
import { PhotoCropper } from '../components/PhotoCropper.js';
import { Button, Card, Notice, Screen, TextField, Title } from '../components/ui.js';
import { accountApi, useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';

/** Page « Mon compte » : profil par défaut (pseudo, photo, accessoires), déconnexion, suppression. */
export function AccountPage() {
  const { account, googleEnabled, loading, refresh } = useAccount();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(params.get('erreur') ? 'La connexion Google a échoué. Réessaie.' : null);
  const [saved, setSaved] = useState(false);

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
            Un compte garde seulement ton pseudo, ta photo et tes accessoires par défaut, pour les retrouver à chaque
            partie. Pas d’historique de parties, pas de statistiques, pas de profil public.
          </p>
          {googleEnabled ? (
            <a href="/api/auth/google" className="flex min-h-12 items-center justify-center rounded-xl bg-fg font-medium text-bg">
              Se connecter avec Google
            </a>
          ) : (
            <Notice>La connexion Google n’est pas encore activée sur ce serveur.</Notice>
          )}
        </Card>
        <Link to="/" className="text-sm text-muted underline">
          Retour à l’accueil (jouer en invité)
        </Link>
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
          Ton identifiant Google, ton e-mail, ton pseudo, ta photo et tes accessoires par défaut, tant que le compte
          existe. Aucun historique de parties. Les photos utilisées dans une ROOM sont des copies supprimées avec la ROOM.
        </p>
        <Button variant="secondary" onClick={() => run(() => accountApi.logout())}>
          Se déconnecter
        </Button>
        <button
          type="button"
          className="min-h-12 rounded-xl border border-danger/50 text-danger"
          onClick={() => {
            if (window.confirm('Supprimer définitivement ton compte, ta photo et tes accessoires ? C’est irréversible.')) {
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
    </Screen>
  );
}
