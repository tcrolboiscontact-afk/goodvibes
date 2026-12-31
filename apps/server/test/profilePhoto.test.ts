import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAccountService } from '../src/accounts/accountService.js';
import { profileColumns, userProfiles, users } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import { createTestDb } from './helpers.js';

/** La photo ne voyage pas avec la session ni la présence (quota de la base épuisé le 31/12/2026). */
let db: Db;
let close: () => Promise<void>;
let userId: string;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  const [u] = await db.insert(users).values({ friendCode: 'PHOTO123' }).returning();
  userId = u!.id;
  await db.insert(userProfiles).values({ userId, nickname: 'Tim', photoData: Buffer.from([1, 2, 3]), photoMimeType: 'image/jpeg' });
});
afterAll(() => close());

describe('photo de profil', () => {
  it('session : profil sans les octets, mais avec hasPhoto', async () => {
    const accounts = createAccountService(db);
    const { token } = await accounts.createSession(userId);
    const row = await accounts.fromSession(token);
    expect(row?.profile.hasPhoto).toBe(true);
    expect(row?.profile).not.toHaveProperty('photoData');
    expect((await accounts.photoOf(userId))?.data).toEqual(Buffer.from([1, 2, 3]));
  });

  it('sans photo : hasPhoto est faux', async () => {
    await db.update(userProfiles).set({ photoData: null, photoMimeType: null }).where(eq(userProfiles.userId, userId));
    const [p] = await db.select(profileColumns).from(userProfiles);
    expect(p?.hasPhoto).toBe(false);
    expect(await createAccountService(db).photoOf(userId)).toBeNull();
  });
});
