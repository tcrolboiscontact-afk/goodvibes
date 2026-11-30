import { normalizeRoomCode, isValidRoomCode, nicknameSchema } from '@musicover/shared';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Button, Card, Screen, TextField, Title } from '../components/ui.js';
import { api, ApiRequestError } from '../lib/api.js';
import { sessions } from '../lib/session.js';

export function HomePage() {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState('');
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
      navigate(`/room/${res.room.code}/profil`);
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
