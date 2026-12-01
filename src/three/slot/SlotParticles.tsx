// 老虎机的粒子（纯画面）：平时的氛围粒子（金粉 / 狐火 / 竹叶 / 火星 / 烟）与大奖时的“金币雨”。
// 数量按画质与“减少动态效果”减少；一个点精灵材质 + 一个缓冲区，每帧只更新位置。
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ParticleKind, VFXProfile } from '../../animation/slot/profiles';
import { useSlotCine } from '../../animation/slot/cineStore';
import { prefersReducedMotion } from '../../utils/reducedMotion';
import type { Quality } from '../../store/settingsStore';
import { FRONT_Z, WINDOW_Y } from './layout';

const sprites = new Map<string, THREE.CanvasTexture>();
function sprite(kind: string): THREE.CanvasTexture {
  const hit = sprites.get(kind);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  if (kind === 'coins') {
    const gr = g.createRadialGradient(26, 26, 2, 32, 32, 30);
    gr.addColorStop(0, '#fff6c8');
    gr.addColorStop(0.5, '#f1c75a');
    gr.addColorStop(1, '#8a5a12');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(32, 32, 28, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(110,60,0,0.8)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(32, 32, 20, 0, Math.PI * 2);
    g.stroke();
  } else if (kind === 'leaves' || kind === 'petals') {
    g.fillStyle = kind === 'leaves' ? '#7ad08a' : '#c8a6ff';
    g.beginPath();
    g.ellipse(32, 32, 26, 9, 0.6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.beginPath();
    g.moveTo(14, 44);
    g.lineTo(50, 20);
    g.stroke();
  } else {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.3, 'rgba(255,255,255,0.6)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  sprites.set(kind, t);
  return t;
}

const AMBIENT_COLOR: Record<ParticleKind, string> = { gold: '#ffd36a', wisps: '#9fd0ff', leaves: '#8ad08a', embers: '#ff7a2a', smoke: '#5a4a5a', snow: '#f4f6ff' };

/** 平时的氛围粒子：在机器周围缓慢飘动 */
export function AmbientParticles({ vfx, quality }: { vfx: VFXProfile; quality: Quality }) {
  const reduced = prefersReducedMotion();
  const n = Math.round(vfx.density * (quality === 'low' ? 0.4 : quality === 'medium' ? 0.7 : 1) * (reduced ? 0.3 : 1));
  const kind = vfx.ambient;
  const { geo, mat, seeds } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    const seeds = Array.from({ length: n }, () => ({ x: (Math.random() - 0.5) * 7, y: Math.random() * 5, z: FRONT_Z + 0.5 + Math.random() * 3.5 - 2, s: 0.2 + Math.random() * 0.8, p: Math.random() * 10 }));
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: sprite(kind === 'leaves' ? 'leaves' : 'glow'),
      color: AMBIENT_COLOR[kind],
      size: kind === 'smoke' ? 1.6 : kind === 'leaves' ? 0.22 : kind === 'snow' ? 0.07 : 0.09,
      transparent: true,
      opacity: kind === 'smoke' ? 0.22 : 0.85,
      depthWrite: false,
      blending: kind === 'smoke' || kind === 'leaves' ? THREE.NormalBlending : THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    return { geo, mat, seeds };
  }, [n, kind]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame(() => {
    const t = performance.now() / 1000;
    const a = geo.attributes.position as THREE.BufferAttribute;
    // 雪慢慢往下落；金粉、火星、光点往上飘
    const rise = kind === 'embers' || kind === 'wisps' || kind === 'gold' ? 1 : kind === 'smoke' ? 0.3 : kind === 'snow' ? -0.8 : -1;
    seeds.forEach((s, i) => {
      const yy = (((s.y + rise * t * 0.25 * s.s) % 5) + 5) % 5;
      a.setXYZ(i, s.x + Math.sin(t * 0.4 * s.s + s.p) * 0.35, yy + 0.2, s.z + Math.cos(t * 0.3 * s.s + s.p) * 0.25);
    });
    a.needsUpdate = true;
    // 中奖时更亮
    const c = useSlotCine.getState();
    mat.opacity = (kind === 'smoke' ? 0.22 : 0.7) * (1 + c.light * 0.6);
  });
  if (n <= 0) return null;
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

/** 大奖：从机器上方落下的金币 / 竹叶 / 花瓣 / 火星（只在 BIG / MEGA / EPIC 时） */
export function WinShower({ vfx, quality }: { vfx: VFXProfile; quality: Quality }) {
  const reduced = prefersReducedMotion();
  const n = Math.round(vfx.shower * (quality === 'low' ? 0.45 : quality === 'medium' ? 0.75 : 1) * (reduced ? 0.25 : 1));
  const kind = vfx.showerKind;
  const { geo, mat, seeds } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const mat = new THREE.PointsMaterial({
      map: sprite(kind === 'coins' ? 'coins' : kind === 'leaves' ? 'leaves' : kind === 'petals' ? 'petals' : 'glow'),
      color: kind === 'embers' || kind === 'snowgold' ? vfx.winColor : '#ffffff',
      size: kind === 'coins' ? 0.2 : kind === 'embers' ? 0.12 : kind === 'snowgold' ? 0.14 : 0.24,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: kind === 'embers' || kind === 'snowgold' ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const seeds = Array.from({ length: n }, () => ({ x: (Math.random() - 0.5) * 4.2, z: FRONT_Z + 0.3 + Math.random() * 1.6, d: Math.random() * 1.4, v: 1.6 + Math.random() * 1.8, w: (Math.random() - 0.5) * 1.2 }));
    return { geo, mat, seeds };
  }, [n, kind, vfx.winColor]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame(() => {
    const c = useSlotCine.getState();
    const t = (performance.now() - c.showerAt) / 1000;
    const on = c.showerAt > 0 && t >= 0 && t < 4.5 && !c.skipped;
    mat.opacity = on ? Math.min(1, t * 4) * Math.min(1, (4.5 - t) / 1.2) : 0;
    if (!on) return;
    const a = geo.attributes.position as THREE.BufferAttribute;
    seeds.forEach((s, i) => {
      const tt = Math.max(0, t - s.d);
      const y = WINDOW_Y + 2.4 - s.v * tt - 0.6 * tt * tt;
      a.setXYZ(i, s.x + s.w * tt, y < 0 ? -10 : y, s.z);
    });
    a.needsUpdate = true;
  });
  if (n <= 0) return null;
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}
