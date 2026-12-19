/**
 * Miai のモデル（重み）を GitHub の release から取得し、配信用に分割して public/miai/ に置く。
 * npm run build・npm run dev の前に自動で動く（取得済みなら通信しない）。
 *
 * - 取得元: https://github.com/nanomena/mikiri/releases/tag/v2612
 * - ライセンス: Miai Model License 1.0（MODEL-LICENSE.txt を一緒に配る）
 * - Cloudflare Workers の静的アセットは 1 ファイル 25MiB までなので、20MiB ごとに分ける
 * - 取得したファイルは .cache/miai/ に残す（リポジトリには入れない）
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RELEASE = '2612';
const BASE = `https://github.com/nanomena/mikiri/releases/download/v${RELEASE}/`;
const FILES = {
  3: {
    file: 'riichi-3p-2612.safetensors',
    sha256: 'a5e36dd77e476705a3f0f54f508a3d48d8472cf13945b261e148e90afb12ac24',
  },
  4: {
    file: 'riichi-4p-2612.safetensors',
    sha256: '00c647edef44bccef45b5df36ee5f2181fc6070bd26253968461dcb3892bae04',
  },
};
const LICENSE = {
  file: 'MODEL-LICENSE.txt',
  sha256: 'b11e4bdff0567412fb02aa0825bf3b4ffed9e3bde3f2703544c394a20b8e2f3b',
};
const PART_BYTES = 20 * 1024 * 1024;

const root = fileURLToPath(new URL('..', import.meta.url));
const cacheDir = join(root, '.cache', 'miai');
const outDir = join(root, 'public', 'miai');

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

async function obtain({ file, sha256: want }) {
  const path = join(cacheDir, file);
  if (existsSync(path)) {
    const buf = readFileSync(path);
    if (sha256(buf) === want) return buf;
  }
  console.log(`Miai: ${file} を取得中…`);
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(BASE + file);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const got = sha256(buf);
      if (got !== want) throw new Error(`SHA-256 が一致しない（${got}）`);
      writeFileSync(path, buf);
      return buf;
    } catch (e) {
      lastError = e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
  throw new Error(`Miai: ${file} を取得できない: ${lastError}`);
}

mkdirSync(cacheDir, { recursive: true });
const manifest = { release: RELEASE, license: LICENSE.file, models: {} };
const wanted = new Set(['manifest.json', LICENSE.file]);
const parts = [];
for (const [players, spec] of Object.entries(FILES)) {
  const buf = await obtain(spec);
  const names = [];
  for (let i = 0, off = 0; off < buf.length; i++, off += PART_BYTES) {
    const name = `${spec.file.replace('.safetensors', '')}.${spec.sha256.slice(0, 12)}.${String(i).padStart(2, '0')}.bin`;
    names.push(name);
    wanted.add(name);
    parts.push([name, buf.subarray(off, off + PART_BYTES)]);
  }
  manifest.models[players] = { file: spec.file, sha256: spec.sha256, bytes: buf.length, parts: names };
}
const license = await obtain(LICENSE);

mkdirSync(outDir, { recursive: true });
for (const name of readdirSync(outDir)) if (!wanted.has(name)) rmSync(join(outDir, name));
for (const [name, data] of parts) {
  const path = join(outDir, name);
  if (!existsSync(path) || readFileSync(path).length !== data.length) writeFileSync(path, data);
}
writeFileSync(join(outDir, LICENSE.file), license);
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Miai: モデルを public/miai/ に配置（${parts.length} ファイル）`);
