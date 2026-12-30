/**
 * 立体の卓を WebGL（three.js、MIT）で描く。
 *
 * 卓は大きな明かり 1 つで照らす。牌は象牙色の表の層＋裏の色の層（gl/tile-geometry.ts）で、表には画像から取り出した絵柄を貼る。
 * 縁は漆、中央の台は黒い硝子で、部屋の明かり（gl/environment.ts）が映る。色と光の強さはデザインごと（theme/themes.ts）。
 * カメラは CSS の perspective と同じ位置に置くので、DOM に残した点数・発声（Board.svelte）と卓がずれない。
 * 描くのは盤面が変わったときと大きさが変わったときだけ（毎フレームは描かない）。
 */
import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CustomToneMapping,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineLoop,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { contactCanvas } from '../../gl/contact';
import { installToneCurve, studioEnvironment } from '../../gl/environment';
import { drawSymbol } from '../../gl/tile-art';
import { slabGeometry } from '../../gl/tile-geometry';
import { BACK_T, FRONT_T, SEAM_Z, TILE_H, TILE_T } from '../../gl/tile-size';
import { TILE_IMAGE_NAMES, tileImageUrl } from '../tile-images';
import { RIM_RATIO } from '../tilt';
import { slotAt, type StickSpec, type TileSpec } from './collect';
import { arcStrip, endOf, flatStrip, frameGeometry } from './frame-geometry';
import { castCanvas, feltCanvas, stickCanvas } from './table-art';
import { ivoryTint, symbolTint } from './tile-tint';
import { easeOut, type Motion } from '../board-motion';
import type { TablePalette } from '../../theme/themes';

const LOGICAL = 720;
const HALF = LOGICAL / 2;
const MAX_TILES = 200;
/** 卓の縁の幅、中央の台の一辺（論理座標） */
const RIM = Math.round(RIM_RATIO * LOGICAL);
const CONSOLE = 236;
/** 明かり: 左奥の上に置いた面の明かりを、少しずつ離した数個の光で近似する（影の縁が、離れるほど柔らかくなる） */
const KEY_AT = new Vector3(-560, 215, 700);
const KEY_RADIUS = 92;
/** 牌の足元の陰を、牌より外へ広げる幅（牌の幅に対する割合） */
const CONTACT = 0.36;
/** 中央の台の上面の高さと、リー棒置き場のくぼみの寸法 */
const CONSOLE_TOP = 1.5;
const SLOT_L = 104;
const SLOT_W = 13;
const SLOT_D = 3.5;
/** 点棒の寸法（論理座標） */
const STICK_L = 96;
const STICK_W = 10;
const STICK_T = 4;
const MAX_STICKS = 40;
/** モーションブラー: 動いている牌の少し前の位置に、薄い残像を重ねる（数と間隔 ms） */
const GHOSTS = 10;
const GHOST_STEP = 8;
const GHOST_ALPHA = 0.26;
const MAX_GHOSTS = 240;

/** 材質を半透明にし、インスタンスごとの濃さ（aOpacity）を掛ける（動く牌の残像と、足元の陰に使う） */
function perInstanceOpacity<T extends Material>(base: T): T {
  const m = base.clone() as T;
  m.transparent = true;
  m.depthWrite = false;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aOpacity;\nvarying float vOpacity;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpacity = aOpacity;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vOpacity;')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= vOpacity;\n#include <alphatest_fragment>');
  };
  m.customProgramCacheKey = () => 'per-instance-opacity';
  return m;
}

/** 濃さの属性を持つ InstancedMesh（形は geo の写し） */
function fadingMesh(geo: BufferGeometry, base: Material, max: number, order: number): InstancedMesh {
  const g = geo.clone();
  g.setAttribute('aOpacity', new InstancedBufferAttribute(new Float32Array(max), 1));
  const mesh = new InstancedMesh(g, perInstanceOpacity(base), max);
  mesh.count = 0;
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  return mesh;
}

function setFade(mesh: InstancedMesh, i: number, alpha: number): void {
  (mesh.geometry.getAttribute('aOpacity') as InstancedBufferAttribute).setX(i, alpha);
}

/** 動いている牌 1 枚（始めの位置・向き・大きさと、時刻） */
interface Anim {
  p: Vector3;
  q: Quaternion;
  s: Vector3;
  start: number;
  dur: number;
  blur: boolean;
  /** 途中で持ち上げる高さ（論理座標）と、始めだけ浮かせて下ろす高さ */
  arc: number;
  lift: number;
  /** 倒牌（回る動き）。位置があまり変わらなくても残像を出す */
  spin: boolean;
}

