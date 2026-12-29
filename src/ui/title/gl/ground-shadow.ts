/**
 * 牌の列が床と壁に落とす影。影の画像（シャドウマップ）は使わず、牌を「角を丸めた直方体」とみなして画素ごとに計算する。
 *
 * - 面の明かりの影: 影を受ける点から明かりへ進み、牌にどれだけ近づくかで隠れ具合を決める。
 *   牌に近い所は縁が鋭く、離れるほどぼける（離れた距離×明かりの見かけの大きさで割るため）
 * - 周りからの光の影: 点から見て列が空をどれだけふさぐかを、直方体の面ごとの形態係数で求める
 *
 * 2 つを合わせた明るさの比を、地の色に重ねる濃さ（アルファ）に直して描く。長さの単位は牌の幅。
 */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  type Matrix4,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  Vector4,
} from 'three';
import { TILE_H, TILE_T } from '../../gl/tile-geometry';
import { HAND_SIZE, PITCH, tileAlong } from '../stage';

/** 床から壁へなだらかにつながる面。床は y = 0、壁は z = wall、つなぎの丸みは高さ up・奥行き out */
export function coveGeometry(wall: number, up: number, out: number, segments = 18): BufferGeometry {
  const line: [y: number, z: number, ny: number, nz: number][] = [[40, wall, 0, 1]];
  for (let i = 0; i <= segments; i++) {
    const a = ((i / segments) * Math.PI) / 2;
    const ny = Math.sin(a) / up;
    const nz = Math.cos(a) / out;
    const l = Math.hypot(ny, nz);
    line.push([up * (1 - Math.sin(a)), wall + out * (1 - Math.cos(a)), ny / l, nz / l]);
  }
  line.push([0, 40, 1, 0]);
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  line.forEach(([y, z, ny, nz], i) => {
    for (const x of [-60, 60]) {
      position.push(x, y, z);
      normal.push(0, ny, nz);
    }
    if (i > 0) {
      const a = (i - 1) * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

const VERTEX = /* glsl */ `
varying vec3 vAt;
varying vec3 vNormal;
varying vec4 vClip;
void main() {
	vAt = position;
	vNormal = normal;
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
	vClip = gl_Position;
}`;

const FRAGMENT = /* glsl */ `
#define STEPS 40
#define ROUND 0.07
uniform vec3 uTint;
uniform mat4 uToRow;
uniform vec3 uLight;
uniform float uSpread;
uniform float uKey;
uniform float uFill;
uniform bool uTurning;
// 牌ごとの回転（cos, sin）と、中心の高さ
uniform vec4 uTiles[ ${HAND_SIZE} ];
varying vec3 vAt;
varying vec3 vNormal;
varying vec4 vClip;

const vec3 HALF = vec3( 0.5, ${(TILE_H / 2).toFixed(5)}, ${(TILE_T / 2).toFixed(5)} );
const float LAST = ${tileAlong(HAND_SIZE - 1).toFixed(5)};
const float BODY = ${((tileAlong(HAND_SIZE - 2) + 0.5) / 2).toFixed(5)};

float box( vec3 p, vec3 b ) {
	vec3 q = abs( p ) - ( b - ROUND );
	return length( max( q, 0.0 ) ) + min( max( q.x, max( q.y, q.z ) ), 0.0 ) - ROUND;
}
float tile( vec3 p, int i ) {
	vec4 t = uTiles[ i ];
	float x = i == ${HAND_SIZE - 1} ? LAST : float( i ) * ${PITCH.toFixed(3)} + 0.5;
	float y = p.y - t.z;
	return box( vec3( p.x - x, t.x * y + t.y * p.z, - t.y * y + t.x * p.z ), HALF );
}
// 列までの距離（中は負）。どの牌も立っているときは、13 枚を 1 つの直方体とみなす
float gap( vec3 p ) {
	if ( ! uTurning ) {
		vec3 q = vec3( p.x, p.y - HALF.y, p.z );
		return min( box( q - vec3( BODY, 0.0, 0.0 ), vec3( BODY, HALF.yz ) ), box( q - vec3( LAST, 0.0, 0.0 ), HALF ) );
	}
	int i = int( clamp( p.x / ${PITCH.toFixed(3)}, 0.0, ${(HAND_SIZE - 2).toFixed(1)} ) );
	float d = min( tile( p, i ), tile( p, ${HAND_SIZE - 1} ) );
	if ( i > 0 ) d = min( d, tile( p, i - 1 ) );
	if ( i < ${HAND_SIZE - 2} ) d = min( d, tile( p, i + 1 ) );
	return d;
}

// 点 p から明かりの向き l へ進んだとき、明かりの円がどれだけ見えるか（0〜1）
float keySeen( vec3 p, vec3 l ) {
	float seen = 1.0;
	float t = 0.006;
	for ( int i = 0; i < STEPS; i ++ ) {
		vec3 q = p + l * t;
		float h = gap( q );
		seen = min( seen, h / ( uSpread * t ) );
		if ( seen < - 1.0 || q.y > 1.9 ) break;
		t += clamp( h * 0.85, 0.012 + t * 0.012, 0.6 );
	}
	seen = max( seen, - 1.0 );
	return 0.25 * ( 1.0 + seen ) * ( 1.0 + seen ) * ( 2.0 - seen );
}

float edge( vec3 a, vec3 b, vec3 n ) {
	vec3 g = cross( a, b );
	float s = length( g );
	return s < 1e-5 ? 0.0 : acos( clamp( dot( a, b ), - 1.0, 1.0 ) ) / s * dot( g, n );
}
// 直方体の ±x の面が、向き n の点からの眺めをふさぐ割合（2π 倍）。ほかの軸は成分を回して呼ぶ
float faceCover( vec3 p, vec3 b, vec3 n ) {
	if ( abs( p.x ) <= b.x ) return 0.0;
	float x = sign( p.x ) * b.x;
	vec3 c0 = normalize( vec3( x, - b.y, - b.z ) - p );
	vec3 c1 = normalize( vec3( x, b.y, - b.z ) - p );
	vec3 c2 = normalize( vec3( x, b.y, b.z ) - p );
	vec3 c3 = normalize( vec3( x, - b.y, b.z ) - p );
	return abs( edge( c0, c1, n ) + edge( c1, c2, n ) + edge( c2, c3, n ) + edge( c3, c0, n ) );
}

void main() {
	vec3 n = normalize( vNormal );
	vec3 p = ( uToRow * vec4( vAt, 1.0 ) ).xyz;
	vec3 m = mat3( uToRow ) * n;
	vec3 l = mat3( uToRow ) * uLight;
	float lit = max( dot( n, uLight ), 0.0 );
	float key = uKey * lit * keySeen( p + m * 0.004, l );
	vec3 b = vec3( ( LAST + 0.5 ) * 0.5, HALF.yz ) - 0.02;
	vec3 q = p - vec3( b.x, HALF.y, 0.0 );
	float cover = faceCover( q, b, m ) + faceCover( q.yzx, b.yzx, m.yzx ) + faceCover( q.zxy, b.zxy, m.zxy );
	float fill = uFill * ( 1.0 - clamp( cover / 6.2831853, 0.0, 0.94 ) );
	float ratio = ( key + fill ) / ( uKey * lit + uFill );
	// 描く範囲の端では消えるようにして、範囲の境目が見えないようにする
	vec2 rim = 1.0 - smoothstep( vec2( 0.86, 0.8 ), vec2( 1.0 ), abs( vClip.xy / vClip.w ) );
	// 光の比を、sRGB で重ねるときの濃さに直す
	gl_FragColor = vec4( uTint, ( 1.0 - pow( ratio, 1.0 / 2.2 ) ) * rim.x * rim.y );
}`;

export interface GroundShadow {
  material: ShaderMaterial;
  /** 牌ごとの回転（cos, sin）と中心の高さ。set の前に書き換える */
  tiles: Vector4[];
  /** 明かりの向きと、回っている牌があるか */
  set(light: Vector3, turning: boolean): void;
}

export interface GroundShadowOptions {
  /** 影の色（CSS の色）と、地にもともと当たっている明かり・周りの光の強さ */
  tint: string;
  key: number;
  fill: number;
  /** 明かりの見かけの半径（ラジアン） */
  spread: number;
  /** 世界の座標を、列の座標（x が列に沿った向き、y が上、z が表の向き。原点は列の端の、厚みの真ん中の床）に直す行列 */
  toRow: Matrix4;
}

export function groundShadow(o: GroundShadowOptions): GroundShadow {
  const tint = new Color(o.tint).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
  const tiles = Array.from({ length: HAND_SIZE }, () => new Vector4(1, 0, TILE_H / 2, 0));
  const light = { value: new Vector3(0, 1, 0) };
  const turning = { value: false };
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTint: { value: new Vector3(tint.r, tint.g, tint.b) },
      uToRow: { value: o.toRow },
      uLight: light,
      uSpread: { value: o.spread },
      uKey: { value: o.key },
      uFill: { value: o.fill },
      uTurning: turning,
      uTiles: { value: tiles },
    },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return {
    material,
    tiles,
    set(l, t) {
      light.value.copy(l);
      turning.value = t;
    },
  };
}
