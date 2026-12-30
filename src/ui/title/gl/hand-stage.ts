/**
 * タイトル画面の主役: 役満の 14 枚を手前から奥へ 1 列に立て、大きな面の明かり 1 つで照らして描く（three.js）。
 *
 * 描くのは牌と、床と壁に落ちる影だけ。背景は透明で、紙の地の上に重ねる（TitleStage.svelte）。
 * 構図は幅 1440・高さ 900 の画面で決め、その中の BOX の範囲だけを canvas いっぱいに描く。
 * canvas の縦横比を BOX に合わせておけば、画面の大きさによらず同じ絵になる。長さの単位は牌の幅。
 *
 * しばらくするか、押されると（change）、牌が順に列の軸のまわりを 1 回転し、裏を向いた瞬間に表の絵が
 * 次の役満に替わる。いつどの牌が回るかは turns.ts が決める。
 */
import {
  Color,
  CustomToneMapping,
  type DataTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  type IUniform,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  PerspectiveCamera,
  PointLight,
  Scene,
  SRGBColorSpace,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import { engrave, engravedFace } from '../../gl/engraving';
import { installToneCurve, studioEnvironment, type Softbox } from '../../gl/environment';
import { slabGeometry } from '../../gl/tile-geometry';
import { BACK_T, FRONT_T, SEAM_Z, TILE_H, TILE_T } from '../../gl/tile-size';
import { BOX, FRAME, HAND_SIZE, ROW, sizeAt, type StagePalette, tileAlong } from '../stage';
import { AUTO, type Pace, REST, TAP, Turns } from '../turns';
import { coveGeometry, groundShadow } from './ground-shadow';

/** 壁の奥行きと、床とのつなぎの丸み */
const WALL = -15.5;
const COVE = { up: 1.6, out: 4 };

/** 明かりの向き（右上の手前。牌の表がこちらを向いている）と、列からの距離、見かけの半径（ラジアン） */
const KEY_FROM = new Vector3(0.34, 0.56, 0.76).normalize();
const KEY_DISTANCE = 13;
const KEY_SPREAD = 0.11;
/** 明かりを向ける所（列に沿った位置）。奥の牌が暗く沈まないよう、手前から 5 枚目の辺りに向ける */
const KEY_AIM = 4.4;
/** 左の手前から当てる弱い光の、主な明かりに対する強さ */
const CARD = 0.42;

/**
 * 牌に映り込む部屋。視点から見て、表の面には右の低い所が、手前の側面には左奥が、上の面には奥の壁が映る。
 * 1 つめが主な明かり。2 つめの細い面は、手前の牌の表の上の方に淡い艶を入れる。
 * 絵柄が白くかすまないよう、表の面に映る所にはほかに明るい面を置かない
 */
const DARK_ROOM = (lamp: string): Softbox[] => [
  { size: [7, 5], at: [6, 9, 5], color: lamp, power: 9 },
  { size: [1.7, 12], at: [11.5, 3.6, 3.5], color: lamp, power: 6 },
  { size: [9, 9], at: [8.4, 3, -8.6], color: lamp, power: 1.1 },
  { size: [26, 5], at: [0, 3, -13], color: lamp, power: 1.3 },
  { size: [3, 12], at: [-11, 2, 3.4], color: lamp, power: 2.4 },
];
const BRIGHT_ROOM = (lamp: string): Softbox[] => [
  { size: [30, 20], at: [0, 9, 4], color: '#ffffff', power: 1.1 },
  { size: [9, 9], at: [7, 7, 6], color: lamp, power: 6 },
  { size: [1.7, 12], at: [11.5, 3.6, 3.5], color: '#ffffff', power: 4 },
  { size: [9, 9], at: [8.4, 3, -8.6], color: '#ffffff', power: 1.2 },
  { size: [26, 5], at: [0, 3, -13], color: '#ffffff', power: 1.4 },
  { size: [3, 12], at: [-11, 1, 3.4], color: '#ffffff', power: 2 },
  { size: [30, 6], at: [0, -8, 4], color: '#ffffff', power: 0.7 },
];

/** 表の絵の幅（px）。near は手前の牌の幅。奥の牌は小さく写るので、その分だけ小さくする */
const FACE_PX = (i: number, near: number) =>
  Math.round(Math.max(96, (near * sizeAt(tileAlong(i))) / ROW.scale) / 32) * 32;

/** 役満の 1 手。faces は牌の画像の URL（手前から奥へ。null は白） */
export interface StageHand {
  faces: (string | null)[];
}

export interface HandStage {
  /** canvas の大きさ（CSS px）と、CSS の 1 px を何画素で描くか */
  resize(width: number, height: number, density: number): void;
  /** ポインタの位置（画面の左上 -1、中央 0、右下 1） */
  point(x: number, y: number): void;
  /** 動かし始める。動かしている間は、しばらくするとひとりでに次の役満に替わる */
  start(): void;
  stop(): void;
  /** すぐに次の役満に替える。from 枚目の牌から回り始める。動かしていないときは、回さずに絵だけを替える */
  change(from: number): void;
  /** 今の姿を 1 枚描く */
  draw(): void;
  dispose(): void;
}

export interface HandStageOptions {
  first: StageHand;
  /** 次の役満。表の絵を先に用意しておくため、替わる前に呼ぶ */
  next?: () => StageHand;
  /** 最後に next で受け取った役満に替わり始めた */
  onChange?: () => void;
  /** 手前の牌の表の絵の幅（px） */
  facePx: number;
}

/** 断面（高さと奥行き）で隣の牌に隠れている所と、床の近くの光を材質に足す */
const PLACED_VERTEX = `#include <begin_vertex>
vSpot = vec3( position.xy, position.z + ${SEAM_Z.toFixed(5)} );
vSection = vec2( uSelf.z + uSelf.x * vSpot.y - uSelf.y * vSpot.z, uSelf.y * vSpot.y + uSelf.x * vSpot.z );`;
const PLACED_PARS = `#include <common>
varying vec3 vSpot;
varying vec2 vSection;
uniform vec3 uBounce;
uniform vec4 uLeft;
uniform vec4 uRight;
// 隣の牌（cos, sin, 中心の高さ, あるか）の側面から、この点がどれだけ外に出ているか（隠れていれば負）
float beside( vec4 o ) {
	vec2 q = vSection - vec2( o.z, 0.0 );
	q = abs( vec2( o.x * q.x + o.y * q.y, - o.y * q.x + o.x * q.y ) );
	return max( q.x - ${(TILE_H / 2).toFixed(5)}, q.y - ${(TILE_T / 2).toFixed(5)} );
}`;
const PLACED_LIGHT = `#include <lights_fragment_begin>
irradiance += uBounce * exp( - 2.4 * vSection.x );
irradiance *= mix( 0.3, 1.0, smoothstep( 0.0, 0.17, vSection.x ) );`;
const PLACED_SHADE = `#include <aomap_fragment>
{
	vec4 o = vSpot.x < 0.0 ? uLeft : uRight;
	float hidden = o.w * ( 1.0 - smoothstep( - 0.05, 0.11, beside( o ) ) ) * smoothstep( 0.42, 0.5, abs( vSpot.x ) );
	float open = 1.0 - 0.8 * hidden;
	reflectedLight.directDiffuse *= open;
	reflectedLight.directSpecular *= open;
	reflectedLight.indirectDiffuse *= open;
	reflectedLight.indirectSpecular *= open;
	#ifdef USE_CLEARCOAT
		clearcoatSpecularDirect *= open;
		clearcoatSpecularIndirect *= open;
	#endif
}`;

/**
 * 面の向き。角の丸みの縁では画素の中心が三角形の外に出ることがあり、そのままだと外へ延ばした向きで
 * 計算されて、縁に沿って暗い点が並ぶ。三角形の中の点で求めさせる
 */
const EDGE_NORMAL = 'centroid varying vec3 vNormal;';

/** 1 枚の牌の回転と位置（材質と影で共有する）: cos, sin, 中心の高さ, あるか */
type Spin = Vector4;
const NOBODY: Spin = new Vector4(1, 0, 0, 0);

export async function createHandStage(
  canvas: HTMLCanvasElement,
  c: StagePalette,
  o: HandStageOptions,
): Promise<HandStage> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  const owned: { dispose(): void }[] = [renderer];
  const own = <T extends { dispose(): void }>(x: T): T => (owned.push(x), x);
  renderer.outputColorSpace = SRGBColorSpace;
  installToneCurve();
  renderer.toneMapping = CustomToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  scene.environment = own(
    studioEnvironment(renderer, 0.05, c.bright ? BRIGHT_ROOM(c.lamp) : DARK_ROOM(c.lamp)),
  );
  scene.environmentIntensity = c.env;

  // 視点: 垂直な線が垂直に写るよう、水平に真奥を向けて、写す範囲だけをずらす（建築写真のあおり）
  const focal = ROW.scale * ROW.eye;
  const camera = new PerspectiveCamera(
    (2 * Math.atan(FRAME.h / 2 / focal) * 180) / Math.PI,
    FRAME.w / FRAME.h,
    0.5,
    60,
  );
  /** 視点を列の手前の端を軸に少し動かす（牌の幅の単位） */
  function look(dx: number, dy: number): void {
    const { corner, center, scale, eye } = ROW;
    camera.position.set((center.x - corner.x) / scale + dx, (corner.y - center.y) / scale + dy, eye);
    // 手前から 3 枚目が動かないように、写す範囲を合わせてずらす
    const hold = sizeAt(tileAlong(2));
    camera.setViewOffset(
      FRAME.w,
      FRAME.h,
      BOX.x - (center.x + dx * hold - FRAME.w / 2),
      BOX.y - (center.y - dy * hold - FRAME.h / 2),
      BOX.w,
      BOX.h,
    );
  }

  const row = new Group();
  row.rotation.y = (ROW.yaw * Math.PI) / 180;
  scene.add(row);
  row.updateMatrixWorld();
  /** 列の座標（厚みの真ん中が z = 0）から世界の座標へ */
  const fromRow = row.matrixWorld.clone().multiply(new Matrix4().makeTranslation(0, 0, -TILE_T / 2));

  // 光: 右上の手前の明かりと、壁と床からの照り返し
  const aim = new Vector3(KEY_AIM, TILE_H / 2, 0).applyMatrix4(fromRow);
  const lamp = new PointLight(new Color(c.lamp), c.key * Math.PI * KEY_DISTANCE ** 2);
  scene.add(lamp, new HemisphereLight(new Color('#ffffff'), new Color(c.wall), c.fill * Math.PI));
  // 左の手前から当てる弱い光。列の手前の側面が沈まないようにする（表の面には当たらない）
  const card = new DirectionalLight(new Color(c.lamp), CARD * c.key * Math.PI);
  card.position.set(-0.9, 0.35, 0.5);
  scene.add(card);

  const round = { cornerSegments: 10, bevelSegments: 7 };
  const backGeo = own(slabGeometry({ t: BACK_T, dir: -1, ...round }));
  const frontGeo = own(slabGeometry({ t: FRONT_T, dir: 1, ...round }));
  const spins = Array.from({ length: HAND_SIZE }, () => new Vector4(1, 0, TILE_H / 2, 1));
  const bounce: IUniform<Color> = { value: new Color(c.wall).multiplyScalar(c.bounce * Math.PI) };

  function material(i: number, params: MeshPhysicalMaterialParameters): MeshPhysicalMaterial {
    const m = own(
      new MeshPhysicalMaterial({
        roughness: 0.42,
        specularIntensity: 0.6,
        clearcoat: 0.65,
        clearcoatRoughness: 0.14,
        ...params,
      }),
    );
    const uniforms = {
      uBounce: bounce,
      uSelf: { value: spins[i]! },
      uLeft: { value: spins[i - 1] ?? NOBODY },
      // 和了牌は離して置くので、隣はない
      uRight: { value: i < HAND_SIZE - 2 ? spins[i + 1]! : NOBODY },
    };
    if (i === HAND_SIZE - 1) uniforms.uLeft = { value: NOBODY };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vSpot;\nvarying vec2 vSection;\nuniform vec4 uSelf;',
        )
        .replace('#include <normal_pars_vertex>', EDGE_NORMAL)
        .replace('#include <begin_vertex>', PLACED_VERTEX);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', PLACED_PARS)
        .replace('#include <normal_pars_fragment>', EDGE_NORMAL)
        .replace('#include <lights_fragment_begin>', PLACED_LIGHT)
        .replace('#include <aomap_fragment>', PLACED_SHADE);
      if (params.map) engrave(sh);
    };
    m.customProgramCacheKey = () => (params.map ? 'title-face' : 'title-body');
    return m;
  }

  const ivory = new Color(c.ivory).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
  const ground = [ivory.r * 255, ivory.g * 255, ivory.b * 255] as const;
  /** 表の絵。同じ牌・同じ大きさの絵は使い回す */
  const faces = new Map<string, DataTexture>();
  async function faceOf(url: string | null, i: number): Promise<DataTexture> {
    const px = FACE_PX(i, o.facePx);
    const key = `${url ?? ''}@${px}`;
    const known = faces.get(key);
    if (known) return known;
    const tex = engravedFace(url === null ? null : await loadImage(url), ground, px);
    faces.set(key, tex);
    return tex;
  }

  const first: DataTexture[] = [];
  for (let i = 0; i < HAND_SIZE; i++) first.push(await faceOf(o.first.faces[i] ?? null, i));
  const tiles = first.map((map, i) => {
    const back = material(i, { color: c.back, roughness: 0.34 });
    const side = material(i, { color: c.ivory });
    const front = material(i, { map });
    const tile = new Group();
    const backMesh = new Mesh(backGeo, back);
    const frontMesh = new Mesh(frontGeo, [side, front]);
    backMesh.position.z = frontMesh.position.z = SEAM_Z;
    tile.add(backMesh, frontMesh);
    tile.position.set(tileAlong(i), TILE_H / 2, -TILE_T / 2);
    row.add(tile);
    return { tile, front };
  });

  const shadow = groundShadow({
    tint: c.shadow,
    key: c.groundKey,
    fill: c.groundFill,
    spread: KEY_SPREAD,
    toRow: fromRow.clone().invert(),
  });
  own(shadow.material);
  scene.add(new Mesh(own(coveGeometry(WALL, COVE.up, COVE.out)), shadow.material));

  /** ポインタの目標と、なめらかに追いかける今の値 */
  const goal = { x: 0, y: 0 };
  const now = { x: 0, y: 0 };
  /** 揺れと、役満を替える動きの時計（ミリ秒）。止めている間は進めない */
  let clock = 0;
  const turns = new Turns<DataTexture>();
  /** 次の役満の表の絵（用意できるまで null）と、それを作っている処理 */
  let coming: DataTexture[] | null = null;
  let preparing: Promise<void> | null = null;
  /** 絵を作れなかったとき（通信が切れたときなど）に、次に試す時刻 */
  let retryAt = 0;
  /** 押された牌。次の役満の絵ができしだい、ここから回し始める */
  let tapped: number | null = null;
  let gone = false;

  const show = (i: number, map: DataTexture) => {
    tiles[i]!.front.map = map;
  };

  const across = new Vector3(0, 1, 0).cross(KEY_FROM).normalize();
  const from = new Vector3();
  function pose(): void {
    const t = clock / 1000;
    // 視点の動く幅は、牌までの奥行きに対する割合で決める（見る向きで 2 度ほどの揺れと、ポインタに付いて動く 3 度ほど）
    look(
      ROW.eye * (0.03 * Math.sin((t / 19) * Math.PI * 2) + now.x * 0.045),
      ROW.eye * (0.011 * Math.sin((t / 13) * Math.PI * 2) - now.y * 0.02),
    );
    from
      .copy(KEY_FROM)
      .addScaledVector(across, now.x * 0.1)
      .normalize();
    lamp.position.copy(aim).addScaledVector(from, KEY_DISTANCE);
    const turned = turns.step(clock, show);
    tiles.forEach(({ tile }, i) => {
      // 後ろへ 1 回転。角が床に当たらない高さまで中心を上げる
      const a = -turned[i]! * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const y = (TILE_H * Math.abs(cos) + TILE_T * Math.abs(sin)) / 2;
      spins[i]!.set(cos, sin, y, 1);
      shadow.tiles[i]!.set(cos, sin, y, 0);
      tile.rotation.x = a;
      tile.position.y = y;
    });
    shadow.set(from, clock < turns.end);
  }

  /** 次の役満の絵を作る。描くのを長く止めないよう、数ミリ秒ごとに次のコマを待つ */
  async function makeNext(): Promise<void> {
    if (!o.next || coming) return;
    const hand = o.next();
    const list: DataTexture[] = [];
    let began = performance.now();
    for (let i = 0; i < HAND_SIZE; i++) {
      list.push(await faceOf(hand.faces[i] ?? null, i));
      if (performance.now() - began > 5) {
        await new Promise(requestAnimationFrame);
        began = performance.now();
      }
      if (gone) return;
    }
    coming = list;
  }
  const prepare = () =>
    (preparing ??= makeNext()
      .catch(() => {
        retryAt = clock + REST;
        tapped = null;
      })
      .finally(() => (preparing = null)));

  /** 用意した役満に替える */
  function turnTo(next: DataTexture[], pace: Pace): void {
    if (raf) turns.start(next, tapped ?? 0, pace, clock);
    else next.forEach((map, i) => show(i, map));
    coming = tapped = null;
    // 出ている絵とこれから出す絵のほかは捨てる
    const used = new Set([...tiles.map(({ front }) => front.map), ...turns.pending()]);
    for (const [key, tex] of faces) {
      if (used.has(tex)) continue;
      tex.dispose();
      faces.delete(key);
    }
    o.onChange?.();
  }

  function advance(dt: number): void {
    clock += dt;
    if (coming && tapped !== null) turnTo(coming, TAP);
    else if (coming && clock >= turns.end + REST) turnTo(coming, AUTO);
    // 絵を作る手間で回転がかくつかないよう、次の絵は回り終えてから作る。続けて押されたときは待たずに作る
    if (!coming && (tapped !== null || clock >= Math.max(turns.end, retryAt))) void prepare();
  }

  pose();
  await renderer.compileAsync(scene, camera);

  let raf = 0;
  let last = 0;
  const draw = () => renderer.render(scene, camera);
  function frame(t: number): void {
    raf = requestAnimationFrame(frame);
    const dt = t - last;
    // ゆっくりした揺れだけのときは 1 秒に 30 枚で足りる
    const still = Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) < 0.004;
    const lively = !still || tapped !== null || clock < turns.end;
    if (!lively && dt < 30) return;
    last = t;
    const step = Math.min(dt, 100);
    const ease = 1 - Math.exp(-step / 260);
    now.x += (goal.x - now.x) * ease;
    now.y += (goal.y - now.y) * ease;
    advance(step);
    pose();
    draw();
  }

  return {
    resize(width, height, density) {
      renderer.setPixelRatio(density);
      renderer.setSize(Math.max(1, width), Math.max(1, height), false);
      draw();
    },
    point(x, y) {
      goal.x = x;
      goal.y = y;
    },
    draw,
    start() {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
    async change(from) {
      tapped = from;
      if (raf) return;
      await prepare();
      if (!coming || gone) return;
      turnTo(coming, TAP);
      pose();
      draw();
      void prepare();
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(raf);
      raf = 0;
      for (const tex of faces.values()) tex.dispose();
      for (const x of owned.reverse()) x.dispose();
      renderer.forceContextLoss();
    },
  };
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
