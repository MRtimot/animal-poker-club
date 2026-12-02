// 圣诞季的 3D 装饰：放在所有场景共用的俱乐部房间（ClubEnvironment）里，
// 所以首页、德州、21 点、百家乐、老虎机大厅与每一台老虎机都同时换上节日的样子（不在每个场景重复写）。
//
// 圣诞树（深绿、暖金色灯串、红 / 金挂球、金星）、树下的礼物、墙上一圈常青花环与灯串、花环、壁炉上的圣诞袜。
// 性能：灯泡与挂球全部用实例化网格（每种一次绘制）；灯光“呼吸”与少量随机闪烁只改颜色缓冲，不增加灯光数量；
// 只有高画质才多一盏树旁的暖光。失败演出时（全局失败系统的 defeatAccent）灯串变暗、染成深红并偶尔闪一下；
// 中奖演出时（seasonGlow）灯串更亮。离开场景时释放自己创建的材质与网格。
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GEO, mat } from '../animals/materials';
import { defeatAccent } from '../effects/DefeatFX';
import type { Quality } from '../../store/settingsStore';
import { prefersReducedMotion } from '../../utils/reducedMotion';
import { environment, LIGHT_BUDGET } from '../../season/environment/environment';
import { useEnvQuality } from './ChristmasEnvironment';
import { XMAS_TREE_ANGLE } from './christmasTargets';
import { christmasAnimals } from '../../animation/season/christmasAnimalRuntime';

const ROOM_R = 15;

/** 中奖等时刻让节日灯更亮（0 ~ 1，自动衰减）；由季节导演设置 */
export const seasonGlow = { boost: 0 };

const WARM = new THREE.Color('#ffd79a');
const NEEDLE = new THREE.Color('#163626');
const NEEDLE_DARK = new THREE.Color('#0b0b10');
const ORN_RED = new THREE.Color('#9e1424');
const ORN_GOLD = new THREE.Color('#d9ad4a');
const SILVER = new THREE.Color('#c8ccd6');
const GOLD = new THREE.Color('#ffc45a');
const BERRY = new THREE.Color('#ff4a4a');
const DEFEAT_RED = new THREE.Color('#8a0f18');

/** group：灯串分成三组轮流亮（不是全部一起闪） */
type Bulb = { pos: THREE.Vector3; color: THREE.Color; phase: number; speed: number; group?: number };
const DARK_RED = new THREE.Color('#ff1a2c');
const RED_BULB = new THREE.Color('#ff3b3b');
const GREEN_BULB = new THREE.Color('#4cff8a');

