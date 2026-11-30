import { describe, expect, it } from 'vitest';
import { chooseJoinBase, isLocalHostname } from '../src/lib/joinUrl.js';

describe('lien d’invitation / QR code', () => {
  it('détecte les adresses locales', () => {
    expect(isLocalHostname('localhost')).toBe(true);
    expect(isLocalHostname('127.0.0.1')).toBe(true);
    expect(isLocalHostname('[::1]')).toBe(true);
    expect(isLocalHostname('192.168.1.16')).toBe(false);
    expect(isLocalHostname('musicover.onrender.com')).toBe(false);
  });

  it('page ouverte via l’IP du PC : on garde cette adresse', () => {
    expect(chooseJoinBase('http://192.168.1.16:5173', '192.168.1.16', 'http://10.0.0.2:5173')).toBe(
      'http://192.168.1.16:5173',
    );
  });

  it('page ouverte en localhost : on prend l’adresse donnée par le serveur, jamais localhost', () => {
    expect(chooseJoinBase('http://localhost:5173', 'localhost', 'http://192.168.1.16:5173')).toBe(
      'http://192.168.1.16:5173',
    );
    expect(chooseJoinBase('http://localhost:5173', 'localhost', null)).toBeNull();
  });
});
