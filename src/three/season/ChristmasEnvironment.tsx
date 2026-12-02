// ChristmasEnvironmentSystem 的 3D 部分（全部挂在所有场景共用的俱乐部房间里）：
//   EnvironmentDriver        每帧：按现在的画面选环境档案、推进环境控制器，再把结果交给雪、声音、雾与室内暖光；
//   WindowSkyPane            窗外：夜空渐变（极慢地变化）、带光晕与月相的月亮、慢慢飘的云、地面的雾、窗框边缘的霜；
//   FireplaceFX              壁炉的火星往上飘、烟慢慢升起（火光的强弱跟着环境）；
//   CandleSystem             蜡烛：实例化（一次绘制），火苗各自轻轻跳动，不加真实灯光（不增加灯光数量）。
// 冷的窗外（蓝、月光、雪、雾）对暖的室内（金、琥珀、壁炉、圣诞灯）。只是画面，不碰任何牌局状态。
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GEO } from '../animals/materials';
import { environment, envQuality, selectProfile, LIGHT_BUDGET, type EnvInput, type EnvQuality } from '../../season/environment/environment';
import { environmentAudio, musicFor } from '../../audio/christmasAudio';
import { useSeason } from '../../store/seasonStore';
import { useSettings, type Quality } from '../../store/settingsStore';
import { useGame } from '../../store/gameStore';
import { useGameNotice } from '../../privacy/gameNotice';
import { useDefeat } from '../../animation/defeat/defeatStore';
import { snowSystem } from '../../season/snow/snowSystem';
import { isTouchPrimary, sound } from '../../audio/sound';
import { winterLandscapeTexture } from '../textures';
import { prefersReducedMotion } from '../../utils/reducedMotion';

const RESULT_PHASES = new Set(['result', 'realize', 'winner', 'reaction']);

/** 现在的画面（每帧直接读状态，不引起任何重新渲染） */
function readInput(): EnvInput {
  const g = useGame.getState();
  const d = useDefeat.getState();
  return {
    season: useSeason.getState().active === 'christmas',
    loading: !useGameNotice.getState().loaderGone,
    screen: g.screen,
    kind: g.slot ? 'slot' : g.bac ? 'bac' : g.bj ? 'bj' : g.view ? 'texas' : null,
    machine: g.slot?.machineId ?? null,
    defeat: !d.seq || !d.phase ? 'none' : RESULT_PHASES.has(d.phase) ? 'result' : 'cinematic',
  };
}

const fogBase = new WeakMap<THREE.Fog, { near: number; far: number; color: THREE.Color }>();
const COLD = new THREE.Color('#141c30');

/** 驱动整个环境（每个场景一个；控制器是全局唯一的，换场景时数值继续平滑过渡） */
export function EnvironmentDriver() {
  const { scene } = useThree();
  useEffect(
    () => () => {
      // 离开这个场景：把雾恢复成原来的样子
      const f = scene.fog;
      if (f instanceof THREE.Fog) {
        const b = fogBase.get(f);
        if (b) {
          f.near = b.near;
          f.far = b.far;
          f.color.copy(b.color);
        }
      }
    },
    [scene],
  );
  useFrame((_, dt) => {
    const input = readInput();
    environment.setProfile(selectProfile(input));
    environment.defeat = input.defeat;
    environment.calm = useSettings.getState().seasonFx === 'calm';
    environment.reducedMotion = prefersReducedMotion();
    const e = environment.update(dt);
    // 雪：环境只给强度与风（雪系统自己负责粒子、物理与画质）；平时强度 0.6 = 原来的量
    snowSystem.setEnvironment(e.snow / 0.6, e.wind);
    // 声音：风声跟着雪与风，壁炉的噼啪声跟着火（同一个声音引擎）
    // 声音：EnvironmentAudioProfile（风 / 雪 / 壁炉 / 夜 / 远处的铃声）+ 现在应该放哪一套圣诞音乐；
    // 画面上的阵风（雪系统）同时让风声变大，声音与画面同步
    const gust = snowSystem.sim?.gusting ? 1 : 0;
    sound.setEnvironment(input.season ? { ...environmentAudio(e, environment.state, gust), music: musicFor(environment.profile, environment.state) } : null);
    // 雾：调整场景原有的雾（离得更近、偏冷），环境的雾回到 0 时恢复原样
    const f = scene.fog;
    if (f instanceof THREE.Fog) {
      let b = fogBase.get(f);
      if (!b) {
        b = { near: f.near, far: f.far, color: f.color.clone() };
        fogBase.set(f, b);
      }
      const k = e.fog;
      f.near = b.near - k * 7;
      f.far = b.far - k * 12;
      f.color.copy(b.color).lerp(COLD, Math.min(0.7, k * 1.2));
    }
  });
  return null;
}