/** 每个灯泡：基础颜色 × 缓慢呼吸；少数灯泡偶尔单独闪一下（不是高频闪烁） */
function useBulbs(bulbs: Bulb[], size: number) {
  const mesh = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ toneMapped: false });
    const im = new THREE.InstancedMesh(GEO.sphereLow, m, bulbs.length);
    const o = new THREE.Object3D();
    bulbs.forEach((b, i) => {
      o.position.copy(b.pos);
      o.scale.setScalar(size);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      im.setColorAt(i, b.color);
    });
    im.frustumCulled = false;
    return im;
  }, [bulbs, size]);
  useEffect(
    () => () => {
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  const tmp = useMemo(() => new THREE.Color(), []);
  const frame = useRef(0);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  useFrame(({ clock }) => {
    // 隔一帧更新一次颜色就足够平滑
    if (++frame.current % 2) return;
    const t = clock.elapsedTime;
    const env = defeatAccent.env;
    const red = defeatAccent.red;
    // 失败演出：偶尔整串暗一下（像电压不稳），平时没有
    const flicker = red > 0.3 && Math.sin(t * 23.7) > 0.93 ? 0.35 : 1;
    const boost = 1 + seasonGlow.boost * 0.9;
    const e = environment.now;
    const steady = reduced || environment.calm;
    const cel = e.celebrate;
    // 大奖：所有灯一起有节奏地亮（同步庆祝）
    const sync = 0.65 + 0.35 * Math.sin(t * 6);
    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i];
      // 三组轮流：每组相差 1/3 个周期，组里每颗灯再有一点自己的相位（不是整齐划一地闪）
      const g = b.group ?? 0;
      const groupWave = 0.62 + 0.38 * Math.sin(t * 1.4 + g * 2.094 + b.phase * 0.25);
      const twinkle = 0.88 + 0.12 * Math.sin(t * b.speed * 2 + b.phase);
      const breath = steady ? 0.9 : (groupWave * twinkle) * (1 - cel) + sync * cel;
      const k = breath * (0.25 + 0.75 * env) * flicker * boost * e.lights;
      tmp.copy(b.color).lerp(DARK_RED, e.darkTree * 0.75).lerp(DEFEAT_RED, red * 0.85).multiplyScalar(k);
      mesh.setColorAt(i, tmp);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return mesh;
}

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

// —— 圣诞树 ——
const LAYERS = [
  { y: 1.25, r: 1.75, h: 1.7 },
  { y: 2.2, r: 1.45, h: 1.55 },
  { y: 3.1, r: 1.15, h: 1.4 },
  { y: 3.9, r: 0.85, h: 1.25 },
  { y: 4.6, r: 0.55, h: 1.05 },
];
const TOP = LAYERS[LAYERS.length - 1].y + LAYERS[LAYERS.length - 1].h / 2;

/** 树在某个高度的外半径（几层圆锥取最外面那一层） */
function treeRadius(y: number) {
  let r = 0;
  for (const l of LAYERS) {
    const yl = (y - l.y) / l.h;
    if (yl >= -0.5 && yl <= 0.5) r = Math.max(r, l.r * (0.5 - yl));
  }
  return r;
}

function starGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.13 : 0.32;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
  g.center();
  return g;
}

function ChristmasTree({ position, rich, glowLight }: { position: [number, number, number]; rich: boolean; glowLight: boolean }) {
  const lights = useMemo(() => {
    const rnd = seeded(7);
    const n = rich ? 110 : 70;
    const out: Bulb[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const y = 0.55 + t * (TOP - 0.85);
      const a = t * Math.PI * 2 * 7 + rnd() * 0.3;
      const r = treeRadius(y) + 0.04;
      const pick = rnd();
      const color = pick < 0.5 ? WARM : pick < 0.67 ? RED_BULB : pick < 0.82 ? GREEN_BULB : GOLD;
      out.push({ pos: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), color: color.clone(), phase: rnd() * 6.28, speed: 0.6 + rnd() * 0.9, group: i % 3 });
    }
    return out;
  }, [rich]);
  const bulbs = useBulbs(lights, 0.045);

  const ornaments = useMemo(() => {
    const rnd = seeded(13);
    const red: THREE.Matrix4[] = [];
    const gold: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    LAYERS.forEach((l, li) => {
      const count = 9 - li;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + li * 0.7 + rnd() * 0.4;
        const yl = -0.38 + rnd() * 0.2;
        const r = l.r * (0.5 - yl) + 0.05;
        o.position.set(Math.cos(a) * r, l.y + yl * l.h - 0.06, Math.sin(a) * r);
        o.scale.setScalar(0.09 + rnd() * 0.03);
        o.updateMatrix();
        (i % 2 ? gold : red).push(o.matrix.clone());
      }
    });
    const make = (ms: THREE.Matrix4[], m: THREE.Material) => {
      const im = new THREE.InstancedMesh(GEO.sphereLow, m, ms.length);
      ms.forEach((x, i) => im.setMatrixAt(i, x));
      im.castShadow = false;
      return im;
    };
    return {
      red: make(red, new THREE.MeshStandardMaterial({ color: '#9e1424', roughness: 0.18, metalness: 0.35 })),
      gold: make(gold, new THREE.MeshStandardMaterial({ color: '#d9ad4a', roughness: 0.22, metalness: 1 })),
    };
  }, []);
  const star = useMemo(() => starGeometry(), []);
  // 自己的针叶材质（暗月时变成黑色的树）
  const needle = useMemo(() => new THREE.MeshStandardMaterial({ color: '#163626', roughness: 0.88 }), []);
  useEffect(() => () => needle.dispose(), [needle]);
  const starMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f3d27a', emissive: '#ffcf6a', emissiveIntensity: 1.6, metalness: 0.8, roughness: 0.3 }), []);
  useEffect(
    () => () => {
      for (const im of [ornaments.red, ornaments.gold]) {
        (im.material as THREE.Material).dispose();
        im.dispose();
      }
      star.dispose();
      starMat.dispose();
    },
    [ornaments, star, starMat],
  );
  const starRef = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (starRef.current) starRef.current.rotation.y = t * 0.35;
    const env = 0.25 + 0.75 * defeatAccent.env;
    starMat.emissiveIntensity = (1.4 + 0.3 * Math.sin(t * 1.3)) * env * (1 + seasonGlow.boost);
    if (glow.current) glow.current.intensity = 7 * env * (1 + seasonGlow.boost * 0.8) * environment.now.lights;
    // 黑暗圣诞：黑色的针叶、银色的挂球
    const dk = environment.now.darkTree;
    needle.color.copy(NEEDLE).lerp(NEEDLE_DARK, dk);
    (ornaments.red.material as THREE.MeshStandardMaterial).color.copy(ORN_RED).lerp(SILVER, dk);
    (ornaments.gold.material as THREE.MeshStandardMaterial).color.copy(ORN_GOLD).lerp(SILVER, dk);
  });

  const trunk = mat('#3a2414', { rough: 0.9 });
  return (
    <group position={position}>
      <mesh geometry={GEO.cyl} material={trunk} position={[0, 0.3, 0]} scale={[0.16, 0.6, 0.16]} />
      {/* 木桶花盆 */}
      <mesh geometry={GEO.cyl} material={mat('#5c1420', { rough: 0.5 })} position={[0, 0.25, 0]} scale={[0.55, 0.5, 0.55]} castShadow receiveShadow />
      <mesh geometry={GEO.torus} material={mat('#c9a45a', { rough: 0.3, metal: 1 })} position={[0, 0.48, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.55, 0.55, 0.6]} />
      {LAYERS.map((l, i) => (
        <mesh key={i} geometry={GEO.cone} material={needle} position={[0, l.y, 0]} scale={[l.r, l.h, l.r]} castShadow receiveShadow />
      ))}
      <primitive object={ornaments.red} />
      <primitive object={ornaments.gold} />
      <primitive object={bulbs} />
      <mesh ref={starRef} geometry={star} material={starMat} position={[0, TOP + 0.22, 0]} />
      {glowLight && <pointLight ref={glow} position={[0, 2.6, 1.2]} color="#ffbe78" intensity={7} distance={7} decay={2} />}
      <Gifts />
    </group>
  );
}

