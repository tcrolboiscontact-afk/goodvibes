import { normalizeRoomCode, isValidRoomCode, nicknameSchema } from '@musicover/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Avatar } from '../components/Avatar.js';
import { accountApi, useAccount } from '../lib/account.js';
import { Button, Card, Screen, TextField, Title } from '../components/ui.js';
import { api, ApiRequestError } from '../lib/api.js';
import { sessions } from '../lib/session.js';

export function HomePage() {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState('');
  const { account, googleEnabled } = useAccount();
  // Pseudo prérempli depuis le compte (modifiable pour cette partie).
  useEffect(() => {
    if (account) setNickname((n) => n || account.nickname);
  }, [account]);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const parsed = nicknameSchema.safeParse(nickname);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Pseudo invalide');
    setBusy(true);
    setError(null);
    try {
      const res = await api.createRoom(parsed.data);
      sessions.set(res.room.code, { playerId: res.playerId, token: res.token! });
      // Compte : photo et accessoires par défaut copiés pour cette partie (modifiables ensuite).
      const applied = account ? await accountApi.applyToRoom(res.room.code, { playerId: res.playerId, token: res.token! }).then((r) => r.applied).catch(() => false) : false;
      navigate(applied ? `/room/${res.room.code}` : `/room/${res.room.code}/profil`);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  }

  function onJoin(e: FormEvent) {
    e.preventDefault();
    const normalized = normalizeRoomCode(code);
    if (!isValidRoomCode(normalized)) return setCodeError('Le code fait 6 caractères (lettres et chiffres).');
    navigate(`/r/${normalized}`);
  }

  return (
    <Screen>
      <Title subtitle="À qui appartient cette musique ?">Musicover</Title>
      <div className="flex items-center justify-between gap-3 text-sm">
        {account ? (
          <Link to="/compte" className="flex items-center gap-2 underline">
            <Avatar nickname={account.nickname} photoUrl={account.photoUrl} composition={account.composition} size={28} />
            {account.nickname} · Mon compte
          </Link>
        ) : (
          <>
            <span className="text-muted">Tu joues en invité.</span>
            {googleEnabled && (
              <a href="/api/auth/google" className="rounded-full border border-line px-3 py-2">
                Se connecter avec Google
              </a>
            )}
          </>
        )}
      </div>

      <Card>
        <form onSubmit={onJoin} className="flex flex-col gap-4">
          <TextField
            label="Code de la ROOM"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setCodeError(null);
            }}
            autoCapitalize="characters"
            autoComplete="off"
            inputMode="text"
            maxLength={8}
            placeholder="ABC234"
            className="min-h-12 rounded-xl border border-line bg-bg px-4 font-mono text-lg tracking-[0.3em] uppercase outline-none focus:border-accent"
            error={codeError}
          />
          <Button type="submit">Rejoindre</Button>
        </form>
      </Card>

      <Card>
        <form onSubmit={onCreate} className="flex flex-col gap-4">
          <p className="text-sm text-muted">Tu organises la partie ? Crée une ROOM : tu en seras le maître du jeu.</p>
          <TextField
            label="Ton pseudo"
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value);
              setError(null);
            }}
            maxLength={20}
            autoComplete="nickname"
            error={error}
          />
          <Button type="submit" variant="secondary" busy={busy}>
            Créer une ROOM
          </Button>
        </form>
      </Card>
    </Screen>
  );
}
