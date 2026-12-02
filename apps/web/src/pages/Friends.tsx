import { formatFriendCode } from '@musicover/shared';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Avatar } from '../components/Avatar.js';
import { FriendRow } from '../components/FriendRow.js';
import { XIcon } from '../components/game/icons.js';
import { LegalLinks } from '../components/GoogleSignIn.js';
import { AuthForm } from '../components/AuthForm.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { Button, Card, Notice, Screen, TextField, Title } from '../components/ui.js';
import { useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { friendsApi, useFriends } from '../lib/friends.js';

/** Page « Amis » (demande de Tim, 01/12/2026) : code ami, ajout, demandes, liste avec présence. */
export function FriendsPage() {
  const { account, googleEnabled, loading } = useAccount();
  const { data, refresh } = useFriends();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function run(action: () => Promise<unknown>, done?: string) {
    setError(null);
    setInfo(null);
    try {
      await action();
      if (done) setInfo(done);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await run(async () => {
      const r = await friendsApi.add(code);
      setCode('');
      setInfo(r.status === 'ACCEPTED' ? 'C’est fait, vous êtes amis.' : 'Demande envoyée.');
    });
    setBusy(false);
  }

  async function share() {
    if (!data) return;
    const url = `${window.location.origin}/ami/${data.friendCode}`;
    const text = `Ajoute-moi sur Goodvibes : ${formatFriendCode(data.friendCode)}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Goodvibes', text, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* partage annulé */
    }
  }

  const header = <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />;

  if (!loading && !account) {
    return (
      <Screen width="wide">
        {header}
        <div className="mx-auto flex w-full max-w-md flex-col gap-6 md:pt-10">
          <Title subtitle="Ajoute tes amis, vois qui est en ligne, invite-les en un geste.">Amis</Title>
          <Card>
            <AuthForm googleEnabled={googleEnabled} onSuccess={() => window.location.reload()} />
          </Card>
        </div>
      </Screen>
    );
  }

  return (
    <Screen width="wide">
      {header}
      <Title subtitle="Vois qui est en ligne et invite tes amis dans ta partie.">Amis</Title>
      {error && <Notice tone="error">{error}</Notice>}
      {info && <Notice>{info}</Notice>}
      {!data && <Notice>Chargement…</Notice>}

      {data && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-6">
            {data.incoming.length > 0 && (
              <Card className="flex flex-col gap-3">
                <h2 className="text-sm font-medium">Demandes reçues</h2>
                <ul className="flex flex-col gap-2">
                  {data.incoming.map((r) => (
                    <li key={r.id} className="flex items-center gap-2">
                      <Avatar nickname={r.nickname} photoUrl={r.photoUrl} size={36} />
                      <span className="min-w-0 flex-1 truncate font-medium">{r.nickname}</span>
                      <button
                        type="button"
                        aria-label={`Refuser ${r.nickname}`}
                        title="Refuser"
                        className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line text-muted hover:text-fg"
                        onClick={() => run(() => friendsApi.drop(r.id))}
                      >
                        <XIcon width={18} height={18} />
                      </button>
                      <button
                        type="button"
                        className="min-h-10 rounded-xl bg-fg px-3 text-sm font-medium text-bg"
                        onClick={() => run(() => friendsApi.accept(r.id), `${r.nickname} est maintenant ton ami.`)}
                      >
                        Accepter
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card className="flex flex-col gap-2">
              <h2 className="text-sm font-medium">
                Mes amis <span className="text-muted">({data.friends.length})</span>
              </h2>
              {data.friends.length === 0 ? (
                <p className="py-4 text-sm text-muted">Pas encore d’amis. Partage ton code pour commencer.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line">
                  {data.friends.map((f) => (
                    <li key={f.userId}>
                      <FriendRow friend={f} to={`/amis/${f.userId}`}>
                        {f.room?.joinable && (
                          <button
                            type="button"
                            className="min-h-10 rounded-xl bg-accent px-3 text-sm font-semibold text-white"
                            onClick={() => navigate(`/r/${f.room!.code}`)}
                          >
                            Rejoindre
                          </button>
                        )}
                      </FriendRow>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="flex flex-col gap-6 lg:sticky lg:top-6">
            <Card className="flex flex-col items-center gap-3 text-center">
              <h2 className="text-sm font-medium text-muted">Mon code ami</h2>
              <p className="font-mono text-3xl font-bold tracking-[0.2em] select-all">
                {formatFriendCode(data.friendCode)}
              </p>
              <Button variant="secondary" onClick={share}>
                {copied ? 'Lien copié' : 'Partager mon code'}
              </Button>
            </Card>

            <Card>
              <form onSubmit={onAdd} className="flex flex-col gap-3">
                <TextField
                  label="Ajouter un ami"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="ABCD-EFGH"
                  autoCapitalize="characters"
                  autoComplete="off"
                  maxLength={12}
                  className="min-h-12 rounded-xl border border-line bg-bg px-4 font-mono text-lg tracking-[0.2em] uppercase outline-none focus:border-accent"
                />
                <Button type="submit" busy={busy} disabled={!code.trim()}>
                  Envoyer la demande
                </Button>
              </form>
            </Card>

            {data.outgoing.length > 0 && (
              <Card className="flex flex-col gap-2">
                <h2 className="text-sm font-medium text-muted">En attente de réponse</h2>
                <ul className="flex flex-col gap-2">
                  {data.outgoing.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 text-sm">
                      <Avatar nickname={r.nickname} photoUrl={r.photoUrl} size={32} />
                      <span className="min-w-0 flex-1 truncate">{r.nickname}</span>
                      <button
                        type="button"
                        className="min-h-10 px-2 text-muted underline"
                        onClick={() => run(() => friendsApi.drop(r.id))}
                      >
                        Annuler
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      )}
      <LegalLinks />
    </Screen>
  );
}