/** 树下的礼物：深酒红、常青绿、金、雪白的盒子与缎带 */
function Gifts() {
  const boxes: { p: [number, number, number]; s: [number, number, number]; c: string; ribbon: string; r: number }[] = [
    { p: [1.25, 0.24, 0.6], s: [0.55, 0.48, 0.5], c: '#5c1420', ribbon: '#e9cf86', r: 0.3 },
    { p: [-1.2, 0.2, 0.75], s: [0.5, 0.4, 0.5], c: '#173a2a', ribbon: '#e9cf86', r: -0.4 },
    { p: [0.4, 0.17, 1.35], s: [0.42, 0.34, 0.42], c: '#f4f1ea', ribbon: '#b3202e', r: 0.8 },
    { p: [-0.5, 0.28, 1.25], s: [0.6, 0.56, 0.45], c: '#c9a45a', ribbon: '#5c1420', r: -0.15 },
    { p: [1.55, 0.14, -0.4], s: [0.36, 0.28, 0.36], c: '#0e1630', ribbon: '#e9cf86', r: 0.5 },
  ];
  return (
    <>
      {boxes.map((b, i) => (
        <group key={i} position={b.p} rotation={[0, b.r, 0]}>
          <mesh geometry={GEO.box} material={mat(b.c, { rough: 0.55 })} scale={b.s} castShadow receiveShadow />
          <mesh geometry={GEO.box} material={mat(b.ribbon, { rough: 0.3, metal: 0.4 })} scale={[b.s[0] + 0.01, b.s[1] + 0.01, 0.07]} />
          <mesh geometry={GEO.box} material={mat(b.ribbon, { rough: 0.3, metal: 0.4 })} scale={[0.07, b.s[1] + 0.01, b.s[2] + 0.01]} />
          <mesh geometry={GEO.torus} material={mat(b.ribbon, { rough: 0.3, metal: 0.4 })} position={[0, b.s[1] / 2 + 0.06, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.07, 0.07, 0.5]} />
        </group>
      ))}
    </>
  );
}

