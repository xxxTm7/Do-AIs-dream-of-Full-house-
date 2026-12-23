/**
 * 立体の卓を WebGL（three.js、MIT）で描く。
 *
 * 牌は角の丸い 2 層の箱（象牙色の表の層＋裏の色の層）。卓と裏の色はデザインごと（theme/themes.ts）で、表の絵柄は今の SVG を貼る。
 * カメラは CSS の perspective と同じ位置に置くので、DOM に残した点数・発声（Board.svelte）と卓がずれない。
 * 描くのは盤面が変わったときと大きさが変わったときだけ（毎フレームは描かない）。
 */
import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineLoop,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  CanvasTexture,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TILE_IMAGE_NAMES, tileImageUrl } from '../tile-images';
import { RIM_RATIO } from '../tilt';
import { slotAt, type StickSpec, type TileSpec } from './collect';
import { easeOut, type Motion } from '../board-motion';
import type { TablePalette } from '../../theme/themes';

const LOGICAL = 720;
/** 牌の寸法（幅 1 に対して）。高さ 4/3、厚み 0.78（裏の層 0.32＋表の層 0.46） */
const TILE_H = 4 / 3;
const BACK_T = 0.32;
const FRONT_T = 0.46;
const TILE_T = BACK_T + FRONT_T;
const MAX_TILES = 200;
/** 卓の縁の幅と高さ、中央の台の一辺（論理座標） */
const RIM = Math.round(RIM_RATIO * LOGICAL);
const RIM_H = 16;
const CONSOLE = 236;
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

/** 残像の材質: 元の材質を半透明にし、インスタンスごとの濃さ（aOpacity）を掛ける */
function ghostMaterial(base: MeshStandardMaterial): MeshStandardMaterial {
  const m = base.clone();
  m.transparent = true;
  m.depthWrite = false;
  m.alphaTest = base.map ? 0.01 : 0;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aOpacity;\nvarying float vOpacity;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpacity = aOpacity;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vOpacity;')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= vOpacity;\n#include <alphatest_fragment>');
  };
  m.customProgramCacheKey = () => 'tile-ghost';
  return m;
}

