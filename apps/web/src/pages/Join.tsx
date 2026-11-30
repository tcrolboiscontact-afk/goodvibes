import { isValidRoomCode, nicknameSchema, normalizeRoomCode, type RoomPreview } from '@musicover/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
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
  const { account } = useAccount();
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
      .then(setPreview)
      .catch((err: unknown) => setLoadError(err instanceof ApiRequestError ? err.message : 'Erreur de chargement.'));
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
      const applied = account ? await accountApi.applyToRoom(code, { playerId: res.playerId, token: res.token! }).then((r) => r.applied).catch(() => false) : false;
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
    <Screen>
      <Title subtitle={<span className="font-mono tracking-widest">{code}</span>}>Rejoindre la partie</Title>
      {loadError && <Notice tone="error">{loadError}</Notice>}
      {!preview && !loadError && <Notice>Chargement…</Notice>}
      {preview && !preview.registrationOpen && <Notice tone="error">Les inscriptions sont fermées.</Notice>}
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
            Entrer
          </Button>
        </form>
      )}
      <Link to="/" className="text-sm text-muted underline">
        Accueil
      </Link>
    </Screen>
  );
}
