import type { Core } from './core.ts';

/** Needs GOOGLE_APPLICATION_CREDENTIALS = path to the service account key file. */
export async function connectFirestore() {
  const { initializeApp, applicationDefault } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  initializeApp({ credential: applicationDefault() });
  return getFirestore();
}

/**
 * Loads saved data, then returns sync() which writes only changed documents.
 * Run ONE server instance only: the server's memory is the working copy.
 */
export async function firestoreSync(core: Core, db: any) {
  const saved = new Map<string, string>();
  const sessions = {
    entries: () => [...core.sessions].map(([k, userId]) => [k, { userId }] as const),
  };
  const tables = [
    { name: 'users', entries: () => [...core.users], load: (id: string, d: any) => core.users.set(id, d) },
    { name: 'rides', entries: () => [...core.rides], load: (id: string, d: any) => core.rides.set(id, d) },
    { name: 'sessions', entries: sessions.entries, load: (id: string, d: any) => core.sessions.set(id, d.userId) },
  ];

  for (const t of tables) {
    for (const doc of (await db.collection(t.name).get()).docs) {
      t.load(doc.id, doc.data());
      saved.set(`${t.name}/${doc.id}`, JSON.stringify(doc.data()));
    }
  }

  let queue = Promise.resolve();
  const write = async () => {
    for (const t of tables) {
      for (const [id, value] of t.entries()) {
        const key = `${t.name}/${id}`;
        const json = JSON.stringify(value);
        if (saved.get(key) === json) continue;
        await db.collection(t.name).doc(id).set(JSON.parse(json));
        saved.set(key, json);
      }
    }
  };
  return () => {
    const run = queue.then(write);
    queue = run.catch(() => {});
    return run;
  };
}