/** 残像の InstancedMesh（形は元の牌と同じで、濃さの属性を持つ） */
function ghostMesh(
  geo: BufferGeometry,
  base: MeshStandardMaterial,
  max: number,
  order: number,
): InstancedMesh {
  const g = geo.clone();
  g.setAttribute('aOpacity', new InstancedBufferAttribute(new Float32Array(max), 1));
  const mesh = new InstancedMesh(g, ghostMaterial(base), max);
  mesh.count = 0;
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  return mesh;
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

/** 羅紗: デザインの地の色に細かな毛羽のむらと、中央を少し明るく */
function feltCanvas(c: TablePalette): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 512;
  const g = cv.getContext('2d');
  if (!g) return cv;
  g.fillStyle = c.felt;
  g.fillRect(0, 0, 512, 512);
  // 決まった乱数で毛羽を描く（再描画のたびに模様が変わらないように）
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 26000; i++) {
    const v = rnd();
    g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.05 + rnd() * 0.07})` : `rgba(255,255,255,${0.02 + rnd() * 0.04})`;
    g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 1.5, 1);
  }
  const glow = g.createRadialGradient(256, 236, 40, 256, 256, 380);
  glow.addColorStop(0, `rgba(255,255,255,${c.glow})`);
  glow.addColorStop(1, `rgba(0,0,0,${c.edge})`);
  g.fillStyle = glow;
  g.fillRect(0, 0, 512, 512);
  return cv;
}

/** 卓が背景に落とす影: ぼかした四角。outer は画像の一辺、inner は卓の一辺（論理座標） */
function castCanvas(outer: number, inner: number, blur: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 512;
  const g = cv.getContext('2d');
  if (!g) return cv;
  const k = 512 / outer;
  // ctx.filter は Safari で使えないため、画面の外に描いた四角の影だけを画像の中に落とす
  g.shadowColor = '#000';
  g.shadowBlur = blur * k;
  g.shadowOffsetX = 1024;
  const at = ((outer - inner) / 2) * k;
  g.fillRect(at - 1024, at, inner * k, inner * k);
  return cv;
}

/** 点棒の上面の点: 千点棒は中央に赤い点、百点棒は両端に黒い点 4 つずつ */
function stickCanvas(kind: StickSpec['kind']): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 48;
  const g = cv.getContext('2d');
  if (!g) return cv;
  const dot = (x: number, y: number, r: number, color: string) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  };
  if (kind === 'k1000') {
    dot(256, 24, 15, '#c8202a');
  } else {
    for (const x of [70, 104, 408, 442]) for (const y of [14, 34]) dot(x, y, 7, '#16181c');
  }
  return cv;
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
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  /** 前回描いた盤面と視点（同じなら描き直さない） */
  let lastKey = '';
  const camera = new PerspectiveCamera(30, 1, 10, 20000);
  /** 卓（論理座標 720 を 1 単位 = 1px に縮める）。原点は卓の中心、z が卓の上向き */
  const table = new Group();
  scene.add(table);
  const textures: CanvasTexture[] = [];

  // 光: 全体を照らす光＋左奥の上からの光（影を落とす）
  scene.add(new AmbientLight(0xffffff, colors.ambient));
  const sun = new DirectionalLight(0xffffff, colors.sun);
  sun.position.set(-260, 320, 760);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -420;
  sun.shadow.camera.right = 420;
  sun.shadow.camera.top = 420;
  sun.shadow.camera.bottom = -420;
  sun.shadow.camera.near = 100;
  sun.shadow.camera.far = 2000;
  sun.shadow.bias = -0.0015;
  sun.shadow.normalBias = 0.6;
  table.add(sun);
  table.add(sun.target);

  // 卓: 羅紗の面、外側の縁（枠）、下の胴、中央の台（点数・局は DOM でこの上に重ねる）
  const feltTex = new CanvasTexture(feltCanvas(colors));
  feltTex.colorSpace = SRGBColorSpace;
  feltTex.anisotropy = 4;
  const felt = new Mesh(
    new PlaneGeometry(LOGICAL, LOGICAL),
    new MeshStandardMaterial({ map: feltTex, roughness: 1, metalness: 0 }),
  );
  felt.receiveShadow = true;
  table.add(felt);
  // 羅紗に落ちた影だけをもう一段濃くする（光を弱めると牌の側面まで暗くなるので、影の所だけに重ねる）
  const deepen = new Mesh(
    new PlaneGeometry(LOGICAL, LOGICAL),
    new ShadowMaterial({ color: 0x000000, opacity: colors.tileShadow, depthWrite: false }),
  );
  deepen.position.z = 0.1;
  deepen.receiveShadow = true;
  deepen.renderOrder = -3;
  table.add(deepen);
  const half = LOGICAL / 2;
  const rimMat = new MeshStandardMaterial({
    color: new Color(colors.rim),
    roughness: colors.rimRoughness,
    metalness: 0.15,
  });
  // 手前と奥の縁は角まで、左右の縁はその間（角で重ならないように）
  const rimGeo = new RoundedBoxGeometry(LOGICAL + 2 * RIM, RIM, RIM_H, 3, 3);
  const rimSideGeo = new RoundedBoxGeometry(LOGICAL + 2, RIM, RIM_H, 3, 3);
  for (let i = 0; i < 4; i++) {
    const rim = new Mesh(i % 2 === 0 ? rimGeo : rimSideGeo, rimMat);
    const a = (i * Math.PI) / 2;
    const d = half + RIM / 2;
    rim.position.set(Math.sin(a) * d, -Math.cos(a) * d, RIM_H / 2 - 5);
    rim.rotation.z = a;
    rim.castShadow = true;
    rim.receiveShadow = true;
    table.add(rim);
  }
  const body = new Mesh(
    new BoxGeometry(LOGICAL + 2 * RIM, LOGICAL + 2 * RIM, 40),
    new MeshStandardMaterial({ color: new Color(colors.body), roughness: 0.6 }),
  );
  body.position.z = -20.5;
  table.add(body);
  // 卓が背景に落とす影（光は左奥から来るので、右の手前へずらす）
  if (colors.shadow) {
    const inner = LOGICAL + 2 * RIM;
    const outer = inner + 320;
    const castTex = new CanvasTexture(castCanvas(outer, inner, 90));
    textures.push(castTex);
    const cast = new Mesh(
      new PlaneGeometry(outer, outer),
      new MeshBasicMaterial({
        map: castTex,
        color: 0x0d1113,
        transparent: true,
        opacity: colors.shadow,
        depthWrite: false,
      }),
    );
    cast.position.set(14, -6, -41);
    cast.renderOrder = -10;
    table.add(cast);
  }
  const consoleTop = new Mesh(
    new RoundedBoxGeometry(CONSOLE, CONSOLE, 6, 2, 2),
    new MeshStandardMaterial({ color: new Color(colors.console), roughness: 0.28, metalness: 0.2 }),
  );
  consoleTop.position.z = CONSOLE_TOP - 3;
  consoleTop.receiveShadow = true;
  consoleTop.renderOrder = -2;
  table.add(consoleTop);
  // リー棒置き場: 台の上面に掘ったくぼみ。箱の内側の面（BackSide）だけを、台の上面より奥でも見えるように描く
  // （凸な箱の内側の面は画面上で重ならないので、奥行きの判定なしで正しく描ける）
  const slotGeo = new BoxGeometry(SLOT_L, SLOT_W, SLOT_D);
  const slotMat = new MeshStandardMaterial({
    color: new Color('#04060b'),
    roughness: 0.7,
    side: BackSide,
    depthTest: false,
    depthWrite: false,
  });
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
  const c = CONSOLE / 2 - 5;
  const consoleLine = new LineLoop(
    new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute(
        [
          -c,
          -c,
          CONSOLE_TOP + 0.1,
          c,
          -c,
          CONSOLE_TOP + 0.1,
          c,
          c,
          CONSOLE_TOP + 0.1,
          -c,
          c,
          CONSOLE_TOP + 0.1,
        ],
        3,
      ),
    ),
    new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14 }),
  );
  table.add(consoleLine);

  // 点棒（千点棒・百点棒）: 白い棒に、点を描いた板を上に貼る
  const stickGeo = new RoundedBoxGeometry(STICK_L, STICK_W, STICK_T, 2, 1.3);
  const stickMat = new MeshStandardMaterial({ color: new Color('#f2f0eb'), roughness: 0.3 });
  const stickMesh = new InstancedMesh(stickGeo, stickMat, MAX_STICKS * 2);
  stickMesh.castShadow = true;
  stickMesh.receiveShadow = true;
  stickMesh.count = 0;
  table.add(stickMesh);
  const stickFaceGeo = new PlaneGeometry(STICK_L * 0.96, STICK_W * 0.86);
  const stickFaces = new Map<StickSpec['kind'], InstancedMesh>();
  for (const kind of ['k1000', 'k100'] as const) {
    const tex = new CanvasTexture(stickCanvas(kind));
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    textures.push(tex);
    const mesh = new InstancedMesh(
      stickFaceGeo,
      new MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.3 }),
      MAX_STICKS,
    );
    mesh.count = 0;
    stickFaces.set(kind, mesh);
    table.add(mesh);
  }

  // 牌の 2 層（全部の牌で 1 つずつの InstancedMesh）
  const backGeo = new RoundedBoxGeometry(1, TILE_H, BACK_T, 3, 0.12);
  const frontGeo = new RoundedBoxGeometry(1, TILE_H, FRONT_T, 3, 0.12);
  const backMat = new MeshStandardMaterial({
    color: new Color(colors.tileBack),
    roughness: 0.38,
    metalness: 0.02,
  });
  const frontMat = new MeshStandardMaterial({ color: new Color('#f4efe6'), roughness: 0.42 });
  const backMesh = new InstancedMesh(backGeo, backMat, MAX_TILES);
  const frontMesh = new InstancedMesh(frontGeo, frontMat, MAX_TILES);
  for (const m of [backMesh, frontMesh]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.count = 0;
    table.add(m);
  }

  // 表の絵柄: 画像ごとに 1 つの InstancedMesh（板に SVG を貼る）
  const faceGeo = new PlaneGeometry(0.98, TILE_H * 0.98);
  let pending = 0;
  const faces = new Map<string, InstancedMesh>();
  for (const name of TILE_IMAGE_NAMES) {
    pending++;
    // SVG は大きさを持たないことがあり、そのままでは貼れないので、決まった大きさの canvas に描いてから使う
    const pic = document.createElement('canvas');
    pic.width = 240;
    pic.height = 320;
    const tex = new CanvasTexture(pic);
    const img = new Image();
    img.decoding = 'async';
    img.onload = img.onerror = () => {
      pic.getContext('2d')?.drawImage(img, 0, 0, pic.width, pic.height);
      tex.needsUpdate = true;
      pending--;
      if (pending === 0) {
        lastKey = '';
        onReady();
      }
    };
    img.src = tileImageUrl(name);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    textures.push(tex);
    const mat = new MeshStandardMaterial({ map: tex, roughness: 0.42, transparent: true, alphaTest: 0.4 });
    const mesh = new InstancedMesh(faceGeo, mat, 8);
    mesh.count = 0;
    mesh.receiveShadow = true;
    faces.set(name, mesh);
    table.add(mesh);
  }

  // モーションブラーの残像（裏の層・表の層・絵柄）
  const ghostBack = ghostMesh(backGeo, backMat, MAX_GHOSTS, 1);
  const ghostFront = ghostMesh(frontGeo, frontMat, MAX_GHOSTS, 1);
  table.add(ghostBack, ghostFront);
  const ghostFaces = new Map<string, InstancedMesh>();
  for (const [name, mesh] of faces) {
    const g = ghostMesh(faceGeo, mesh.material as MeshStandardMaterial, 64, 2);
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
  const tmpColor = new Color();
  const DIM = new Color(0.66, 0.66, 0.7);
  const DORA = new Color(1.06, 0.96, 0.74);
  const WHITE = new Color(1, 1, 1);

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
    const ghostCounts = new Map<string, number>();
    let moving = false;
    lastMark.visible = false;
    const addGhost = (t: TileSpec, mat: Matrix4, alpha: number) => {
      if (ghosts >= MAX_GHOSTS) return;
      part.compose(v.set(0, 0, -TILE_T / 2 + BACK_T / 2), q.identity(), one);
      ghostBack.setMatrixAt(ghosts, part.premultiply(mat));
      part.compose(v.set(0, 0, TILE_T / 2 - FRONT_T / 2), q.identity(), one);
      ghostFront.setMatrixAt(ghosts, part.premultiply(mat));
      (ghostBack.geometry.getAttribute('aOpacity') as InstancedBufferAttribute).setX(ghosts, alpha);
      (ghostFront.geometry.getAttribute('aOpacity') as InstancedBufferAttribute).setX(ghosts, alpha);
      ghosts++;
      if (t.down || t.face === 'back') return;
      const gm = ghostFaces.get(t.face);
      const i = ghostCounts.get(t.face) ?? 0;
      if (!gm || i >= gm.instanceMatrix.count) return;
      part.compose(v.set(0, 0, TILE_T / 2 + 0.004), q.identity(), one);
      gm.setMatrixAt(i, part.premultiply(mat));
      (gm.geometry.getAttribute('aOpacity') as InstancedBufferAttribute).setX(i, alpha);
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
      part.compose(v.set(0, 0, -TILE_T / 2 + BACK_T / 2), q.identity(), one);
      backMesh.setMatrixAt(n, part.premultiply(m4));
      part.compose(v.set(0, 0, TILE_T / 2 - FRONT_T / 2), q.identity(), one);
      frontMesh.setMatrixAt(n, part.premultiply(m4));
      n++;
      if (t.down || t.face === 'back') continue;
      const mesh = faces.get(t.face);
      if (!mesh) continue;
      const i = counts.get(t.face) ?? 0;
      if (i >= mesh.instanceMatrix.count) continue;
      part.compose(v.set(0, 0, TILE_T / 2 + 0.004), q.identity(), one);
      mesh.setMatrixAt(i, part.premultiply(m4));
      mesh.setColorAt(i, tmpColor.copy(t.dim ? DIM : t.dora ? DORA : WHITE));
      counts.set(t.face, i + 1);
      if (t.last) {
        part.compose(v.set(0, 0, TILE_T / 2 + 0.01), q.identity(), one);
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
    ghostBack.count = ghosts;
    ghostFront.count = ghosts;
    for (const g of [ghostBack, ghostFront]) {
      g.visible = ghosts > 0;
      g.instanceMatrix.needsUpdate = true;
      g.geometry.getAttribute('aOpacity').needsUpdate = true;
    }
    for (const [name, g] of ghostFaces) {
      g.count = ghostCounts.get(name) ?? 0;
      g.visible = g.count > 0;
      g.instanceMatrix.needsUpdate = true;
      g.geometry.getAttribute('aOpacity').needsUpdate = true;
    }
    backMesh.count = n;
    frontMesh.count = n;
    backMesh.instanceMatrix.needsUpdate = true;
    frontMesh.instanceMatrix.needsUpdate = true;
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
      // 小さな画面では影の解像度を下げて軽くする
      const shadow = Math.max(viewW, viewH) < 900 ? 1024 : 2048;
      if (sun.shadow.mapSize.x !== shadow) {
        sun.shadow.mapSize.set(shadow, shadow);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      if (lastCam) update(lastTiles, lastSticks, lastSlots, lastCam, true);
    },
    update: (tiles, sticks, slots, cam, motions) => update(tiles, sticks, slots, cam, false, motions),
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      renderer.dispose();
      for (const t of textures) t.dispose();
      backGeo.dispose();
      stickGeo.dispose();
      stickFaceGeo.dispose();
      rimGeo.dispose();
      rimSideGeo.dispose();
      slotGeo.dispose();
      frontGeo.dispose();
      faceGeo.dispose();
    },
  };
}
