import { describe, expect, it } from 'vitest';
import { createRng } from '../rng';
import { countsOfKinds, formatKinds, parseKinds, asKind, type TileKind } from '../tile';
import { decompose, isAgari, isChiitoi, isKokushi } from './agari';
import { shanten, shantenChiitoi, shantenKokushi, shantenNormal } from './shanten';
import { waits } from './wait';

const c = (s: string) => countsOfKinds(parseKinds(s));

describe('和了形', () => {
  it('通常形', () => {
    expect(isAgari(c('123m456p789s11122z'))).toBe(true);
    expect(isAgari(c('123m456p789s11123z'))).toBe(false);
  });

  it('複数の分解を列挙する（111222333m は刻子3つと順子3つの2通り）', () => {
    const ds = decompose(c('111222333m456p77s'));
    expect(ds).toHaveLength(2);
  });

  it('七対子。同じ牌4枚は2対子と数えない', () => {
    expect(isChiitoi(c('1133557799m1122p'))).toBe(true);
    expect(isAgari(c('1133557799m1122p'))).toBe(true);
    expect(isChiitoi(c('1111m223344p5566s'))).toBe(false);
  });

  it('国士無双', () => {
    expect(isKokushi(c('19m19p19s12345677z'))).toBe(true);
    expect(isKokushi(c('19m19p19s1234566z'))).toBe(false);
  });

  it('副露数を考慮する', () => {
    expect(isAgari(c('123456p789s11z'), 1)).toBe(true);
    expect(isAgari(c('123456p789s11z'), 0)).toBe(false);
    expect(isAgari(c('11z'), 4)).toBe(true);
  });
});

describe('シャンテン数', () => {
  it('和了形は -1、テンパイは 0', () => {
    expect(shanten(c('123m456p789s11122z'))).toBe(-1);
    expect(shanten(c('123m456p789s1112z'))).toBe(0);
  });

  it('一向聴', () => {
    expect(shantenNormal(c('123m456p78s11223z'))).toBe(1);
  });

  it('七対子と国士の形', () => {
    expect(shantenChiitoi(c('1133557799m112p'))).toBe(0);
    // 1111m は1対子扱い。対子5・種類6 → 6-5+(7-6) = 2
    expect(shantenChiitoi(c('1111m223344p556s'))).toBe(2);
    expect(shantenKokushi(c('19m19p19s1234567z'))).toBe(0);
    expect(shanten(c('19m19p19s1234567z'))).toBe(0);
  });

  it('バラバラの手は通常形で最大 8 を超えない', () => {
    const s = shanten(c('147m258p369s1234z'));
    expect(s).toBeLessThanOrEqual(8);
    expect(s).toBeGreaterThanOrEqual(0);
  });

  it('副露時は残りの面子数で数える', () => {
    expect(shanten(c('123456p789s1z'), 1)).toBe(0);
    expect(shanten(c('1z'), 4)).toBe(0);
  });
});

describe('待ち', () => {
  const kinds = (s: string): TileKind[] => parseKinds(s);

  it('単騎・両面', () => {
    expect(waits(c('123m456p789s1112z'))).toEqual(kinds('2z'));
    expect(formatKinds(waits(c('23m456p789s11122z')))).toBe('14m');
  });

  it('国士無双13面待ち', () => {
    expect(formatKinds(waits(c('19m19p19s1234567z')))).toBe('19m19p19s1234567z');
  });

  it('純正九蓮宝燈の9面待ち', () => {
    expect(formatKinds(waits(c('1112345678999m')))).toBe('123456789m');
  });

  it('4枚使い切っている牌は待ちに含めない', () => {
    // 1111m の単騎待ち（1m を持ち切り）
    expect(waits(c('1111m234p567s789s'))).not.toContain(asKind(0));
  });
});

describe('ランダム手牌での整合性', () => {
  it('14枚: shanten = -1 ⇔ 和了形、13枚: 待ちがあれば shanten = 0', () => {
    const rng = createRng('hand-consistency');
    const pool = Array.from({ length: 136 }, (_, i) => asKind(i >> 2));
    for (let n = 0; n < 300; n++) {
      const tiles = rng.shuffle(pool).slice(0, 14);
      const c14 = countsOfKinds(tiles);
      expect(shanten(c14) === -1).toBe(isAgari(c14));
      const c13 = countsOfKinds(tiles.slice(0, 13));
      if (waits(c13).length > 0) expect(shanten(c13)).toBe(0);
    }
  });

  it('和了形の手から1枚抜くと、その牌が待ちに含まれる', () => {
    const rng = createRng('agari-roundtrip');
    let checked = 0;
    for (let n = 0; n < 2000 && checked < 100; n++) {
      // 4面子1雀頭をランダムに組み立てる
      const counts = new Array<number>(34).fill(0);
      let ok = true;
      const pair = rng.nextInt(34);
      counts[pair]! += 2;
      for (let m = 0; m < 4; m++) {
        if (rng.nextInt(2) === 0) {
          const k = rng.nextInt(34);
          counts[k]! += 3;
        } else {
          const suit = rng.nextInt(3);
          const start = suit * 9 + rng.nextInt(7);
          for (let d = 0; d < 3; d++) counts[start + d]!++;
        }
      }
      if (counts.some((x) => x > 4)) ok = false;
      if (!ok) continue;
      expect(isAgari(counts)).toBe(true);
      const removed = counts.findIndex((x) => x > 0);
      counts[removed]!--;
      if (counts[removed]! < 4) expect(waits(counts)).toContain(asKind(removed));
      checked++;
    }
    expect(checked).toBe(100);
  });
});
