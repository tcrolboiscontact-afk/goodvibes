import type { FriendProfile } from '@musicover/shared';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AccountStatsPanel } from '../components/AccountStatsPanel.js';
import { FriendAvatar, presenceLabel } from '../components/FriendRow.js';
import { StyledName, TitleTag } from '../components/PlayerName.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { Wardrobe } from '../components/Wardrobe.js';
import { Notice, Screen, Tabs } from '../components/ui.js';
import { useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { friendsApi, useFriends } from '../lib/friends.js';
import { FriendCollection } from './Collection.js';

import { safeLazy } from '../lib/safeLazy.js';
import { ReloadNotice } from '../components/ReloadNotice.js';

const StyleShop = safeLazy(() => import('../components/cosmetics/StyleShop.js'), ReloadNotice);

const TABS = [
  { id: 'stats', label: 'Stats' },
  { id: 'succes', label: 'Succès' },
  { id: 'cartes', label: 'Cartes' },
  { id: 'collection', label: 'Cosmétiques' },
] as const;

/** Profil d'un ami : stats, succès, cartes du mode en ligne et cosmétiques débloqués, en lecture seule (demandes de Tim, 01 et 02/12/2026). */
export function FriendProfilePage() {
  const userId = useParams().id ?? '';
  const { account, googleEnabled, loading } = useAccount();
  const { refresh } = useFriends();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<FriendProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('stats');

  useEffect(() => {
    friendsApi
      .profile(userId)
      .then(setProfile)
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [userId]);

  // Les panneaux réutilisent les données déjà chargées.
  const stats = useCallback(async () => profile!.stats, [profile]);
  const achievements = useCallback(async () => profile!.achievements, [profile]);

  async function onRemove() {
    if (!profile || !window.confirm(`Retirer ${profile.friend.nickname} de tes amis ?`)) return;
    await friendsApi.remove(userId).catch(() => undefined);
    await refresh();
    navigate('/amis');
  }

  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <Link to="/amis" className="text-sm text-muted underline">
        Mes amis
      </Link>
      {error && <Notice tone="error">{error}</Notice>}
      {!profile && !error && <Notice>Chargement…</Notice>}
      {profile && (
        <>
          <div className="flex items-center gap-4">
            <FriendAvatar friend={profile.friend} size={80} />
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="truncate text-2xl font-semibold tracking-tight">
                <StyledName nickname={profile.friend.nickname} effect={profile.friend.equipped.nameEffect} vip={profile.friend.equipped.vip} />
              </h1>
              <TitleTag titleKey={profile.friend.equipped.title} size="sm" />
              <p className="text-sm text-muted">{presenceLabel(profile.friend)}</p>
              {profile.friendCode && <FriendCodeLine code={profile.friendCode} />}
            </div>
          </div>
          <Link
            to={`/amis/${encodeURIComponent(userId)}/salle`}
            className="flex min-h-12 items-center justify-center rounded-xl border border-line font-semibold hover:bg-surface md:max-w-xs"
          >
            Visiter sa salle
          </Link>
          {profile.friend.room?.joinable && (
            <button
              type="button"
              className="min-h-12 rounded-xl bg-accent font-semibold text-white md:max-w-xs"
              onClick={() => navigate(`/r/${profile.friend.room!.code}`)}
            >
              Rejoindre sa partie
            </button>
          )}
          <Tabs tabs={TABS} active={tab} onChange={setTab} label="Profil de l’ami" />
          <div
            role="tabpanel"
            id={`panel-${tab}`}
            aria-labelledby={`tab-${tab}`}
            className="grid items-start gap-6 lg:grid-cols-2"
          >
            {tab === 'stats' ? (
              <div className="lg:col-span-2">
                <AccountStatsPanel source={stats} friend={profile.friend.nickname} />
              </div>
            ) : tab === 'succes' ? (
              <Wardrobe view="achievements" nickname={profile.friend.nickname} source={achievements} friend />
            ) : tab === 'cartes' ? (
              <div className="lg:col-span-2">
                <FriendCollection friend={{ id: userId, nickname: profile.friend.nickname }} />
              </div>
            ) : (
              <Suspense fallback={<Notice>Chargement de la collection…</Notice>}>
                <StyleShop
                  me={{ nickname: profile.friend.nickname, photoUrl: profile.friend.photoUrl, composition: [] }}
                  friend={{ owned: profile.cosmetics.owned, equipped: profile.cosmetics.equipped, achievements: profile.achievements }}
                />
              </Suspense>
            )}
          </div>
          <button type="button" onClick={onRemove} className="self-start text-sm text-muted underline">
            Retirer de mes amis
          </button>
        </>
      )}
    </Screen>
  );
}

/** Code ami de l'ami, à partager ou recopier (demande de Tim, 02/12/2026). */
function FriendCodeLine({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const formatted = `${code.slice(0, 4)}-${code.slice(4)}`;
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className="text-muted">Code ami</span>
      <span className="font-mono font-semibold tracking-wider">{formatted}</span>
      <button
        type="button"
        className="rounded-full border border-line px-2.5 py-0.5 text-xs hover:bg-surface"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(formatted)
            .then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            })
            .catch(() => undefined);
        }}
      >
        {copied ? 'Copié' : 'Copier'}
      </button>
    </p>
  );
}