/** 环境画质：手机最多“中” */
export function useEnvQuality(quality: Quality): EnvQuality {
  return envQuality(quality, isTouchPrimary());
}

// ───────────── 窗外的天空 ─────────────

const SKY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const SKY_FRAG = /* glsl */ `
  uniform float uSky, uMoon, uPhase, uClouds, uFog, uTime, uSeed, uFrost, uMoonOn, uCloudOn;
  uniform vec2 uAspect;
  uniform sampler2D uLand;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
  void main() {
    vec2 uv = vUv;
    vec2 p = uv * uAspect;
    // 天色：黄昏（带一点紫的地平线）→ 夜 → 深夜
    vec3 duskTop = vec3(0.10, 0.11, 0.26), duskBot = vec3(0.42, 0.30, 0.42);
    vec3 nightTop = vec3(0.03, 0.045, 0.11), nightBot = vec3(0.12, 0.19, 0.32);
    vec3 deepTop = vec3(0.015, 0.02, 0.06), deepBot = vec3(0.06, 0.10, 0.2);
    vec3 top = uSky < 0.5 ? mix(duskTop, nightTop, uSky * 2.0) : mix(nightTop, deepTop, uSky * 2.0 - 1.0);
    vec3 bot = uSky < 0.5 ? mix(duskBot, nightBot, uSky * 2.0) : mix(nightBot, deepBot, uSky * 2.0 - 1.0);
    vec3 col = mix(bot, top, smoothstep(0.25, 1.0, uv.y));
    // 星星（被云与月光遮掉；不是重复的星空贴图）
    vec2 sg = floor(p * 90.0 + uSeed * 13.0);
    float st = step(0.996, hash(sg)) * smoothstep(0.45, 0.9, uv.y) * (0.6 + 0.4 * sin(uTime * 0.6 + hash(sg) * 40.0));
    // 月亮：柔白略暖，柔和的光晕；月相用一个偏移的阴影圆表示
    vec2 mp = vec2(0.62, 0.8) * uAspect;
    float d = length(p - mp);
    float disc = smoothstep(0.075, 0.068, d);
    float shadow = smoothstep(0.072, 0.064, length(p - mp - vec2(0.05 * uPhase, 0.012 * uPhase)));
    float moonDisc = disc * (1.0 - shadow * smoothstep(0.02, 0.2, uPhase)) * uMoonOn;
    float halo = exp(-d * 7.0) * 0.35 * uMoon * uMoonOn + exp(-d * 2.2) * 0.08 * uMoon;
    // 云：极慢地飘，月光照亮云的边缘；云多时遮住月亮
    float c = 0.0;
    if (uCloudOn > 0.5) {
      c = fbm(vec2(p.x * 1.6 + uTime * 0.004 + uSeed * 3.1, p.y * 3.2));
      c = smoothstep(1.0 - uClouds * 0.85, 1.05, c + 0.2) * smoothstep(0.35, 0.75, uv.y);
    }
    col += vec3(1.0, 0.97, 0.9) * st * (1.0 - c) * (1.0 - halo * 2.0);
    col += vec3(0.75, 0.8, 0.95) * halo * (1.0 - c * 0.6);
    col = mix(col, vec3(1.0, 0.97, 0.9) * (0.75 + 0.25 * uMoon), moonDisc * (1.0 - c * 0.85));
    vec3 cloudCol = mix(vec3(0.07, 0.09, 0.15), vec3(0.42, 0.46, 0.58), clamp(halo * 3.0 + 0.15 * uMoon, 0.0, 1.0));
    col = mix(col, cloudCol, c * 0.8);
    // 远处的雪地、松树、小屋的暖光（透明的天空部分露出上面的天）
    vec4 land = texture2D(uLand, uv);
    vec3 lit = land.rgb * (0.55 + 0.6 * uMoon) * mix(vec3(1.0), vec3(0.78, 0.86, 1.08), 0.6);
    col = mix(col, lit, land.a);
    // 地面的雾（只在下半部分、很淡）
    col = mix(col, vec3(0.55, 0.62, 0.75) * (0.4 + 0.4 * uMoon), uFog * 0.55 * smoothstep(0.55, 0.05, uv.y));
    // 窗框边缘的霜：一圈很淡的白，不挡视线
    vec2 e = abs(uv - 0.5) * 2.0;
    float frost = smoothstep(0.82, 1.0, max(e.x, e.y)) * (0.55 + 0.45 * fbm(p * 18.0));
    col = mix(col, vec3(0.86, 0.92, 1.0), frost * 0.32 * uFrost);
    gl_FragColor = vec4(col, 1.0);
  }`;

