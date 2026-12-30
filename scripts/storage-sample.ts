/**
 * いまの版の保存データの見本を src/storage/samples/ に書き出す。
 * 保存する項目が増えたとき（src/storage/samples.test.ts が落ちて知らせる）に使う。
 *   npm run storage:sample -- pr43
 */
import { writeFileSync } from 'node:fs';
import { sampleData } from '../src/storage/testing/sample';

const name = process.argv[2];
if (!name || !/^[\w-]+$/.test(name)) throw new Error('使い方: npm run storage:sample -- pr<番号>');

const file = new URL(`../src/storage/samples/${name}.json`, import.meta.url);
// wx: 過去の見本は、プレイヤーのブラウザに残っているデータの写しなので上書きしない
writeFileSync(file, `${JSON.stringify(sampleData())}\n`, { flag: 'wx' });
console.log(`src/storage/samples/${name}.json を書き出した`);
