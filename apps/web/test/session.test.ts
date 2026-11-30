import { describe, expect, it } from 'vitest';
import { createSessionStore } from '../src/lib/session.js';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe('session locale', () => {
  it('stocke une session par code de ROOM', () => {
    const store = createSessionStore(memoryStorage());
    store.set('ABC234', { playerId: 'p1', token: 't1' });
    store.set('XYZ789', { playerId: 'p2', token: 't2' });
    expect(store.get('ABC234')).toEqual({ playerId: 'p1', token: 't1' });
    expect(store.get('XYZ789')?.playerId).toBe('p2');
    store.clear('ABC234');
    expect(store.get('ABC234')).toBeNull();
  });

  it('ignore une valeur corrompue', () => {
    const storage = memoryStorage();
    storage.setItem('musicover.session.ABC234', '{pas du json');
    expect(createSessionStore(storage).get('ABC234')).toBeNull();
    storage.setItem('musicover.session.ABC234', JSON.stringify({ playerId: 1 }));
    expect(createSessionStore(storage).get('ABC234')).toBeNull();
  });
});