/** 一扇窗的窗外（窗户局部坐标；moon：这扇窗看得到月亮） */
export function WindowSkyPane({ w, h, seed, moon }: { w: number; h: number; seed: number; moon: boolean }) {
  const quality = useSettings((s) => s.quality);
  const budget = LIGHT_BUDGET[useEnvQuality(quality)];
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        toneMapped: false,
        uniforms: {
          uSky: { value: 0.7 },
          uMoon: { value: 0.7 },
          uPhase: { value: 0 },
          uClouds: { value: 0.3 },
          uFog: { value: 0 },
          uTime: { value: 0 },
          uSeed: { value: seed },
          uFrost: { value: 1 },
          uMoonOn: { value: moon ? 1 : 0 },
          uCloudOn: { value: budget.fogShader ? 1 : 0 },
          uAspect: { value: new THREE.Vector2(w / h, 1) },
          uLand: { value: winterLandscapeTexture(seed) },
        },
      }),
    [seed, moon, w, h, budget.fogShader],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    const e = environment.now;
    const u = material.uniforms;
    u.uSky.value = e.sky;
    u.uMoon.value = e.moon;
    u.uPhase.value = e.moonPhase;
    u.uClouds.value = e.clouds;
    u.uFog.value = e.fog;
    u.uTime.value = environment.time;
  });
  return (
    <mesh position={[0, 0, 0.02]} material={material}>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
}

// ───────────── 壁炉：火星与烟 ─────────────

function emberSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  return t;
}
let sharedSprite: THREE.CanvasTexture | null = null;
const sprite = () => (sharedSprite ??= emberSprite());

