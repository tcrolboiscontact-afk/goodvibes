import { isValidRoomCode, nicknameSchema, normalizeRoomCode, type RoomPreview } from '@musicover/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { GoogleSignIn, LegalLinks } from '../components/GoogleSignIn.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { Button, Notice, Screen, TextField, Title } from '../components/ui.js';
import { api, ApiRequestError } from '../lib/api.js';
import { sessions } from '../lib/session.js';
import { accountApi, useAccount } from '../lib/account.js';

/** Page d'entrée via lien / QR code : /r/:code */
export function JoinPage() {
  const navigate = useNavigate();
  const code = normalizeRoomCode(useParams().code ?? '');
  const [preview, setPreview] = useState<RoomPreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nickname, setNickname] = useState('');
  const { account, googleEnabled, loading: accountLoading } = useAccount();
  const [params] = useSearchParams();
  const googleFailed = params.get('erreur') === 'connexion';
  useEffect(() => {
    if (account) setNickname((n) => n || account.nickname);
  }, [account]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isValidRoomCode(code)) return;
    // Déjà inscrit dans cette ROOM sur cet appareil : reprise directe.
    if (sessions.get(code)) {
      navigate(`/room/${code}`, { replace: true });
      return;
    }
    api
      .previewRoom(code)
      .then((p) => {
        if (p.status === 'CLOSED') navigate('/', { replace: true, state: { notice: 'Cette ROOM n’existe plus.' } });
        else setPreview(p);
      })
      .catch((err: unknown) => {
        // ROOM inexistante ou supprimée : retour à l'accueil.
        if (err instanceof ApiRequestError && err.status === 404) {
          navigate('/', { replace: true, state: { notice: 'Cette ROOM n’existe plus.' } });
          return;
        }
        setLoadError(err instanceof ApiRequestError ? err.message : 'Erreur de chargement.');
      });
  }, [code, navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = nicknameSchema.safeParse(nickname);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Pseudo invalide');
    setBusy(true);
    setError(null);
    try {
      const res = await api.joinRoom(code, parsed.data);
      sessions.set(code, { playerId: res.playerId, token: res.token! });
      // Compte : photo et accessoires par défaut copiés pour cette partie (modifiables ensuite).
      const applied = account
        ? await accountApi
            .applyToRoom(code, { playerId: res.playerId, token: res.token! })
            .then((r) => r.applied)
            .catch(() => false)
        : false;
      navigate(applied ? `/room/${code}` : `/room/${code}/profil`);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  }

  if (!isValidRoomCode(code)) {
    return (
      <Screen>
        <Title>Code invalide</Title>
        <Link to="/" className="underline">
          Retour à l’accueil
        </Link>
      </Screen>
    );
  }

  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={accountLoading} />
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 md:pt-10">
        <Title subtitle={<span className="font-mono tracking-widest">{code}</span>}>Rejoindre la partie</Title>
        {loadError && <Notice tone="error">{loadError}</Notice>}
        {!preview && !loadError && <Notice>Chargement…</Notice>}
        {preview && !preview.registrationOpen && <Notice tone="error">Les inscriptions sont fermées.</Notice>}
        {googleFailed && <Notice tone="error">La connexion Google a échoué. Réessaie ou entre en invité.</Notice>}
        {preview?.registrationOpen && (
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <p className="text-sm text-muted">
              {preview.playerCount} joueur{preview.playerCount > 1 ? 's' : ''} déjà dans la ROOM.
            </p>
            <TextField
              label="Ton pseudo"
              value={nickname}
              onChange={(e) => {
                setNickname(e.target.value);
                setError(null);
              }}
              maxLength={20}
              autoComplete="nickname"
              autoFocus
              error={error}
            />
            <Button type="submit" busy={busy}>
              {account ? 'Entrer' : 'Entrer en invité'}
            </Button>
            {account && (
              <p className="text-center text-xs text-muted">
                Connecté avec ton compte : ta photo et tes accessoires seront repris.
              </p>
            )}
            {/* Invitation (QR code / lien) : compte avec ou sans Google, retour ici ensuite. */}
            {!account && !accountLoading && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3 text-xs text-muted">
                  <span className="h-px flex-1 bg-line" />
                  ou
                  <span className="h-px flex-1 bg-line" />
                </div>
                {googleEnabled && <GoogleSignIn room={code} />}
                <Link
                  to={`/connexion?room=${encodeURIComponent(code)}`}
                  className="flex min-h-12 items-center justify-center rounded-xl border border-line px-4 text-center font-medium"
                >
                  {googleEnabled ? 'Se connecter sans Google' : 'Se connecter ou créer un compte'}
                </Link>
                <p className="text-center text-xs text-muted">
                  Facultatif. Garde ta photo, tes stats et tes succès.
                </p>
              </div>
            )}
            <LegalLinks className="text-center" />
          </form>
        )}
        <Link to="/" className="text-sm text-muted underline">
          Accueil
        </Link>
      </div>
    </Screen>
  );
}
