/**
 * 牌譜の検討結果の置き場（IndexedDB）。牌譜から作り直せるので、消えても困らない。
 * 鍵は `${対局の id}:${席}:${局}:${モデル}`。使えない環境（プライベートモードなど）では何もしない。
 */
import type { ReviewStep } from '../runner/review';

const DB = 'daidfh-review';
const STORE = 'analysis';

export interface CachedRound {
  version: 1;
  steps: ReviewStep[];
}

let opening: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  if (opening) return opening;
  opening = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

export function cacheKey(gameId: string, seat: number, round: number, model: string): string {
  return `${gameId}:${seat}:${round}:${model}`;
}

export async function getCachedRound(key: string): Promise<ReviewStep[] | null> {
  const d = await db();
  if (!d) return null;
  return new Promise((resolve) => {
    try {
      const req = d.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      req.onsuccess = () => {
        const v = req.result as CachedRound | undefined;
        resolve(v && v.version === 1 && Array.isArray(v.steps) ? v.steps : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putCachedRound(key: string, steps: ReviewStep[]): Promise<void> {
  const d = await db();
  if (!d) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ version: 1, steps } satisfies CachedRound, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** 残っていない対局の検討結果を消す */
export async function pruneCache(keepGameIds: readonly string[]): Promise<void> {
  const d = await db();
  if (!d) return;
  const keep = new Set(keepGameIds);
  await new Promise<void>((resolve) => {
    try {
      const tx = d.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        for (const k of req.result) {
          if (typeof k === 'string' && !keep.has(k.split(':')[0]!)) store.delete(k);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}
