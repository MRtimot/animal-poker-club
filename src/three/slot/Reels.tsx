// 转轮（纯画面）：每一列是一段弧面上的几块符号片（只画看得见的几块，滚动时换上下一个符号），
// 按“已经确定的停止位置”停下。转轮永远朝服务器 / 本地引擎给出的结果转：动画不决定任何结果。
// · 节奏与服务器共用 core/slot/timing.ts（每列停下的时刻、期待感、快速停止）
// · 断线重连 / 刷新：按开始转动的时刻继续转，到点停在同一个结果上；已经结束的一转直接显示结果
// · 减少动态效果：转速更慢、没有回弹与模糊
import { useEffect, useMemo, useRef } from 'react';
import { useSeason } from '../../store/seasonStore';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MachineConfig, SpinRecord } from '../../core/slot/types';
import { stopTimesFor } from '../../core/slot/timing';
import type { MachineLook } from '../../animation/slot/profiles';
import { useSlotCine } from '../../animation/slot/cineStore';
import { useGame } from '../../store/gameStore';
import { prefersReducedMotion } from '../../utils/reducedMotion';
import { symbolAtlas } from './symbolArt';

/** 一个符号片对应的角度（弧度）：越大弧面越弯 */
const PITCH = 0.42;

export interface ReelGeom {
  /** 符号格子的宽 / 高 */
  cellW: number;
  cellH: number;
  /** 列与列之间的间隔 */
  gap: number;
}

