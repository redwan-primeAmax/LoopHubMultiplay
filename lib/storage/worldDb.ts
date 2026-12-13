export type WorldPropKind =
  | 'ramp'
  | 'house'
  | 'tree'
  | 'square_prop'
  | 'triangle_prop'
  | 'barrier'
  | 'boost_pad'
  | string;

export interface SavedWorldProp {
  id: string;
  kind: WorldPropKind;
  code?: string;
  x: number;
  z: number;
  yaw: number;
  color?: string;
}

export interface SavedWorldRamp {
  id: string;
  x: number;
  z: number;
  yaw: number;
}

export interface SavedOpenWorld {
  id: string;
  name: string;
  seed: number;
  timeMode: 'day' | 'sunset' | 'night';
  createdAt: number;
  updatedAt: number;
  dynamicRamps: SavedWorldRamp[];
  props: SavedWorldProp[];
  blocks?: Array<{ kind: string; x: number; y: number; z: number }>;
  houseColor?: string;
  phoneColor?: string;
}

const DB_NAME = 'lanplay_worlds_db';
const DB_VERSION = 1;
const STORE_NAME = 'worlds';

function openWorldDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      if (typeof window === 'undefined' || !window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open world database'));
    } catch (err) {
      reject(err instanceof Error ? err : new Error('IndexedDB blocked'));
    }
  });
}

export async function listSavedWorlds(): Promise<SavedOpenWorld[]> {
  try {
    const db = await openWorldDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = ((req.result || []) as SavedOpenWorld[]).sort(
          (a, b) => b.updatedAt - a.updatedAt
        );
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getSavedWorld(id: string): Promise<SavedOpenWorld | null> {
  try {
    const db = await openWorldDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as SavedOpenWorld) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveWorldRecord(world: SavedOpenWorld): Promise<SavedOpenWorld> {
  const normalized: SavedOpenWorld = {
    ...world,
    name: world.name.trim().slice(0, 32) || 'Dhaka World',
    updatedAt: Date.now(),
    dynamicRamps: Array.isArray(world.dynamicRamps) ? world.dynamicRamps.slice(0, 60) : [],
    props: Array.isArray(world.props) ? world.props.slice(0, 160) : [],
  };
  try {
    const db = await openWorldDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(normalized);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful fallback if private mode blocks IndexedDB
  }
  return normalized;
}

export async function createNewWorld(
  name: string,
  timeMode: 'day' | 'sunset' | 'night' = 'day'
): Promise<SavedOpenWorld> {
  const now = Date.now();
  const world: SavedOpenWorld = {
    id: `w_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim().slice(0, 32) || `Dhaka City ${Math.floor(10 + Math.random() * 89)}`,
    seed: Math.floor(1000 + Math.random() * 90000),
    timeMode,
    createdAt: now,
    updatedAt: now,
    dynamicRamps: [],
    props: [],
  };
  return saveWorldRecord(world);
}

export async function deleteSavedWorld(id: string): Promise<void> {
  try {
    const db = await openWorldDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}
