import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface FrenchStreamSchema extends DBSchema {
  'tmdb-to-newsid': {
    key: string;
    value: string;
  };
}

let db: IDBPDatabase<FrenchStreamSchema> | null = null;

async function getDB(): Promise<IDBPDatabase<FrenchStreamSchema>> {
  if (!db) {
    db = await openDB<FrenchStreamSchema>('movyx', 1, {
      upgrade(database) {
        if (!database.objectStoreNames.contains('tmdb-to-newsid')) {
          database.createObjectStore('tmdb-to-newsid');
        }
      },
    });
  }
  return db;
}

/** Récupère le newsid french-stream mis en cache. Clé : `movie:<tmdb>` ou `tv:<tmdb>:<saison>`. */
export async function getCachedNewsid(externalId: string): Promise<string | null> {
  const database = await getDB();
  return (await database.get('tmdb-to-newsid', externalId)) ?? null;
}

/** Mémorise la correspondance identifiant externe → newsid french-stream. */
export async function setCachedNewsid(externalId: string, newsid: string): Promise<void> {
  const database = await getDB();
  await database.put('tmdb-to-newsid', newsid, externalId);
}

/** Vide le cache (utilisé par les tests). */
export async function clearCachedNewsids(): Promise<void> {
  const database = await getDB();
  await database.clear('tmdb-to-newsid');
}
