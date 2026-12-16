/**
 * 立体の卓を WebGL（three.js、MIT）で描く。
 *
 * 牌は角の丸い 2 層の箱（象牙色の表の層＋青い裏の層）で、表の絵柄は今の SVG を貼る。
 * カメラは CSS の perspective と同じ位置に置くので、DOM に残した点数・発声（Board.svelte）と卓がずれない。
 * 描くのは盤面が変わったときと大きさが変わったときだけ（毎フレームは描かない）。
 */
import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineLoop,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  SRGBColorSpace,
  CanvasTexture,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TILE_IMAGE_NAMES, tileImageUrl } from '../tile-images';
import type { TileSpec } from './collect';

const LOGICAL = 720;
/** 牌の寸法（幅 1 に対して）。高さ 4/3、厚み 0.78（裏の層 0.32＋表の層 0.46） */
const TILE_H = 4 / 3;
const BACK_T = 0.32;
const FRONT_T = 0.46;
const TILE_T = BACK_T + FRONT_T;
const MAX_TILES = 200;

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
  update(tiles: TileSpec[], cam: Camera3D): void;
  dispose(): void;
}

export function createTableScene(canvas: HTMLCanvasElement, onReady: () => void): TableScene {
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

  // 光: 全体を照らす光＋左奥の上からの光（影を落とす）
  scene.add(new AmbientLight(0xffffff, 0.8));
  const sun = new DirectionalLight(0xffffff, 1.35);
  sun.position.set(-260, 320, 900);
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

  // 卓の面と厚み。面は少し透かして背景の大きな文字を残す。角は丸めない
  const tableTop = new Mesh(
    new PlaneGeometry(LOGICAL, LOGICAL),
    new MeshStandardMaterial({
      color: new Color('#0d1d3c'),
      roughness: 0.92,
      transparent: true,
      opacity: 0.86,
    }),
  );
  tableTop.receiveShadow = true;
  table.add(tableTop);
  const edgeT = 18;
  const tableBody = new Mesh(
    new BoxGeometry(LOGICAL, LOGICAL, edgeT),
    new MeshStandardMaterial({ color: new Color('#17284a'), roughness: 0.8 }),
  );
  tableBody.position.z = -edgeT / 2 - 0.5;
  table.add(tableBody);
  const h = LOGICAL / 2;
  const outline = new LineLoop(
    new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute([-h, -h, 0.4, h, -h, 0.4, h, h, 0.4, -h, h, 0.4], 3),
    ),
    new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }),
  );
  table.add(outline);

  // 牌の 2 層（全部の牌で 1 つずつの InstancedMesh）
  const backGeo = new RoundedBoxGeometry(1, TILE_H, BACK_T, 3, 0.12);
  const frontGeo = new RoundedBoxGeometry(1, TILE_H, FRONT_T, 3, 0.12);
  const backMat = new MeshStandardMaterial({ color: new Color('#2a64ad'), roughness: 0.38, metalness: 0.02 });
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
  const textures: CanvasTexture[] = [];
  let pending = 0;
  const faces = new Map<string, InstancedMesh>();
  for (const name of TILE_IMAGE_NAMES) {
    if (name === 'back') continue;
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
  function update(tiles: TileSpec[], cam: Camera3D, force = false): void {
    // 盤面も視点も変わっていなければ描き直さない（AI の手番ごとに呼ばれるため）
    const key = JSON.stringify([cam, viewW, viewH, tiles]);
    if (!force && key === lastKey) return;
    lastKey = key;
    lastTiles = tiles;
    lastCam = cam;
    applyCamera(cam);
    const counts = new Map<string, number>();
    for (const f of faces.values()) f.count = 0;
    let n = 0;
    lastMark.visible = false;
    for (const t of tiles) {
      if (n >= MAX_TILES) break;
      tileMatrix(t, m4);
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
      if (lastCam) update(lastTiles, lastCam, true);
    },
    update: (tiles, cam) => update(tiles, cam),
    dispose() {
      renderer.dispose();
      for (const t of textures) t.dispose();
      backGeo.dispose();
      frontGeo.dispose();
      faceGeo.dispose();
    },
  };
}
