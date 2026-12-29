/**
 * 大きく見せる牌の表: 絵柄を彫って絵の具を入れた面の絵を作る。
 * 絵柄は牌の画像（FluffyStuff、CC BY 4.0）から取り出す（tile-art.ts）。
 */
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  type MeshPhysicalMaterial,
  SRGBColorSpace,
} from 'three';
import { symbolPixels } from './tile-art';

/** 牌の面いっぱいに描かれた絵柄が縁の丸みにかからないよう、少し縮めて彫る */
const SYMBOL_SCALE = 0.87;

/** 明かりの下で白っぽくならないよう、赤と緑の絵の具を深い色にする（黒と青はそのまま） */
export function deepen(r: number, g: number, b: number): [number, number, number] {
  if (r > g + 40 && r > b + 40) return [r * 0.96, g * 0.3, b * 0.36];
  if (g > r + 30 && g > b + 30) return [r * 0.4, Math.min(255, g * 1.2), g * 0.42];
  return [r, g, b];
}

/**
 * 絵柄だけの画素（data、上の行が先）を、象牙色の地に重ねた色と、面の高さにする。
 * 返す配列は RGBA で下の行が先。アルファは高さ（255 が面、0 が彫った底）
 */
export function engravedPixels(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  ivory: readonly [number, number, number],
): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const o = ((h - 1 - y) * w + x) * 4;
      const a = data[i + 3]! / 255;
      const ink = deepen(data[i]!, data[i + 1]!, data[i + 2]!);
      for (let k = 0; k < 3; k++) out[o + k] = Math.round(ivory[k]! * (1 - a) + ink[k]! * a);
      out[o + 3] = Math.round(255 * (1 - a));
    }
  }
  return out;
}

/** 牌の画像から、幅 width px の彫った面の絵を作る。img が null なら無地（白） */
export function engravedFace(
  img: HTMLImageElement | null,
  ivory: readonly [number, number, number],
  width: number,
): DataTexture {
  const w = img ? width : 4;
  const h = img ? Math.round((width * 4) / 3) : 4;
  const px = img ? symbolPixels(img, w, h, SYMBOL_SCALE) : null;
  const tex = new DataTexture(
    engravedPixels(px?.data ?? new Uint8ClampedArray(w * h * 4), w, h, ivory),
    w,
    h,
  );
  tex.colorSpace = SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** engravedFace の絵を貼った材質に、高さから求めた彫りの傾きを付ける。shader は onBeforeCompile の引数 */
export function engrave(shader: Parameters<MeshPhysicalMaterial['onBeforeCompile']>[0]): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vAcross;\nvarying vec3 vUpward;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
vAcross = normalize( normalMatrix * vec3( 1.0, 0.0, 0.0 ) );
vUpward = normalize( normalMatrix * vec3( 0.0, 1.0, 0.0 ) );`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vAcross;\nvarying vec3 vUpward;')
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
vec2 step_ = 1.4 / vec2( textureSize( map, 0 ) );
float slopeX = texture2D( map, vMapUv + vec2( step_.x, 0.0 ), 1.0 ).a - texture2D( map, vMapUv - vec2( step_.x, 0.0 ), 1.0 ).a;
float slopeY = texture2D( map, vMapUv + vec2( 0.0, step_.y ), 1.0 ).a - texture2D( map, vMapUv - vec2( 0.0, step_.y ), 1.0 ).a;
normal = normalize( normal - 1.1 * ( slopeX * vAcross + slopeY * vUpward ) );`,
    )
    .replace(
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>
// 磨いてあるのは面だけ。彫りに入れた絵の具には艶を出さず、色を深く見せる
float polish = mix( 0.2, 1.0, texture2D( map, vMapUv ).a );
material.clearcoat *= polish;
material.specularF90 *= polish;`,
    )
    .replace(
      '#include <clearcoat_normal_fragment_maps>',
      `#include <clearcoat_normal_fragment_maps>
clearcoatNormal = normalize( mix( clearcoatNormal, normal, 0.8 ) );`,
    );
}
