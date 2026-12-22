import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Core } from '../src/core.ts';
import { firestoreSync } from '../src/firebase.ts';

test('data survives a restart (fake Firestore)', async () => {
  const data: Record<string, Map<string, any>> = {};
  const db = { collection: (n: string) => {
    const c = (data[n] ??= new Map());
    return {
      get: async () => ({ docs: [...c].map(([id, v]) => ({ id, data: () => v })) }),
      doc: (id: string) => ({ set: async (v: any) => { c.set(id, v); } }),
    };
  } };
  let code = '';
  const sms = async (_p: string, t: string) => { code = t.match(/\d{6}/)![0]; };
  const first = new Core(sms);
  const sync = await firestoreSync(first, db);
  await first.requestOtp('+923001111111');
  const { token } = first.verifyOtp('+923001111111', code);
  await sync();
  const second = new Core(sms);
  await firestoreSync(second, db);
  assert.equal(second.auth(token).phone, '+923001111111');
});