/** 壁炉开口处（与 ClubEnvironment 的壁炉同一个位置与朝向） */
export function FireplaceFX({ angle, roomR, embers }: { angle: number; roomR: number; embers: number }) {
  const r = roomR - 0.5;
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const n = reduced ? Math.min(8, embers) : embers;
  const { geo, mat, smokeGeo, smokeMat, seeds } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, n) * 3), 3));
    const mat = new THREE.PointsMaterial({ map: sprite(), color: '#ffab55', size: 0.06, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 3), 3));
    const smokeMat = new THREE.PointsMaterial({ map: sprite(), color: '#6a6470', size: 0.9, transparent: true, opacity: 0.12, depthWrite: false });
    const seeds = Array.from({ length: Math.max(1, n) }, () => ({ x: (Math.random() - 0.5) * 1.2, s: 0.35 + Math.random() * 0.5, p: Math.random() * 10, life: 1.2 + Math.random() * 1.4 }));
    return { geo, mat, smokeGeo, smokeMat, seeds };
  }, [n]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
      smokeGeo.dispose();
      smokeMat.dispose();
    },
    [geo, mat, smokeGeo, smokeMat],
  );
  useFrame(() => {
    const t = environment.time;
    const fire = environment.now.fireplace;
    const a = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const s = seeds[i];
      const k = ((t * s.s + s.p) % s.life) / s.life; // 0 ~ 1：从火里升起到熄灭
      a.setXYZ(i, s.x * (1 - k * 0.4) + Math.sin(t * 2 + s.p) * 0.08 * k, 0.75 + k * 2.2, 0.32 + k * 0.1);
    }
    a.needsUpdate = true;
    mat.opacity = 0.85 * Math.min(1, fire);
    const sa = smokeGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 6; i++) {
      const k = ((t * 0.08 + i / 6) % 1);
      sa.setXYZ(i, Math.sin(t * 0.3 + i) * 0.25, 1.6 + k * 2.4, 0.1);
    }
    sa.needsUpdate = true;
    smokeMat.opacity = 0.1 * Math.min(1, fire);
  });
  return (
    <group position={[Math.sin(angle) * r, 0, Math.cos(angle) * r]} rotation={[0, angle + Math.PI, 0]}>
      {n > 0 && <points geometry={geo} material={mat} frustumCulled={false} />}
      <points geometry={smokeGeo} material={smokeMat} frustumCulled={false} />
    </group>
  );
}

// ───────────── 蜡烛 ─────────────

/** 一组蜡烛：烛身一次绘制、火苗一次绘制，火苗各自轻轻跳动；暗月时换成深红色的蜡烛 */
export function CandleSystem({ spots }: { spots: [number, number, number][] }) {
  const { wax, flame, flames } = useMemo(() => {
    const waxMat = new THREE.MeshStandardMaterial({ color: '#f1e8d6', roughness: 0.6 });
    const flameMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a', toneMapped: false });
    const wax = new THREE.InstancedMesh(GEO.cyl, waxMat, spots.length);
    const flames = new THREE.InstancedMesh(GEO.cone, flameMat, spots.length);
    const o = new THREE.Object3D();
    spots.forEach(([x, y, z], i) => {
      const h = 0.22 + ((i * 37) % 10) * 0.012;
      o.position.set(x, y + h / 2, z);
      o.scale.set(0.045, h, 0.045);
      o.rotation.set(0, 0, 0);
      o.updateMatrix();
      wax.setMatrixAt(i, o.matrix);
    });
    wax.userData.h = spots.map((_, i) => 0.22 + ((i * 37) % 10) * 0.012);
    return { wax, flame: flameMat, flames };
  }, [spots]);
  useEffect(
    () => () => {
      (wax.material as THREE.Material).dispose();
      flame.dispose();
      wax.dispose();
      flames.dispose();
    },
    [wax, flame, flames],
  );
  const o = useMemo(() => new THREE.Object3D(), []);
  const RED = useMemo(() => new THREE.Color('#5a0a12'), []);
  const IVORY = useMemo(() => new THREE.Color('#f1e8d6'), []);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  useFrame(() => {
    const t = environment.time;
    const e = environment.now;
    const hs = wax.userData.h as number[];
    spots.forEach(([x, y, z], i) => {
      const f = reduced ? 1 : 1 + 0.12 * Math.sin(t * (7 + i) + i) + 0.06 * Math.sin(t * 13.3 + i * 2);
      o.position.set(x, y + hs[i] + 0.04, z);
      o.scale.set(0.022, 0.07 * f * Math.max(0.2, e.candles), 0.022);
      o.updateMatrix();
      flames.setMatrixAt(i, o.matrix);
    });
    flames.instanceMatrix.needsUpdate = true;
    (wax.material as THREE.MeshStandardMaterial).color.copy(IVORY).lerp(RED, e.darkTree);
    flame.color.setRGB(1, 0.78 - 0.25 * e.darkTree, 0.45 - 0.25 * e.darkTree).multiplyScalar(0.6 + 0.6 * e.candles);
  });
  return (
    <>
      <primitive object={wax} />
      <primitive object={flames} />
    </>
  );
}