/** 墙上一圈常青花环 + 垂下的暖色灯串（每 36° 一个挂点，中间自然下垂） */
function WallGarland({ rich }: { rich: boolean }) {
  const lights = useMemo(() => {
    const rnd = seeded(29);
    const n = rich ? 160 : 90;
    const r = ROOM_R - 0.32;
    const out: Bulb[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const seg = ((a / (Math.PI * 0.2)) % 1 + 1) % 1;
      const y = 6.0 - 0.42 * Math.sin(seg * Math.PI);
      const c = i % 5 === 0 ? BERRY : i % 3 === 0 ? GOLD : WARM;
      out.push({ pos: new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r), color: c.clone(), phase: rnd() * 6.28, speed: 0.4 + rnd() * 0.6, group: Math.floor(i / 6) % 3 });
    }
    return out;
  }, [rich]);
  const bulbs = useBulbs(lights, 0.06);
  const ring = useMemo(() => new THREE.TorusGeometry(ROOM_R - 0.22, 0.17, 6, 120), []);
  useEffect(() => () => ring.dispose(), [ring]);
  return (
    <group>
      <mesh geometry={ring} material={mat('#173a2a', { rough: 0.92 })} position={[0, 6.12, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <primitive object={bulbs} />
    </group>
  );
}

function Wreath({ angle, y, r = ROOM_R - 0.14 }: { angle: number; y: number; r?: number }) {
  return (
    <group position={[Math.sin(angle) * r, y, Math.cos(angle) * r]} rotation={[0, angle + Math.PI, 0]}>
      <mesh geometry={GEO.torus} material={mat('#173a2a', { rough: 0.9 })} scale={[0.55, 0.55, 1.6]} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return <mesh key={i} geometry={GEO.sphereLow} material={mat(i % 2 ? '#b3202e' : '#d9ad4a', { rough: 0.25, metal: i % 2 ? 0.2 : 1 })} position={[Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.1]} scale={0.055} />;
      })}
      <mesh geometry={GEO.cone} material={mat('#9e1424', { rough: 0.5 })} position={[0.12, -0.55, 0.12]} rotation={[0, 0, Math.PI / 2]} scale={[0.1, 0.22, 0.05]} />
      <mesh geometry={GEO.cone} material={mat('#9e1424', { rough: 0.5 })} position={[-0.12, -0.55, 0.12]} rotation={[0, 0, -Math.PI / 2]} scale={[0.1, 0.22, 0.05]} />
    </group>
  );
}

/** 壁炉上的三只圣诞袜（与壁炉同一个位置与朝向） */
function Stockings({ angle }: { angle: number }) {
  const r = ROOM_R - 0.5;
  return (
    <group position={[Math.sin(angle) * r, 0, Math.cos(angle) * r]} rotation={[0, angle + Math.PI, 0]}>
      {[-1, 0, 1].map((k) => (
        <group key={k} position={[k * 1.05, 2.85, 0.52]}>
          <mesh geometry={GEO.box} material={mat(k === 0 ? '#173a2a' : '#9e1424', { rough: 0.9 })} scale={[0.26, 0.52, 0.12]} />
          <mesh geometry={GEO.box} material={mat(k === 0 ? '#173a2a' : '#9e1424', { rough: 0.9 })} position={[0.1, -0.24, 0]} scale={[0.34, 0.16, 0.12]} />
          <mesh geometry={GEO.box} material={mat('#f4f1ea', { rough: 1 })} position={[0, 0.27, 0]} scale={[0.3, 0.12, 0.14]} />
        </group>
      ))}
    </group>
  );
}

export const XMAS_FIREPLACE_ANGLE = Math.PI * 1.22;

export function ChristmasDecor({ quality, theme }: { quality: Quality; theme: 'casino' | 'penthouse' | 'cabin' }) {
  const rich = quality === 'high' || quality === 'ultra';
  const envQ = useEnvQuality(quality);
  // 圣诞树在主镜头的背景里（牌桌后方偏右），不挡牌桌、座位与老虎机
  const a = XMAS_TREE_ANGLE;
  const tree: [number, number, number] = [Math.sin(a) * 12.3, 0, Math.cos(a) * 12.3];
  // 告诉圣诞动物动画：这个画面里有圣诞树 / 壁炉 / 雪窗可以看
  useEffect(() => {
    christmasAnimals.decorScenes++;
    return () => {
      christmasAnimals.decorScenes--;
    };
  }, []);
  useFrame((_, dt) => {
    if (seasonGlow.boost > 0) seasonGlow.boost = Math.max(0, seasonGlow.boost - dt * 0.35);
  });
  return (
    <group>
      <ChristmasTree position={tree} rich={rich} glowLight={LIGHT_BUDGET[envQ].tree} />
      <WallGarland rich={rich} />
      {theme === 'casino' && (
        <>
          <Wreath angle={Math.PI * 0.9} y={5.1} />
          <Wreath angle={Math.PI * 1.1} y={5.1} />
        </>
      )}
      {theme !== 'penthouse' && (
        <>
          <Wreath angle={XMAS_FIREPLACE_ANGLE} y={4.5} r={ROOM_R - 0.2} />
          <Stockings angle={XMAS_FIREPLACE_ANGLE} />
        </>
      )}
    </group>
  );
}

