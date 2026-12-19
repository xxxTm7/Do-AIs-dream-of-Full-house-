/**
 * Miai のモデル（重み）の取得。重みはビルド時に scripts/fetch-miai-models.mjs が public/miai/ に分割して置く
 * （Cloudflare Workers の静的アセットは 1 ファイル 25MiB まで）。
 * 取得した分割ファイルは Cache Storage に残し、2 回目からは通信しない。
 */

export interface MiaiModelInfo {
  /** 元のファイル名 */
  file: string;
  sha256: string;
  bytes: number;
  /** 分割したファイル（manifest.json からの相対パス） */
  parts: string[];
}

export interface MiaiManifest {
  release: string;
  models: { '3': MiaiModelInfo; '4': MiaiModelInfo };
}

const BASE = `${import.meta.env.BASE_URL}miai/`;

export async function fetchManifest(): Promise<MiaiManifest> {
  const res = await fetch(`${BASE}manifest.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Miai のモデル一覧を取得できない（${res.status}）`);
  return (await res.json()) as MiaiManifest;
}

/** 分割ファイルを集めて 1 つにし、SHA-256 を確かめる */
export async function loadModel(
  players: 3 | 4,
  onProgress: (loaded: number, total: number) => void = () => undefined,
): Promise<Uint8Array> {
  const manifest = await fetchManifest();
  void pruneModelCaches(manifest.release).catch(() => undefined);
  const info = manifest.models[players === 3 ? '3' : '4'];
  const cache =
    typeof caches === 'undefined' ? null : await caches.open(`miai-${manifest.release}`).catch(() => null);
  const out = new Uint8Array(info.bytes);
  let offset = 0;
  onProgress(0, info.bytes);
  for (const part of info.parts) {
    const url = `${BASE}${part}`;
    let res = (await cache?.match(url)) ?? null;
    if (!res) {
      const fetched = await fetch(url);
      if (!fetched.ok) throw new Error(`Miai のモデルを取得できない（${fetched.status}）`);
      if (cache) await cache.put(url, fetched.clone()).catch(() => undefined);
      res = fetched;
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    if (offset + buf.byteLength > out.byteLength) throw new Error('Miai のモデルの大きさが一覧と違う');
    out.set(buf, offset);
    offset += buf.byteLength;
    onProgress(offset, info.bytes);
  }
  if (offset !== info.bytes) throw new Error('Miai のモデルの大きさが一覧と違う');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', out));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  if (hex !== info.sha256) {
    if (cache) await caches.delete(`miai-${manifest.release}`).catch(() => undefined);
    throw new Error('Miai のモデルが壊れている（SHA-256 が一致しない）');
  }
  return out;
}

/** 古い版のモデルの置き場を消す */
export async function pruneModelCaches(release: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  for (const name of await caches.keys()) {
    if (name.startsWith('miai-') && name !== `miai-${release}`) await caches.delete(name);
  }
}
