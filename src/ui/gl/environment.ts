/**
 * 映り込みの環境: 暗い部屋に大きな面の明かりを置いた景色を、その場で描いて使う（画像は持たない）。
 * 牌の縁・漆の縁・箔の線は、この明かりが映ることで艶が出る。
 */
import {
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderChunk,
  type Texture,
  type WebGLRenderer,
} from 'three';

export interface Softbox {
  size: [w: number, h: number];
  at: [x: number, y: number, z: number];
  color: string;
  power: number;
}

/** 部屋の明るさ room と、面の明かり boxes から環境の画像を作る。返した画像は使う側で dispose する */
export function studioEnvironment(renderer: WebGLRenderer, room: number, boxes: readonly Softbox[]): Texture {
  const scene = new Scene();
  scene.background = new Color(room, room, room);
  const meshes = boxes.map((b) => {
    const mesh = new Mesh(
      new PlaneGeometry(...b.size),
      new MeshBasicMaterial({ color: new Color(b.color).multiplyScalar(b.power), side: DoubleSide }),
    );
    mesh.position.set(...b.at);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
    return mesh;
  });
  const pmrem = new PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  for (const m of meshes) {
    m.geometry.dispose();
    m.material.dispose();
  }
  return texture;
}

/**
 * 明るい所だけを圧縮する階調（three の CustomToneMapping として使う）。
 * 0.7 までは値を変えないので、CSS で塗った色と 3D の色がずれない。そこから上は白へなだらかに寄せる。
 */
const HIGHLIGHT_ONLY = /* glsl */ `vec3 CustomToneMapping( vec3 color ) {
	const float START = 0.7;
	color *= toneMappingExposure;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < START ) return color;
	float d = 1.0 - START;
	float to = 1.0 - d * d / ( peak + d - START );
	color *= to / peak;
	return mix( color, vec3( to ), 1.0 - 1.0 / ( 0.12 * ( peak - to ) + 1.0 ) );
}`;

/** CustomToneMapping の中身を差し替える（材質を作る前に 1 回呼ぶ） */
export function installToneCurve(): void {
  ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
    /vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/,
    HIGHLIGHT_ONLY,
  );
}
