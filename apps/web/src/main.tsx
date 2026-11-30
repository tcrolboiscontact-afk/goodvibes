import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import './index.css';
import { AccountPage } from './pages/Account.js';
import { HomePage } from './pages/Home.js';
import { JoinPage } from './pages/Join.js';
import { ProfilePage } from './pages/Profile.js';
import { RoomHome } from './pages/RoomHome.js';
import { RoomLayout } from './pages/RoomLayout.js';

const root = document.getElementById('root');
if (!root) throw new Error('#root manquant');

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/compte" element={<AccountPage />} />
        <Route path="/r/:code" element={<JoinPage />} />
        <Route path="/room/:code" element={<RoomLayout />}>
          <Route index element={<RoomHome />} />
          <Route path="profil" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<HomePage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
