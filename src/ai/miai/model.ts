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
// 以下のエラーの文は、ロード画面にそのまま出る
const WRONG_SIZE = 'Miai のモデルの大きさが一覧と違います';

/** 通信の失敗は TypeError で、文はブラウザごとに違う英語になるので、こちらの文に替える（中止はそのまま伝える） */
async function online<T>(work: Promise<T>): Promise<T> {
  return work.catch((e: unknown) => {
    throw e instanceof TypeError ? new Error('通信が途切れました', { cause: e }) : e;
  });
}

export async function fetchManifest(signal: AbortSignal | null = null): Promise<MiaiManifest> {
  const res = await online(fetch(`${BASE}manifest.json`, { cache: 'no-cache', signal }));
  if (!res.ok) throw new Error(`Miai のモデルの一覧を取得できません ${res.status}`);
  return (await res.json()) as MiaiManifest;
}

/**
 * 分割ファイルを集めて 1 つにし、SHA-256 を確かめる。onProgress は届いた分だけ細かく呼ぶ。
 * signal で途中でやめられる（届き終えた分割ファイルは置き場に残り、次に使う）
 */
export async function loadModel(
  players: 3 | 4,
  onProgress: (loaded: number, total: number) => void = () => undefined,
  signal: AbortSignal | null = null,
): Promise<Uint8Array> {
  const manifest = await fetchManifest(signal);
  void pruneModelCaches(manifest.release).catch(() => undefined);
  const info = manifest.models[players === 3 ? '3' : '4'];
  const cache =
    typeof caches === 'undefined' ? null : await caches.open(`miai-${manifest.release}`).catch(() => null);
  /** 届いた中身が一覧と違う。置き場に残すと次からも同じ所で失敗するので、空にする */
  const mismatch = async (why: string): Promise<Error> => {
    if (cache) await caches.delete(`miai-${manifest.release}`).catch(() => undefined);
    return new Error(why);
  };
  const out = new Uint8Array(info.bytes);
  let offset = 0;
  onProgress(0, info.bytes);
  for (const part of info.parts) {
    const url = `${BASE}${part}`;
    const stored = (await cache?.match(url)) ?? null;
    const res = stored ?? (await online(fetch(url, { signal })));
    if (!res.ok) throw new Error(`Miai のモデルを取得できません ${res.status}`);
    const start = offset;
    const reader = res.body!.getReader();
    for (let r = await online(reader.read()); !r.done; r = await online(reader.read())) {
      if (offset + r.value.byteLength > out.byteLength) throw await mismatch(WRONG_SIZE);
      out.set(r.value, offset);
      offset += r.value.byteLength;
      onProgress(offset, info.bytes);
    }
    if (cache && !stored) await cache.put(url, new Response(out.slice(start, offset))).catch(() => undefined);
  }
  if (offset !== info.bytes) throw await mismatch(WRONG_SIZE);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', out));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  if (hex !== info.sha256) throw await mismatch('Miai のモデルが壊れています');
  return out;
}

/** 古い版のモデルの置き場を消す */
export async function pruneModelCaches(release: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  for (const name of await caches.keys()) {
    if (name.startsWith('miai-') && name !== `miai-${release}`) await caches.delete(name);
  }
}