// ───────────── 窗外的雪 ─────────────
// 每扇窗一组点精灵，在窗框范围内循环下落（着色器里计算位置，不在 JavaScript 里逐个移动）。
// 所有窗户共用一个材质；粒子数按画质与设备决定，手机更少；减少动态效果时下得很慢。

let snowMat: THREE.ShaderMaterial | null = null;
function snowMaterial() {
  if (snowMat) return snowMat;
  snowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uSpeed: { value: 0.55 }, uSize: { value: 0.05 }, uScale: { value: 600 }, uWind: { value: 0.18 }, uAlpha: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTime, uSpeed, uSize, uScale, uWind;
      attribute float seed;
      attribute vec2 box;
      varying float vA;
      void main() {
        vec3 p = position;
        float sp = uSpeed * (0.55 + seed * 0.9);
        float h = box.y;
        float w = box.x;
        float y = mod(p.y - uTime * sp + h * 0.5, h) - h * 0.5;
        float x = p.x + sin(uTime * (0.5 + seed) + seed * 40.0) * 0.06 + uTime * uWind * (0.3 + seed * 0.4);
        x = mod(x + w * 0.5, w) - w * 0.5;
        vec4 mv = modelViewMatrix * vec4(x, y, p.z, 1.0);
        gl_PointSize = clamp(uSize * (0.5 + seed) * uScale / -mv.z, 1.0, 9.0);
        gl_Position = projectionMatrix * mv;
        vA = (0.5 + 0.5 * seed) * smoothstep(h * 0.5, h * 0.4, abs(y));
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.12, d) * vA * uAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(0.97, 0.98, 1.0), a);
      }`,
  });
  return snowMat;
}

const snowGeoCache = new Map<string, THREE.BufferGeometry>();
function snowGeometry(w: number, h: number, n: number, seed: number) {
  const key = `${w.toFixed(2)}|${h.toFixed(2)}|${n}|${seed}`;
  const hit = snowGeoCache.get(key);
  if (hit) return hit;
  const rnd = seeded(101 + seed * 17);
  const pos = new Float32Array(n * 3);
  const seeds = new Float32Array(n);
  const box = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rnd() - 0.5) * w;
    pos[i * 3 + 1] = (rnd() - 0.5) * h;
    pos[i * 3 + 2] = 0.03 + rnd() * 0.025;
    seeds[i] = rnd();
    box[i * 2] = w;
    box[i * 2 + 1] = h;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  g.setAttribute('box', new THREE.BufferAttribute(box, 2));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(w, h));
  snowGeoCache.set(key, g);
  return g;
}

/** 一扇窗里的雪（窗户局部坐标：窗中心为原点） */
export function WindowSnow({ w, h, count, seed }: { w: number; h: number; count: number; seed: number }) {
  const geo = useMemo(() => snowGeometry(w, h, count, seed), [w, h, count, seed]);
  const m = snowMaterial();
  const reduced = useMemo(() => prefersReducedMotion(), []);
  useFrame(({ clock, camera, size, gl }) => {
    m.uniforms.uTime.value = clock.elapsedTime;
    // 环境的雪量与风：窗外的雪更密 / 更稀（透明度）、风更大时斜着飘
    const env = environment.now;
    m.uniforms.uSpeed.value = (reduced ? 0.12 : 0.55) * (0.7 + 0.5 * Math.min(1.5, env.snow / 0.6));
    m.uniforms.uWind.value = 0.18 * env.wind;
    m.uniforms.uAlpha.value = Math.min(1, 0.25 + env.snow * 1.1);
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 45;
    m.uniforms.uScale.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360));
  });
  return <points geometry={geo} material={m} frustumCulled={false} />;
}