interface Run {
  spinId: string | null;
  p: number;
  v: number;
  /** 正在落位：从 (p0, v0, t0) 到 (p1, 0, t1) 的三次曲线 */
  land: { p0: number; v0: number; t0: number; p1: number; t1: number } | null;
  done: boolean;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

export function Reels({ machine, look, spin, restStops, geom, z = 0 }: { machine: MachineConfig; look: MachineLook; spin: SpinRecord | null; restStops: number[]; geom: ReelGeom; z?: number }) {
  const m = machine;
  const R = m.rows;
  const N = m.reels;
  const tiles = R + 2;
  const xmas = useSeason((st) => st.active === 'christmas');
  const atlas = useMemo(() => symbolAtlas(m.id, 256, xmas), [m.id, xmas]);
  const rho = geom.cellH / (2 * Math.sin(PITCH / 2));

  // 每块符号片：自己的材质（贴图共用同一张图集，只是偏移不同），方便单独高亮 / 变暗
  const reels = useMemo(() => {
    const geo = new THREE.PlaneGeometry(geom.cellW * 0.98, geom.cellH * 0.985);
    return Array.from({ length: N }, () =>
      Array.from({ length: tiles }, () => {
        const map = atlas.texture.clone();
        map.repeat.set(1 / atlas.cols, 1 / atlas.rows);
        const blur = atlas.blur.clone();
        blur.repeat.copy(map.repeat);
        const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.32, roughness: 0.55, metalness: 0.05 });
        return { geo, mat, map, blur, sym: -1, useBlur: false };
      }),
    );
  }, [N, tiles, atlas, geom.cellW, geom.cellH]);
  useEffect(
    () => () => {
      reels[0]?.[0]?.geo.dispose();
      for (const col of reels)
        for (const t of col) {
          t.mat.dispose();
          t.map.dispose();
          t.blur.dispose();
        }
    },
    [reels],
  );

  const meshes = useRef<(THREE.Mesh | null)[][]>(reels.map((c) => c.map(() => null)));
  const runs = useRef<Run[]>(Array.from({ length: N }, (_, k) => ({ spinId: null, p: restStops[k] ?? 0, v: 0, land: null, done: true })));
  const schedule = useRef<{ spinId: string; revealAt: number; stops: number[] } | null>(null);

  // 没有在转：直接停在结果上（刷新 / 重连后看到的就是权威结果，不重播）
  useEffect(() => {
    if (spin) return;
    runs.current.forEach((r, k) => {
      r.p = restStops[k] ?? 0;
      r.v = 0;
      r.land = null;
      r.done = true;
    });
  }, [spin, restStops]);

  const setTile = (k: number, i: number, symIndex: number, blurred: boolean) => {
    const t = reels[k][i];
    if (t.sym !== symIndex) {
      t.sym = symIndex;
      const ox = (symIndex % atlas.cols) / atlas.cols;
      const oy = 1 - (Math.floor(symIndex / atlas.cols) + 1) / atlas.rows;
      t.map.offset.set(ox, oy);
      t.blur.offset.set(ox, oy);
    }
    if (t.useBlur !== blurred) {
      t.useBlur = blurred;
      // 同一种贴图换来换去不会重新编译着色器（只是换了一张图）
      t.mat.map = blurred ? t.blur : t.map;
      t.mat.emissiveMap = t.mat.map;
    }
  };

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw);
    const now = Date.now() + useGame.getState().clockOffset;
    const reduced = prefersReducedMotion();
    const rp = look.reel;
    const speed = rp.speed * (reduced ? 0.55 : 1);
    const cine = useSlotCine.getState();
    const lit = cine.lit;
    const dim = cine.dim;

    // 新的一转 / 快速停止：重新计算每列停下的时刻
    let stopsAt: number[] | null = null;
    if (spin) {
      const key = `${spin.spinId}:${spin.revealAt}`;
      if (!schedule.current || `${schedule.current.spinId}:${schedule.current.revealAt}` !== key) {
        schedule.current = { spinId: spin.spinId, revealAt: spin.revealAt, stops: stopTimesFor(m, spin) };
        runs.current.forEach((r, k) => {
          if (r.spinId !== spin.spinId) {
            r.spinId = spin.spinId;
            r.land = null;
            // 这一转早就停好了（刷新 / 重连 / 回到页面）：直接显示结果，不重播
            if (now >= schedule.current!.stops[k] + rp.bounceMs) {
              r.p = spin.stops[k];
              r.v = 0;
              r.done = true;
              return;
            }
            r.done = false;
            // 很久以前就开始了（重连 / 刷新）：直接全速
            r.v = now - spin.startedAt > rp.accelMs ? speed : 0;
          } else if (r.land && !r.done) {
            // 快速停止：从现在的位置与速度重新落位
            r.land = null;
          }
        });
      }
      stopsAt = schedule.current.stops;
    }

    for (let k = 0; k < N; k++) {
      const r = runs.current[k];
      const L = m.strips[k].length;
      let blurred = false;
      if (spin && stopsAt && !r.done) {
        const target = spin.stops[k];
        const tStop = stopsAt[k];
        const t = now - spin.startedAt;
        const decel = Math.min(rp.decelMs, Math.max(80, tStop - spin.startedAt - 60));
        if (now >= tStop) {
          // 停下：回弹（机械的一下）
          const after = now - tStop;
          const bounce = reduced ? 0 : rp.bounce;
          const bms = rp.bounceMs;
          if (after >= bms || bounce === 0) {
            r.p = target;
            r.v = 0;
            r.done = true;
          } else {
            const x = after / bms;
            r.p = target - bounce * Math.sin(x * Math.PI * 1.5) * Math.exp(-x * 4.2);
            r.v = 0;
          }
        } else if (now >= tStop - decel || r.land) {
          if (!r.land) {
            const remaining = Math.max(1, tStop - now) / 1000;
            const v0 = Math.max(r.v, speed * 0.35);
            // 落在目标上：选一个让减速看起来自然的圈数（只能往前转，不倒转）
            const want = v0 * remaining * 0.55;
            const p1 = target + L * Math.floor((r.p - want - target) / L);
            r.land = { p0: r.p, v0, t0: now, p1, t1: tStop };
          }
          const { p0, v0, t0, p1, t1 } = r.land;
          const T = Math.max(0.001, (t1 - t0) / 1000);
          const x = Math.min(1, (now - t0) / (t1 - t0 || 1));
          // 三次 Hermite：起点速度 = 当前转速（向下），终点速度 = 0
          const h00 = 2 * x ** 3 - 3 * x ** 2 + 1;
          const h10 = x ** 3 - 2 * x ** 2 + x;
          const h01 = -2 * x ** 3 + 3 * x ** 2;
          r.p = h00 * p0 + h10 * T * -v0 + h01 * p1;
          r.v = Math.max(0, v0 * (1 - x));
          blurred = r.v > speed * 0.6 && rp.blur > 0.5 && !reduced;
        } else {
          // 转动：先往上抬一下（机械感），再加速到全速
          const windMs = rp.windup > 0 && !reduced ? 140 : 0;
          if (t < windMs) {
            r.p += rp.windup * Math.sin((t / windMs) * Math.PI) * dt * 6;
          } else {
            const a = Math.min(1, (t - windMs) / Math.max(1, rp.accelMs));
            r.v = speed * (a * a * (3 - 2 * a));
            r.p -= r.v * dt;
          }
          blurred = r.v > speed * 0.6 && rp.blur > 0.5 && !reduced;
        }
      }
      if (r.p < -L * 4 || r.p > L * 8) r.p = mod(r.p, L);

      // 摆放这一列看得见的符号片
      const top = Math.floor(r.p) - 1;
      for (let i = 0; i < tiles; i++) {
        const mesh = meshes.current[k][i];
        if (!mesh) continue;
        const j = top + i;
        const u = j - r.p - (R - 1) / 2;
        const a = u * PITCH;
        mesh.position.set(0, -rho * Math.sin(a), rho * Math.cos(a) - rho);
        mesh.rotation.set(a, 0, 0);
        const id = m.strips[k][mod(j, L)];
        setTile(k, i, atlas.index.get(id) ?? 0, blurred);
        // 高亮中奖的格子 / 其他格子变暗（只在停下后）
        const row = Math.round(j - r.p);
        const settled = r.done && Math.abs(j - r.p - row) < 0.02;
        const cell = settled && row >= 0 && row < R ? `${k},${row}` : null;
        const on = !!cell && lit.has(cell);
        const mat = reels[k][i].mat;
        const pulse = on ? 0.55 + 0.45 * Math.sin(performance.now() / 160) : 0;
        mat.emissiveIntensity = 0.32 + pulse * 0.9;
        const shade = on ? 1 : dim > 0 && settled ? 1 - dim * 0.62 : 1;
        mat.color.setScalar(shade);
      }
    }
  });

  const startX = -((N - 1) * (geom.cellW + geom.gap)) / 2;
  return (
    <group position={[0, 0, z]}>
      {reels.map((col, k) => (
        <group key={k} position={[startX + k * (geom.cellW + geom.gap), 0, 0]}>
          {col.map((t, i) => (
            <mesh
              key={i}
              ref={(el) => {
                meshes.current[k][i] = el;
              }}
              geometry={t.geo}
              material={t.mat}
            />
          ))}
        </group>
      ))}
    </group>
  );
}

/** 格子中心（在转轮组的坐标里，正中那一层的平面上），用于画中奖线 */
export function cellCenter(m: MachineConfig, geom: ReelGeom, reel: number, row: number): [number, number] {
  const startX = -((m.reels - 1) * (geom.cellW + geom.gap)) / 2;
  const rho = geom.cellH / (2 * Math.sin(PITCH / 2));
  const u = row - (m.rows - 1) / 2;
  return [startX + reel * (geom.cellW + geom.gap), -rho * Math.sin(u * PITCH)];
}
