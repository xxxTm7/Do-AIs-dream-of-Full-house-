import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadModel } from './model';

const PARTS = [new Uint8Array(1000).fill(1), new Uint8Array(1000).fill(2), new Uint8Array(500).fill(3)];
const WHOLE = new Uint8Array(PARTS.flatMap((p) => [...p]));

async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** 200 バイトずつ届く応答。cut を渡すと、その位置で通信が切れる */
function slowly(bytes: Uint8Array<ArrayBuffer>, signal?: AbortSignal | null, cut = Infinity): Response {
  let at = 0;
  return new Response(
    new ReadableStream<Uint8Array<ArrayBuffer>>({
      pull(c) {
        if (signal?.aborted) return c.error(signal.reason);
        if (at >= cut) return c.error(new TypeError('network error'));
        if (at >= bytes.length) return c.close();
        c.enqueue(bytes.slice(at, (at += 200)));
      },
    }),
  );
}

class FakeCaches {
  readonly stores = new Map<string, Map<string, Uint8Array<ArrayBuffer>>>();
  keys = () => Promise.resolve([...this.stores.keys()]);
  delete = (name: string) => Promise.resolve(this.stores.delete(name));
  open = (name: string) => {
    const store = this.stores.get(name) ?? new Map<string, Uint8Array<ArrayBuffer>>();
    this.stores.set(name, store);
    return Promise.resolve({
      match: (url: string) => {
        const hit = store.get(url);
        return Promise.resolve(hit && new Response(hit));
      },
      put: async (url: string, res: Response) => void store.set(url, new Uint8Array(await res.arrayBuffer())),
    });
  };
}

let fetched: string[] = [];
let caches: FakeCaches;
let hash = '';
/** 分割ファイルの代わりに届くもの（番号 → 中身） */
let wrong: Record<number, Uint8Array<ArrayBuffer>> = {};

beforeEach(async () => {
  fetched = [];
  caches = new FakeCaches();
  hash = await sha256(WHOLE);
  wrong = {};
  vi.stubGlobal('caches', caches);
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    fetched.push(url);
    if (init?.signal?.aborted) return Promise.reject(init.signal.reason as Error);
    if (url === '/miai/manifest.json') {
      const info = { file: 'm', sha256: hash, bytes: WHOLE.length, parts: ['0.bin', '1.bin', '2.bin'] };
      return Promise.resolve(Response.json({ release: '1', models: { '3': info, '4': info } }));
    }
    const i = Number(/(\d)\.bin/.exec(url)![1]);
    return Promise.resolve(slowly(wrong[i] ?? PARTS[i]!, init?.signal));
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('Miai のモデルの取得', () => {
  it('分割ファイルをつなぎ、届いた分だけ進み具合を知らせる', async () => {
    const seen: number[] = [];
    const bytes = await loadModel(4, (loaded, total) => {
      expect(total).toBe(2500);
      seen.push(loaded);
    });
    expect(bytes).toEqual(WHOLE);
    // 1 つ目の分割ファイル（1000 バイト）の途中でも進む
    expect(seen.slice(0, 4)).toEqual([0, 200, 400, 600]);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen.at(-1)).toBe(2500);
  });

  it('2 回目は置き場から読み、分割ファイルを取りに行かない', async () => {
    await loadModel(4);
    fetched = [];
    expect(await loadModel(4)).toEqual(WHOLE);
    expect(fetched).toEqual(['/miai/manifest.json']);
  });

  it('途中でやめると、残りを取りに行かず、届き終えた分割ファイルは次に使う', async () => {
    const stop = new AbortController();
    const loading = loadModel(4, (loaded) => loaded > 1000 && stop.abort(), stop.signal);
    await expect(loading).rejects.toThrow();
    expect(fetched).toEqual(['/miai/manifest.json', '/miai/0.bin', '/miai/1.bin']);
    fetched = [];
    expect(await loadModel(4)).toEqual(WHOLE);
    expect(fetched).toEqual(['/miai/manifest.json', '/miai/1.bin', '/miai/2.bin']);
  });

  it.each([
    ['取りに行けない', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['途中で切れた', () => Promise.resolve(slowly(PARTS[1]!, null, 400))],
  ])('%sときは、ブラウザの英語の文でなく日本語で知らせる', async (_, answer) => {
    const usual = fetch;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      url.endsWith('1.bin') ? answer() : usual(url, init),
    );
    await expect(loadModel(4)).rejects.toThrow('通信が途切れました');
  });

  // 配信の切り替わり中などは、ないファイルの代わりに index.html が 200 で返る（wrangler.jsonc の single-page-application）
  it.each([
    ['短い', new Uint8Array(300)],
    ['長い', new Uint8Array(1200)],
    ['同じ大きさの別の', new Uint8Array(1000)],
  ])('%s中身が届いたら失敗し、置き場に残さず次は取り直す', async (_, bytes) => {
    wrong = { 1: bytes };
    await expect(loadModel(4)).rejects.toThrow('Miai のモデル');
    wrong = {};
    expect(await loadModel(4)).toEqual(WHOLE);
  });
});