export interface Camera3D {
  /** 卓の一辺（傾ける前、CSS px） */
  size: number;
  /** 傾き（度）と、視点の距離（CSS px） */
  tiltDeg: number;
  perspective: number;
  /** canvas の中での卓の中心（CSS px） */
  cx: number;
  cy: number;
}

export interface TableScene {
  resize(width: number, height: number, dpr: number): void;
  /** slots: リー棒置き場を作る席の位置（0〜3）。motions: この盤面で始める牌の動き */
  update(
    tiles: TileSpec[],
    sticks: StickSpec[],
    slots: number[],
    cam: Camera3D,
    motions?: readonly Motion[],
  ): void;
  dispose(): void;
}

export function createTableScene(
  canvas: HTMLCanvasElement,
  colors: TablePalette,
  onReady: () => void,
): TableScene {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  installToneCurve();
  renderer.toneMapping = CustomToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  /** 前回描いた盤面と視点（同じなら描き直さない） */
  let lastKey = '';
  const camera = new PerspectiveCamera(30, 1, 10, 20000);
  /** 卓（論理座標 720 を 1 単位 = 1px に縮める）。原点は卓の中心、z が卓の上向き */
  const table = new Group();
  scene.add(table);
  /** 片付けるときに dispose するもの（画像・形・材質） */
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => (owned.push(x), x);
  const picture = (cv: HTMLCanvasElement): CanvasTexture => {
    const tex = own(new CanvasTexture(cv));
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  };

  // 映り込み: 左奥の面の明かりと、右の細い明かり。真上は暗くして、寝かせた牌の面が白く飛ばないようにする
  const lamp = colors.lamp;
  const room = own(
    studioEnvironment(renderer, colors.room, [
      { size: [8, 5], at: [-8, 5, 7], color: lamp, power: 9 },
      { size: [12, 3], at: [-9, 11, 2], color: lamp, power: colors.sheen },
      { size: [1.6, 12], at: [11, 2, 3], color: '#ffffff', power: 3.2 },
      { size: [16, 5], at: [0, -7, 9], color: lamp, power: 0.6 },
    ]),
  );
  scene.environment = room;
  scene.environmentIntensity = colors.env;

  // 光: 部屋の明るさ＋面の明かり（影を落とす）
  scene.add(new AmbientLight(0xffffff, colors.fill * Math.PI));
  const across = new Vector3(0, 1, 0).cross(KEY_AT).normalize();
  const along = KEY_AT.clone().normalize().cross(across);
  const keys: DirectionalLight[] = [];
  /** 面の明かりを count 個の光に分ける（画面の大きさで数を変える） */
  function setKeys(count: number, map: number): void {
    if (keys.length === count && keys[0]?.shadow.mapSize.x === map) return;
    for (const l of keys) {
      table.remove(l, l.target);
      l.dispose();
    }
    keys.length = 0;
    for (let i = 0; i < count; i++) {
      const l = new DirectionalLight(new Color(lamp), (colors.key * Math.PI) / count);
      const a = ((i + 0.5) / count) * Math.PI * 2;
      l.position
        .copy(KEY_AT)
        .addScaledVector(across, Math.cos(a) * KEY_RADIUS)
        .addScaledVector(along, Math.sin(a) * KEY_RADIUS);
      l.castShadow = true;
      l.shadow.mapSize.set(map, map);
      const c = l.shadow.camera;
      c.left = c.bottom = -HALF - RIM - 24;
      c.right = c.top = HALF + RIM + 24;
      c.near = 200;
      c.far = 1500;
      l.shadow.bias = -0.0012;
      l.shadow.normalBias = 0.5;
      l.shadow.radius = 1.6;
      keys.push(l);
      table.add(l, l.target);
    }
  }
  setKeys(4, 1024);

  // 羅紗。明かりの当たる所と、縁や台のきわの陰は絵に描いてある
  const felt = new Mesh(
    own(new PlaneGeometry(LOGICAL + 2, LOGICAL + 2)),
    own(new MeshLambertMaterial({ map: picture(feltCanvas(colors, HALF, CONSOLE / 2)) })),
  );
  felt.receiveShadow = true;
  table.add(felt);

  // 縁: 漆の額縁。内へ少し傾けた上面に、細い線を 1 本埋める。下は胴で、間に細い溝を入れる
  const lacquer = own(
    new MeshPhysicalMaterial({
      color: new Color(colors.rim),
      roughness: colors.rimRoughness,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      envMap: room,
      envMapIntensity: colors.gloss,
    }),
  );
  const inlay = own(
    new MeshStandardMaterial({
      color: new Color(colors.inlay),
      roughness: 0.4,
      metalness: colors.inlayMetal,
      // 細い線なので、暗い部屋が映っても沈まないように少しだけ自分で光らせる
      emissive: new Color(colors.inlay),
      emissiveIntensity: colors.inlayMetal * 0.22,
      envMap: room,
      envMapIntensity: colors.gloss * 1.6,
    }),
  );
  const bodyMat = own(new MeshStandardMaterial({ color: new Color(colors.body), roughness: 0.5 }));
  // 内の縁は丸め、外の角は丸めてから斜めに落とす。横の縁の外の角を最後まで丸めると、
  // 真横から見る所に暗い部屋の映り込みが点線になって出る
  const lip = arcStrip(0, 2.4, 5.6, 2.4, 180, 96);
  const shoulder = arcStrip(0, RIM - 4.5, 6.7, 4.5, 90, 45);
  const rim = new Mesh(
    own(
      frameGeometry(HALF, [
        ...flatStrip(0, [
          [0, -1],
          [0, 5.6],
        ]),
        lip,
        ...flatStrip(0, [endOf(lip), [6.4, 8.7]]),
        ...flatStrip(1, [
          [6.4, 8.7],
          [6.6, 9.1],
          [7.7, 9.3],
          [7.9, 8.95],
        ]),
        ...flatStrip(0, [
          [7.9, 8.95],
          [RIM - 4.5, 11.2],
        ]),
        shoulder,
        ...flatStrip(0, [
          endOf(shoulder),
          [RIM, 11.2 - 2 * (4.5 - 4.5 * Math.SQRT1_2)],
          [RIM, -8],
          [RIM - 1.6, -9],
        ]),
        ...flatStrip(2, [
          [RIM - 1.6, -9],
          [RIM - 1.6, -11],
          [RIM, -12],
          [RIM, -38],
        ]),
        arcStrip(2, RIM - 3, -38, 3, 0, -90, 3),
      ]),
    ),
    [lacquer, inlay, bodyMat],
  );
  rim.castShadow = true;
  rim.receiveShadow = true;
  table.add(rim);
  // 卓が背景に落とす影（光は左奥から来るので、右の手前へずらす）
  if (colors.shadow) {
    const inner = LOGICAL + 2 * RIM;
    const outer = inner + 320;
    const cast = new Mesh(
      own(new PlaneGeometry(outer, outer)),
      own(
        new MeshBasicMaterial({
          map: picture(castCanvas(outer, inner, 90)),
          color: 0x0d1113,
          transparent: true,
          opacity: colors.shadow,
          depthWrite: false,
          toneMapped: false,
        }),
      ),
    );
    cast.position.set(14, -8, -41);
    cast.renderOrder = -10;
    table.add(cast);
  }

  // 中央の台: 黒い硝子の板。縁に沿って細い線を埋める（点数・局は DOM でこの上に重ねる）
  const consoleTop = new Mesh(
    own(new RoundedBoxGeometry(CONSOLE, CONSOLE, 6, 2, 1.2)),
    own(
      new MeshPhysicalMaterial({
        color: new Color(colors.console),
        roughness: 0.6,
        specularIntensity: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMap: room,
        envMapIntensity: colors.gloss * 0.8,
      }),
    ),
  );
  consoleTop.position.z = CONSOLE_TOP - 3;
  consoleTop.receiveShadow = true;
  consoleTop.renderOrder = -2;
  table.add(consoleTop);
  // リー棒置き場: 台の上面に掘ったくぼみ。箱の内側の面（BackSide）だけを、台の上面より奥でも見えるように描く
  // （凸な箱の内側の面は画面上で重ならないので、奥行きの判定なしで正しく描ける）
  const slotGeo = own(new BoxGeometry(SLOT_L, SLOT_W, SLOT_D));
  const slotMat = own(
    new MeshLambertMaterial({
      color: new Color('#020304'),
      side: BackSide,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const slotMeshes = [0, 1, 2, 3].map((pos) => {
    const m = new Mesh(slotGeo, slotMat);
    const at = slotAt(pos);
    m.position.set(at.x - LOGICAL / 2, -(at.y - LOGICAL / 2), CONSOLE_TOP - SLOT_D / 2);
    m.rotation.z = (-at.rot * Math.PI) / 180;
    m.renderOrder = -1;
    m.visible = false;
    table.add(m);
    return m;
  });
  const consoleLine = new Mesh(
    own(
      frameGeometry(
        CONSOLE / 2 - 5.4,
        flatStrip(0, [
          [0, CONSOLE_TOP + 0.08],
          [0.75, CONSOLE_TOP + 0.08],
        ]),
      ),
    ),
    inlay,
  );
  consoleLine.receiveShadow = true;
  table.add(consoleLine);

  // 点棒（千点棒・百点棒）: 白い棒に、点を描いた板を上に貼る
  const stickGeo = own(new RoundedBoxGeometry(STICK_L, STICK_W, STICK_T, 2, 1.3));
  const stickMat = own(
    new MeshPhysicalMaterial({
      color: new Color('#f2f0eb'),
      roughness: 0.35,
      clearcoat: 0.6,
      clearcoatRoughness: 0.12,
    }),
  );
  const stickMesh = new InstancedMesh(stickGeo, stickMat, MAX_STICKS * 2);
  stickMesh.castShadow = true;
  stickMesh.receiveShadow = true;
  stickMesh.count = 0;
  table.add(stickMesh);
  const stickFaceGeo = own(new PlaneGeometry(STICK_L * 0.96, STICK_W * 0.86));
  const stickFaces = new Map<StickSpec['kind'], InstancedMesh>();
  for (const kind of ['k1000', 'k100'] as const) {
    const mesh = new InstancedMesh(
      stickFaceGeo,
      own(
        new MeshStandardMaterial({
          map: picture(stickCanvas(kind)),
          transparent: true,
          depthWrite: false,
          roughness: 0.35,
        }),
      ),
      MAX_STICKS,
    );
    mesh.count = 0;
    stickFaces.set(kind, mesh);
    table.add(mesh);
  }

  // 牌の 2 層（全部の牌で 1 つずつの InstancedMesh）。上に薄い透明の層を重ねて、縁に明かりを映す
  const backGeo = own(slabGeometry({ t: BACK_T, dir: -1 }));
  const frontGeo = own(slabGeometry({ t: FRONT_T, dir: 1 }));
  const glazed = (color: string) =>
    own(
      new MeshPhysicalMaterial({
        color: new Color(color),
        roughness: 0.5,
        specularIntensity: 0.35,
        clearcoat: 0.55,
        clearcoatRoughness: 0.16,
      }),
    );
  const backMat = glazed(colors.tileBack);
  const frontMat = glazed('#f6f1e8');
  const backMesh = new InstancedMesh(backGeo, backMat, MAX_TILES);
  const frontMesh = new InstancedMesh(frontGeo, frontMat, MAX_TILES);
  for (const m of [backMesh, frontMesh]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.count = 0;
    table.add(m);
  }

  // 牌の足元の陰: 羅紗に接する牌の下に、ぼかした暗い板を敷く
  const contactMesh = fadingMesh(
    own(new PlaneGeometry(1 + 2 * CONTACT, TILE_H + 2 * CONTACT)),
    own(
      new MeshBasicMaterial({
        map: picture(contactCanvas(CONTACT, TILE_H)),
        color: 0x000000,
        toneMapped: false,
      }),
    ),
    MAX_TILES,
    -3,
  );
  table.add(contactMesh);

  // 表の絵柄: 画像ごとに 1 つの InstancedMesh（絵柄だけを、牌の面のすぐ上の板に貼る）。
  // 画像の字は上下の端まで届くので、角の丸みにかからないよう少し縮める
  const faceGeo = own(new PlaneGeometry(0.93, TILE_H * 0.93));
  let pending = 0;
  const faces = new Map<string, InstancedMesh>();
  for (const name of TILE_IMAGE_NAMES) {
    pending++;
    // SVG は大きさを持たないことがあり、そのままでは貼れないので、決まった大きさの canvas に描いてから使う
    const pic = document.createElement('canvas');
    pic.width = 240;
    pic.height = 320;
    const tex = picture(pic);
    const img = new Image();
    img.decoding = 'async';
    const settle = () => {
      pending--;
      if (pending === 0) {
        lastKey = '';
        onReady();
      }
    };
    img.onload = () => {
      drawSymbol(pic, img);
      tex.needsUpdate = true;
      settle();
    };
    img.onerror = settle;
    img.src = tileImageUrl(name);
    const mat = own(
      new MeshPhysicalMaterial({
        map: tex,
        roughness: 0.5,
        specularIntensity: 0.35,
        clearcoat: 0.55,
        clearcoatRoughness: 0.16,
        transparent: true,
        depthWrite: false,
      }),
    );
    const mesh = new InstancedMesh(faceGeo, mat, 8);
    mesh.count = 0;
    mesh.receiveShadow = true;
    faces.set(name, mesh);
    table.add(mesh);
  }

  // モーションブラーの残像（裏の層・表の層・絵柄）
  const ghostBack = fadingMesh(backGeo, backMat, MAX_GHOSTS, 1);
  const ghostFront = fadingMesh(frontGeo, frontMat, MAX_GHOSTS, 1);
  table.add(ghostBack, ghostFront);
  const ghostFaces = new Map<string, InstancedMesh>();
  for (const [name, mesh] of faces) {
    const g = fadingMesh(faceGeo, mesh.material as Material, 64, 2);
    ghostFaces.set(name, g);
    table.add(g);
  }

  // 直前の打牌を囲む白い線
  const lastMark = new LineLoop(
    new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute([-0.56, -0.72, 0, 0.56, -0.72, 0, 0.56, 0.72, 0, -0.56, 0.72, 0], 3),
    ),
    new LineBasicMaterial({ color: 0xffffff, side: DoubleSide }),
  );
  lastMark.visible = false;
  table.add(lastMark);

  const m4 = new Matrix4();
  const part = new Matrix4();
  const q = new Quaternion();
  const v = new Vector3();
  const one = new Vector3(1, 1, 1);

  /** 牌 1 枚の向き（局所座標: x が幅、y が上辺の向き、z が表の向き）と中心 */
  function tileMatrix(t: TileSpec, out: Matrix4): void {
    // 卓の論理座標（y 下向き）から three の座標（y 上向き、原点は中心）へ
    const x = t.x - LOGICAL / 2;
    const y = -(t.y - LOGICAL / 2);
    const a = (-t.rot * Math.PI) / 180;
    const xa = new Vector3(Math.cos(a), Math.sin(a), 0);
    const ya = new Vector3(-Math.sin(a), Math.cos(a), 0);
    const za = new Vector3(0, 0, 1);
    const w = t.w;
    if (t.standing) {
      // 外側の辺の上に立てる。表は席の主のほうを向き、裏が卓の中央を向く
      const outward = ya.clone().negate();
      const up = za;
      const xs = new Vector3().crossVectors(up, outward);
      out.makeBasis(xs, up, outward);
      const base = new Vector3(x, y, 0).addScaledVector(outward, (TILE_H * w) / 2 - (TILE_T * w) / 2);
      out.setPosition(base.x, base.y, (TILE_H * w) / 2);
    } else {
      if (t.down) out.makeBasis(xa.negate(), ya, za.negate());
      else out.makeBasis(xa, ya, za);
      out.setPosition(x, y, (TILE_T * w) / 2 + (t.upper ? TILE_T * w : 0));
    }
    out.scale(v.set(w, w, w));
  }

  const anims = new Map<string, Anim>();
  /** 最後に描いた、動いている牌の行列（動きの途中で次の動きが来たら、そこから続ける） */
  const shown = new Map<string, Matrix4>();
  const pT = new Vector3();
  const qT = new Quaternion();
  const sT = new Vector3();
  const pA = new Vector3();

  /** 卓から消える牌（自分が取った嶺上牌）: 持ち上げながら薄くする */
  let exits: { spec: TileSpec; start: number; dur: number }[] = [];

  const qFace = new Quaternion();
  const xAxis = new Vector3(1, 0, 0);
  const zAxis = new Vector3(0, 0, 1);

  function startMotions(motions: readonly Motion[], now: number, tiltDeg: number): void {
    // 画面に正対する向き（卓の傾きの分だけ手前へ起こす）。自分の手牌（HTML）の牌と同じ見た目から動き始める
    qFace.setFromAxisAngle(xAxis, (tiltDeg * Math.PI) / 180);
    for (const mo of motions) {
      if (mo.duration <= 0) continue;
      if (mo.kind === 'exit') {
        exits.push({ spec: mo.from, start: now + mo.delay, dur: mo.duration });
        continue;
      }
      const mat = new Matrix4();
      const live = anims.has(mo.key) ? shown.get(mo.key) : undefined;
      if (live) mat.copy(live);
      else tileMatrix(mo.from, mat);
      const a: Anim = {
        p: new Vector3(),
        q: new Quaternion(),
        s: new Vector3(),
        start: now + mo.delay,
        dur: mo.duration,
        blur: mo.blur,
        arc: 0,
        lift: 0,
        spin: mo.kind === 'reveal',
      };
      mat.decompose(a.p, a.q, a.s);
      const w = mo.from.w;
      // 自分の手牌（卓の手前の外）から来る牌は、卓の縁を越えるように浮かせて下ろす
      const fromMyHand = mo.from.zone === 'hand' && !mo.from.standing && !live;
      // 自分の倒牌: 手牌の平らな牌がそのまま立体の牌になり、卓の手前へ倒れ込む
      const myReveal = fromMyHand && mo.kind === 'reveal';
      if (myReveal) a.q.premultiply(qFace);
      if (mo.kind === 'draw') a.lift = 1.6 * w;
      else if (fromMyHand && !myReveal) a.lift = 1.2 * w;
      a.arc = myReveal
        ? 0.5 * w
        : mo.kind === 'reveal'
          ? 0.4 * w
          : mo.kind === 'draw'
            ? 0
            : mo.kind === 'flip'
              ? 0.7 * w
              : 0.5 * w;
      a.spin = mo.kind === 'reveal' || mo.kind === 'flip';
      anims.set(mo.key, a);
    }
  }

  /** 動きの途中の行列（e は 0〜1 の進み具合。out には動き終わりの行列を入れて渡す） */
  function between(a: Anim, e: number, out: Matrix4): void {
    out.decompose(pT, qT, sT);
    pA.copy(a.p).lerp(pT, e);
    pA.z += a.arc * Math.sin(Math.PI * e) + a.lift * (1 - e);
    q.copy(a.q).slerp(qT, e);
    v.copy(a.s).lerp(sT, e);
    out.compose(pA, q, v);
  }

  function placeSticks(sticks: StickSpec[]): void {
    const counts = { k1000: 0, k100: 0 };
    let n = 0;
    for (const st of sticks) {
      const face = stickFaces.get(st.kind);
      if (!face || counts[st.kind] >= MAX_STICKS) continue;
      const z = st.inSlot ? CONSOLE_TOP - SLOT_D + STICK_T / 2 : STICK_T / 2 + st.level * STICK_T;
      q.setFromAxisAngle(v.set(0, 0, 1), (-st.rot * Math.PI) / 180);
      m4.compose(v.set(st.x - LOGICAL / 2, -(st.y - LOGICAL / 2), z), q, one);
      stickMesh.setMatrixAt(n++, m4);
      part.compose(v.set(0, 0, STICK_T / 2 + 0.05), q.identity(), one);
      face.setMatrixAt(counts[st.kind]++, part.premultiply(m4));
    }
    stickMesh.count = n;
    stickMesh.instanceMatrix.needsUpdate = true;
    stickMesh.computeBoundingSphere();
    for (const [kind, face] of stickFaces) {
      face.count = counts[kind];
      face.instanceMatrix.needsUpdate = true;
      face.computeBoundingSphere();
    }
  }

  let lastCam: Camera3D | null = null;
  let viewW = 1;
  let viewH = 1;

  function applyCamera(cam: Camera3D): void {
    const s = cam.size / LOGICAL;
    table.scale.set(s, s, s);
    table.rotation.set((-cam.tiltDeg * Math.PI) / 180, 0, 0);
    const p = cam.perspective;
    camera.position.set(0, 0, p);
    camera.lookAt(0, 0, 0);
    camera.near = p * 0.1;
    camera.far = p * 4;
    // 卓の中心を視点の正面にする（canvas の中心からずれている分だけ、大きな画面の一部として描く）
    const dx = cam.cx - viewW / 2;
    const dy = cam.cy - viewH / 2;
    const fullW = viewW + 2 * Math.abs(dx);
    const fullH = viewH + 2 * Math.abs(dy);
    camera.fov = (2 * Math.atan(fullH / 2 / p) * 180) / Math.PI;
    camera.aspect = fullW / fullH;
    camera.setViewOffset(fullW, fullH, Math.abs(dx) - dx, Math.abs(dy) - dy, viewW, viewH);
    camera.updateProjectionMatrix();
  }

  let lastTiles: TileSpec[] = [];
  let lastSticks: StickSpec[] = [];
  let lastSlots: number[] = [];
  let raf = 0;
  function update(
    tiles: TileSpec[],
    sticks: StickSpec[],
    slots: number[],
    cam: Camera3D,
    force = false,
    motions: readonly Motion[] = [],
  ): void {
    // 盤面も視点も変わっていなければ描き直さない（AI の手番ごとに呼ばれるため）
    const key = JSON.stringify([cam, viewW, viewH, tiles, sticks, slots]);
    if (!force && key === lastKey && motions.length === 0) return;
    lastKey = key;
    startMotions(motions, performance.now(), cam.tiltDeg);
    lastTiles = tiles;
    lastSticks = sticks;
    lastSlots = slots;
    slotMeshes.forEach((m, pos) => (m.visible = slots.includes(pos)));
    placeSticks(sticks);
    lastCam = cam;
    applyCamera(cam);
    frame();
  }

  const pC = new Vector3();
  /** 牌の足元の陰を置く。m は今の牌の行列。牌が浮いている間は薄くする */
  function placeContact(t: TileSpec, m: Matrix4, i: number): number {
    pC.setFromMatrixPosition(m);
    const w = t.w;
    const lift = pC.z - (t.standing ? TILE_H * w : TILE_T * w) / 2;
    const alpha = colors.contact * Math.max(0, 1 - lift / (0.7 * w));
    if (alpha <= 0 || Math.abs(pC.x) > HALF || Math.abs(pC.y) > HALF) return i;
    // 立てた牌の足元は、奥行きが牌の厚みになる
    q.setFromAxisAngle(zAxis, (-t.rot * Math.PI) / 180);
    part.compose(pC.setZ(0.25), q, v.set(w, t.standing ? (w * TILE_T) / TILE_H : w, 1));
    contactMesh.setMatrixAt(i, part);
    setFade(contactMesh, i, alpha);
    return i + 1;
  }

  /** 牌を置いて描く。動いている牌があれば、次の画面の更新でもう一度描く */
  function frame(): void {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    const now = performance.now();
    const tiles = lastTiles;
    const keys = new Set<string>();
    const counts = new Map<string, number>();
    for (const f of faces.values()) f.count = 0;
    let n = 0;
    let ghosts = 0;
    let contacts = 0;
    const ghostCounts = new Map<string, number>();
    let moving = false;
    lastMark.visible = false;
    const addGhost = (t: TileSpec, mat: Matrix4, alpha: number) => {
      if (ghosts >= MAX_GHOSTS) return;
      part.makeTranslation(0, 0, SEAM_Z);
      ghostBack.setMatrixAt(ghosts, part.premultiply(mat));
      part.makeTranslation(0, 0, SEAM_Z);
      ghostFront.setMatrixAt(ghosts, part.premultiply(mat));
      setFade(ghostBack, ghosts, alpha);
      setFade(ghostFront, ghosts, alpha);
      ghostFront.setColorAt(ghosts, ivoryTint(t));
      ghosts++;
      if (t.down || t.face === 'back') return;
      const gm = ghostFaces.get(t.face);
      const i = ghostCounts.get(t.face) ?? 0;
      if (!gm || i >= gm.instanceMatrix.count) return;
      part.makeTranslation(0, 0, TILE_T / 2 + 0.004);
      gm.setMatrixAt(i, part.premultiply(mat));
      setFade(gm, i, alpha);
      gm.setColorAt(i, symbolTint(t));
      ghostCounts.set(t.face, i + 1);
    };
    const gm4 = new Matrix4();
    const cur = new Vector3();
    const gp = new Vector3();
    exits = exits.filter((x) => now < x.start + x.dur);
    for (const x of exits) {
      const e = easeOut((now - x.start) / x.dur);
      tileMatrix(x.spec, gm4);
      gm4.premultiply(part.makeTranslation(0, 0, 1.6 * x.spec.w * e));
      addGhost(x.spec, gm4, 0.95 * (1 - e));
      moving = true;
    }
    for (const t of tiles) {
      if (n >= MAX_TILES) break;
      tileMatrix(t, m4);
      const a = t.key ? anims.get(t.key) : undefined;
      if (a && t.key) {
        keys.add(t.key);
        const p = (now - a.start) / a.dur;
        if (p >= 1) {
          anims.delete(t.key);
          shown.delete(t.key);
        } else {
          moving = true;
          const target = m4.clone();
          between(a, easeOut(p), m4);
          shown.set(t.key, m4.clone());
          // 残像: 少し前の時刻の位置。動きが小さいところ（止まりぎわ）では重ねない
          if (a.blur && p > 0) {
            cur.setFromMatrixPosition(m4);
            for (let k = 1; k <= GHOSTS; k++) {
              const pk = (now - k * GHOST_STEP - a.start) / a.dur;
              if (pk < 0) break;
              gm4.copy(target);
              between(a, easeOut(pk), gm4);
              gp.setFromMatrixPosition(gm4);
              if (!a.spin && gp.distanceTo(cur) < 0.12 * t.w) continue;
              addGhost(t, gm4, GHOST_ALPHA * (1 - k / (GHOSTS + 1)) * (1 - p));
            }
          }
        }
      }
      // 裏の層は局所 z の下側、表の層は上側
      part.makeTranslation(0, 0, SEAM_Z);
      backMesh.setMatrixAt(n, part.premultiply(m4));
      part.makeTranslation(0, 0, SEAM_Z);
      frontMesh.setMatrixAt(n, part.premultiply(m4));
      frontMesh.setColorAt(n, ivoryTint(t));
      n++;
      if (!t.upper) contacts = placeContact(t, m4, contacts);
      if (t.down || t.face === 'back') continue;
      const mesh = faces.get(t.face);
      if (!mesh) continue;
      const i = counts.get(t.face) ?? 0;
      if (i >= mesh.instanceMatrix.count) continue;
      part.makeTranslation(0, 0, TILE_T / 2 + 0.004);
      mesh.setMatrixAt(i, part.premultiply(m4));
      mesh.setColorAt(i, symbolTint(t));
      counts.set(t.face, i + 1);
      if (t.last) {
        part.makeTranslation(0, 0, TILE_T / 2 + 0.01);
        lastMark.matrix.copy(part.premultiply(m4));
        lastMark.matrixAutoUpdate = false;
        lastMark.visible = true;
      }
    }
    // 盤面から消えた牌の動きは捨てる
    for (const k of anims.keys()) {
      if (!keys.has(k)) {
        anims.delete(k);
        shown.delete(k);
      }
    }
    contactMesh.count = contacts;
    contactMesh.instanceMatrix.needsUpdate = true;
    contactMesh.geometry.getAttribute('aOpacity').needsUpdate = true;
    ghostBack.count = ghosts;
    ghostFront.count = ghosts;
    for (const g of [ghostBack, ghostFront]) {
      g.visible = ghosts > 0;
      g.instanceMatrix.needsUpdate = true;
      if (g.instanceColor) g.instanceColor.needsUpdate = true;
      g.geometry.getAttribute('aOpacity').needsUpdate = true;
    }
    for (const [name, g] of ghostFaces) {
      g.count = ghostCounts.get(name) ?? 0;
      g.visible = g.count > 0;
      g.instanceMatrix.needsUpdate = true;
      if (g.instanceColor) g.instanceColor.needsUpdate = true;
      g.geometry.getAttribute('aOpacity').needsUpdate = true;
    }
    backMesh.count = n;
    frontMesh.count = n;
    backMesh.instanceMatrix.needsUpdate = true;
    frontMesh.instanceMatrix.needsUpdate = true;
    if (frontMesh.instanceColor) frontMesh.instanceColor.needsUpdate = true;
    for (const [name, mesh] of faces) {
      mesh.count = counts.get(name) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    backMesh.computeBoundingSphere();
    frontMesh.computeBoundingSphere();
    for (const mesh of faces.values()) mesh.computeBoundingSphere();
    renderer.render(scene, camera);
    // 動きの待ち（delay）の間の牌も、動き終わるまで描き続ける
    if (moving || anims.size > 0) raf = requestAnimationFrame(frame);
  }

  return {
    resize(width, height, dpr) {
      viewW = Math.max(1, width);
      viewH = Math.max(1, height);
      renderer.setPixelRatio(Math.min(dpr, 2));
      renderer.setSize(viewW, viewH, false);
      // 小さな画面では光の数と影の解像度を下げて軽くする
      const small = Math.max(viewW, viewH) < 900;
      setKeys(small ? 3 : 5, small ? 1024 : 1536);
      if (lastCam) update(lastTiles, lastSticks, lastSlots, lastCam, true);
    },
    update: (tiles, sticks, slots, cam, motions) => update(tiles, sticks, slots, cam, false, motions),
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      for (const l of keys) l.dispose();
      for (const m of [contactMesh, ghostBack, ghostFront, ...ghostFaces.values()]) {
        m.geometry.dispose();
        (m.material as Material).dispose();
      }
      for (const x of owned) x.dispose();
      renderer.dispose();
    },
  };
}
