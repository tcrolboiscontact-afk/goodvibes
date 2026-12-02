import { formatFriendCode, nicknameSchema } from '@musicover/shared';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AccessoryEditor } from '../components/AccessoryEditor.js';
import { AccountStatsPanel } from '../components/AccountStatsPanel.js';
import { Avatar } from '../components/Avatar.js';
import { InstallAppCard } from '../components/InstallAppCard.js';
import { NotificationsCard } from '../components/NotificationsCard.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { PhotoCropper } from '../components/PhotoCropper.js';
import { Button, Card, Notice, Screen, Tabs, TextField, Title } from '../components/ui.js';
import { LegalLinks } from '../components/GoogleSignIn.js';
import { AuthForm } from '../components/AuthForm.js';
import { SignInMethods } from '../components/SignInMethods.js';
import { StyledName, TitleTag } from '../components/PlayerName.js';
import { Wardrobe } from '../components/Wardrobe.js';

// Boutique chargée à la demande (aperçus animés) : la page du compte reste légère.
import { safeLazy } from '../lib/safeLazy.js';
import { ReloadNotice } from '../components/ReloadNotice.js';

const StyleShop = safeLazy(() => import('../components/cosmetics/StyleShop.js'), ReloadNotice);
import { accountApi, useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { chestsApi } from '../lib/chests.js';

/** Retours de Google (?erreur=…). */
const ERRORS: Record<string, string> = {
  connexion: 'La connexion Google a échoué. Réessaie.',
  liaison: 'La liaison avec Google a échoué. Réessaie.',
  'google-deja-utilise':
    'Ce compte Google sert déjà à un autre compte Goodvibes. Connecte-toi avec Google pour l’utiliser, ou choisis un autre compte Google.',
};

const TABS = [
  { id: 'stats', label: 'Stats' },
  { id: 'succes', label: 'Succès' },
  { id: 'garde-robe', label: 'Garde-robe' },
  { id: 'style', label: 'Boutique' },
  { id: 'profil', label: 'Profil' },
  { id: 'compte', label: 'Compte' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/**
 * Page « Mon compte », en onglets (demande de Tim, 01/12/2026) : statistiques, profil par défaut
 * (pseudo, photo, accessoires), succès et garde-robe, compte et données (historique, déconnexion, suppression).
 * L'onglet actif est dans l'URL (?onglet=…) pour pouvoir y revenir.
 */
export function AccountPage() {
  const { account, googleEnabled, loading, refresh } = useAccount();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('onglet');
  const tab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : 'stats';
  const setTab = (id: TabId) => setParams({ onglet: id }, { replace: true });
  const navigate = useNavigate();
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(() => ERRORS[params.get('erreur') ?? ''] ?? (params.get('erreur') ? ERRORS.connexion! : null));
  const googleLinked = params.get('google') === 'lie';
  const [saved, setSaved] = useState(false);
  const [statsKey, setStatsKey] = useState(0);

  useEffect(() => {
    if (account) setNickname(account.nickname);
  }, [account]);

  // Coffres à ouvrir (pastille sur « Mes coffres »).
  const [chests, setChests] = useState(0);
  const accountId = account?.friendCode;
  useEffect(() => {
    if (!accountId) return;
    chestsApi.list().then((s) => setChests(s.chests.length), () => setChests(0));
  }, [accountId]);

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

  const header = <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />;

  if (!account) {
    return (
      <Screen width="wide">
        {header}
        <div className="mx-auto flex w-full max-w-md flex-col gap-6 md:pt-10">
          <Title subtitle="Facultatif : tu peux toujours jouer en invité.">Mon compte</Title>
          {error && <Notice tone="error">{error}</Notice>}
          <Card className="flex flex-col gap-3">
            <p className="text-sm">
              Retrouve ton pseudo, ta photo et tes accessoires à chaque partie. Suis tes stats et débloque des succès.
              Rien de public.
            </p>
            <AuthForm googleEnabled={googleEnabled} onSuccess={() => void refresh()} />
          </Card>
          <Link to="/" className="text-sm text-muted underline">
            Retour à l’accueil (jouer en invité)
          </Link>
          <LegalLinks />
        </div>
      </Screen>
    );
  }

  return (
    <Screen width="wide">
      {header}
      <div className="flex items-center gap-4 md:gap-6">
        <Avatar
          nickname={account.nickname}
          photoUrl={account.pictureUrl}
          composition={account.picture === 'photo' && account.photoUrl ? account.composition : []}
          frame={account.equipped.frame}
          size={72}
          className="shrink-0 md:hidden"
        />
        <Avatar
          nickname={account.nickname}
          photoUrl={account.pictureUrl}
          composition={account.picture === 'photo' && account.photoUrl ? account.composition : []}
          frame={account.equipped.frame}
          size={120}
          className="hidden shrink-0 md:block"
        />
        <div className="flex min-w-0 flex-col items-start gap-2">
          <Title subtitle={account.email ?? undefined}>Mon compte</Title>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xl">
              <StyledName nickname={account.nickname} effect={account.equipped.nameEffect} vip={account.equipped.vip} />
            </span>
            <TitleTag titleKey={account.equipped.title} size="sm" />
          </div>
          <span className="flex flex-wrap gap-2">
            <Link to="/salle" className="rounded-full bg-fg px-4 py-1.5 text-sm font-semibold text-bg">
              Ma salle
            </Link>
            <Link to="/avatar" className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:bg-surface">
              Mon avatar
            </Link>
            <Link to="/coffres" className="relative rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:bg-surface">
              Mes coffres
              {chests > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-amber-400 px-1 text-xs font-bold text-black" aria-label={`${chests} à ouvrir`}>
                  {chests}
                </span>
              )}
            </Link>
          </span>
          <Link to="/amis" className="text-sm text-muted">
            Code ami{' '}
            <span className="font-mono font-semibold tracking-widest text-fg">
              {formatFriendCode(account.friendCode)}
            </span>
          </Link>
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}

      <Tabs tabs={TABS} active={tab} onChange={setTab} label="Sections du compte" />

      {tab === 'stats' && (
        <div role="tabpanel" id="panel-stats" aria-labelledby="tab-stats">
          <AccountStatsPanel key={statsKey} />
        </div>
      )}

      {tab === 'succes' && (
        <div role="tabpanel" id="panel-succes" aria-labelledby="tab-succes" className="grid items-start gap-6 lg:grid-cols-2">
          <Wardrobe key={`succes-${statsKey}`} view="achievements" nickname={account.nickname} />
        </div>
      )}

      {(tab === 'style' || tab === 'garde-robe') && (
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="grid items-start gap-6 lg:grid-cols-2">
          <Suspense fallback={<Notice>Chargement de la boutique…</Notice>}>
            <StyleShop
              key={tab}
              mode={tab === 'style' ? 'shop' : 'wardrobe'}
              me={{ nickname: account.nickname, photoUrl: account.pictureUrl, composition: account.picture === 'photo' && account.photoUrl ? account.composition : [] }}
              onEquipped={() => void refresh()}
            />
          </Suspense>
        </div>
      )}

      {tab === 'profil' && (
        <div
          role="tabpanel"
          id="panel-profil"
          aria-labelledby="tab-profil"
          className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2"
        >
          <div className="flex min-w-0 flex-col gap-6">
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
                  {saved ? 'Pseudo enregistré' : 'Enregistrer le pseudo'}
                </Button>
              </form>
            </Card>

            <Card className="flex flex-col gap-3">
              <h2 className="text-sm font-medium">Photo par défaut</h2>
              <PhotoCropper onCropped={(blob) => run(() => accountApi.setPhoto(blob))} />
            </Card>
          </div>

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
        </div>
      )}

      {tab === 'compte' && (
        <div role="tabpanel" id="panel-compte" aria-labelledby="tab-compte" className="flex max-w-2xl flex-col gap-4">
          {googleLinked && <Notice>Compte Google lié. Tu peux maintenant te connecter avec Google ou ton mot de passe.</Notice>}
          <SignInMethods account={account} googleEnabled={googleEnabled} onChanged={refresh} />
          <InstallAppCard />
          <NotificationsCard />
          <Card className="flex flex-col gap-3 text-sm">
            <h2 className="font-medium">Ce qui est conservé</h2>
            <p className="text-muted">
              Ton identifiant de connexion et le hash de ton mot de passe (jamais le mot de passe lui-même), ton
              identifiant Google et ton e-mail si tu as lié Google, ton pseudo, ta photo et tes accessoires par défaut, tes succès, ta
              garde-robe, tes Disques et tes achats, ainsi que l’historique de tes parties terminées (ton score, ton rang, tes votes et les
              morceaux que tu as apportés, rien sur les autres joueurs), tes cartes du mode en ligne, ta salle (décor, cartes exposées, son d’ambiance, j’aime reçus), ton avatar et tes abonnements aux notifications, tant que le compte existe. Les photos utilisées
              dans une ROOM sont des copies supprimées avec la ROOM.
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
                if (
                  window.confirm(
                    'Supprimer définitivement ton compte, ta photo, tes accessoires, tes succès et ton historique de parties ? C’est irréversible.',
                  )
                ) {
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
        </div>
      )}

      <Link to="/" className="text-sm text-muted underline">
        Retour à l’accueil
      </Link>
      <LegalLinks />
    </Screen>
  );
}
