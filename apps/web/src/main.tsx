import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import './index.css';
import './cosmetics.css';
import './online.css';
import './cosmetics-online.css';
import './name-effects.css';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { InvitationBanner } from './components/InvitationBanner.js';
import { FriendsProvider } from './lib/friends.js';
import { safeLazy } from './lib/safeLazy.js';
import { setupInstallApp } from './lib/installApp.js';
import { AccountPage } from './pages/Account.js';
import { AddFriendPage } from './pages/AddFriend.js';
import { CollectionDetailPage, CollectionPage } from './pages/Collection.js';
import { FriendProfilePage } from './pages/FriendProfile.js';
import { FriendsPage } from './pages/Friends.js';
import { HomePage } from './pages/Home.js';
import { JoinPage } from './pages/Join.js';
import { OnlinePage } from './pages/Online.js';
import { PrivacyPage, TermsPage } from './pages/Legal.js';
import { ProfilePage } from './pages/Profile.js';
import { RoomHome } from './pages/RoomHome.js';
import { RoomLayout } from './pages/RoomLayout.js';
import { SignInPage } from './pages/SignIn.js';

const AdminPage = safeLazy<object>(() => import('./pages/Admin.js').then((m) => ({ default: m.AdminPage })));
// Ma salle : code et dessin CSS chargés seulement à l'ouverture (budget de poids, docs/MA_SALLE.md).
const MyLoungePage = safeLazy<object>(() => import('./pages/Lounge.js').then((m) => ({ default: m.MyLoungePage })));
const AvatarEditorPage = safeLazy<object>(() => import('./pages/AvatarEditor.js').then((m) => ({ default: m.AvatarEditorPage })));
const ChestsPage = safeLazy<object>(() => import('./pages/Chests.js').then((m) => ({ default: m.ChestsPage })));
const FriendLoungePage = safeLazy<object>(() => import('./pages/Lounge.js').then((m) => ({ default: m.FriendLoungePage })));

setupInstallApp();

const root = document.getElementById('root');
if (!root) throw new Error('#root manquant');

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
    <BrowserRouter>
      <FriendsProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/compte" element={<AccountPage />} />
          <Route path="/connexion" element={<SignInPage />} />
          <Route path="/en-ligne" element={<OnlinePage />} />
          <Route path="/collection" element={<CollectionPage />} />
          <Route path="/collection/:key" element={<CollectionDetailPage />} />
          <Route path="/amis" element={<FriendsPage />} />
          <Route path="/amis/:id" element={<FriendProfilePage />} />
          <Route path="/amis/:id/collection/:key" element={<CollectionDetailPage />} />
          <Route path="/ami/:code" element={<AddFriendPage />} />
          <Route
            path="/salle"
            element={
              <Suspense fallback={null}>
                <MyLoungePage />
              </Suspense>
            }
          />
          <Route
            path="/avatar"
            element={
              <Suspense fallback={null}>
                <AvatarEditorPage />
              </Suspense>
            }
          />
          <Route
            path="/coffres"
            element={
              <Suspense fallback={null}>
                <ChestsPage />
              </Suspense>
            }
          />
          <Route
            path="/amis/:id/salle"
            element={
              <Suspense fallback={null}>
                <FriendLoungePage />
              </Suspense>
            }
          />
          {/* Administration cachée (VIP) : aucun lien, réservée par le serveur. */}
          <Route
            path="/coulisses"
            element={
              <Suspense fallback={null}>
                <AdminPage />
              </Suspense>
            }
          />
          <Route path="/CGU" element={<TermsPage />} />
          <Route path="/confidentialites" element={<PrivacyPage />} />
          <Route path="/r/:code" element={<JoinPage />} />
          <Route path="/room/:code" element={<RoomLayout />}>
            <Route index element={<RoomHome />} />
            <Route path="profil" element={<ProfilePage />} />
          </Route>
          <Route path="*" element={<HomePage />} />
        </Routes>
        <InvitationBanner />
      </FriendsProvider>
    </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
