// 五台机器的机身（纯画面）：同一套部件（机身、转轮窗口、玻璃、操作台、招牌），每台机器有自己的造型与灯光细节。
// 只用共享的几何体与缓存的材质（不会在切换机器时重新编译着色器）；会动的灯泡 / 灯条用自己的材质，只改亮度。
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MachineConfig, SlotMachineId } from '../../core/slot/types';
import type { MachineLook } from '../../animation/slot/profiles';
import { useSlotCine } from '../../animation/slot/cineStore';
import { prefersReducedMotion } from '../../utils/reducedMotion';
import { GEO, mat } from '../animals/materials';
import { FRONT_Z, MACHINE_DEPTH, WINDOW_Y, machineFrame } from './layout';
import { marqueeTexture } from './symbolArt';

/** 会动的灯：每台机器一组材质（缓存，切换时不重新创建） */
const glowMats = new Map<string, THREE.MeshStandardMaterial>();
function glowMat(key: string, color: string, base = 1.4) {
  let m = glowMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: '#111111', emissive: new THREE.Color(color), emissiveIntensity: base, roughness: 0.4 });
    m.userData.base = base;
    glowMats.set(key, m);
  }
  return m;
}
const marquees = new Map<SlotMachineId, THREE.MeshStandardMaterial>();
function marqueeMat(id: SlotMachineId) {
  let m = marquees.get(id);
  if (!m) {
    const t = marqueeTexture(id);
    m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.85, roughness: 0.5 });
    marquees.set(id, m);
  }
  return m;
}

type P3 = [number, number, number];
/** 半圆柱（只有上半部分）：拱形顶用，下半部分不会挡住转轮窗口 */
const HALF_DISC = new THREE.CylinderGeometry(1, 1, 1, 32, 1, false, -Math.PI / 2, Math.PI);
const Box = ({ p, s, m, r }: { p: P3; s: P3; m: THREE.Material; r?: P3 }) => <mesh geometry={GEO.box} material={m} position={p} scale={s} rotation={r} castShadow receiveShadow />;
const Cyl = ({ p, s, m, r }: { p: P3; s: P3; m: THREE.Material; r?: P3 }) => <mesh geometry={GEO.cyl} material={m} position={p} scale={s} rotation={r} castShadow />;

/** 机身外壳 + 转轮窗口四周的面板（窗口是空的，转轮在后面）+ 窗口里面的暗色底板 + 玻璃 */
function Shell({ m, look, children }: { m: MachineConfig; look: MachineLook; children?: React.ReactNode }) {
  const f = machineFrame(m);
  const t = look.theme;
  const body = mat(t.cabinet, { rough: 0.32, metal: 0.35 });
  const dark = mat(t.cabinetDark, { rough: 0.55, metal: 0.2 });
  const trim = mat(t.trim, { rough: 0.25, metal: 0.95 });
  const glass = mat(t.glass, { rough: 0.05, metal: 0.6, opacity: 0.08 });
  const W = f.bodyW;
  const H = f.bodyH;
  const D = MACHINE_DEPTH;
  const wx = f.windowW / 2 + 0.08;
  const wy = f.windowH / 2 + 0.08;
  // 前面板很厚（0.85）：转轮装在面板里的凹槽中，弧面上下两端退到后面也不会被机身挡住
  const panel = 0.85;
  const sideW = (W - wx * 2) / 2;
  const zp = FRONT_Z - panel / 2;
  const back = D - panel;
  return (
    <group>
      {/* 底座、机身后半部分、前面板（四块围出转轮窗口） */}
      <Box p={[0, 0.3, FRONT_Z - D / 2]} s={[W + 0.2, 0.6, D + 0.2]} m={dark} />
      <Box p={[0, (H + 0.6) / 2, FRONT_Z - panel - back / 2]} s={[W, H - 0.6, back]} m={body} />
      <Box p={[0, WINDOW_Y + wy + (H - (WINDOW_Y + wy)) / 2, zp]} s={[W, H - (WINDOW_Y + wy), panel]} m={body} />
      <Box p={[0, (0.6 + WINDOW_Y - wy) / 2, zp]} s={[W, WINDOW_Y - wy - 0.6, panel]} m={body} />
      {[-1, 1].map((sx) => (
        <Box key={sx} p={[sx * (wx + sideW / 2), WINDOW_Y, zp]} s={[sideW, wy * 2, panel]} m={body} />
      ))}
      {/* 窗口的金属边框 */}
      <Box p={[0, WINDOW_Y + wy, FRONT_Z + 0.01]} s={[wx * 2 + 0.1, 0.07, 0.06]} m={trim} />
      <Box p={[0, WINDOW_Y - wy, FRONT_Z + 0.01]} s={[wx * 2 + 0.1, 0.07, 0.06]} m={trim} />
      {[-1, 1].map((sx) => (
        <Box key={sx} p={[sx * wx, WINDOW_Y, FRONT_Z + 0.01]} s={[0.07, wy * 2 + 0.1, 0.06]} m={trim} />
      ))}
      {/* 凹槽里面：暗色的底板与内衬 */}
      <Box p={[0, WINDOW_Y, FRONT_Z - panel + 0.03]} s={[wx * 2, wy * 2, 0.04]} m={mat('#050506', { rough: 0.9 })} />
      {[-1, 1].map((sy) => (
        <Box key={sy} p={[0, WINDOW_Y + sy * (wy - 0.015), zp]} s={[wx * 2 - 0.02, 0.03, panel - 0.02]} m={dark} />
      ))}
      {/* 玻璃（很淡的反光） */}
      <mesh geometry={GEO.box} material={glass} position={[0, WINDOW_Y, FRONT_Z + 0.025]} scale={[wx * 2, wy * 2, 0.005]} />
      {/* 操作台：斜面 + 装饰按键 */}
      <group position={[0, 1.18, FRONT_Z + 0.22]} rotation={[-0.42, 0, 0]}>
        <Box p={[0, 0, 0]} s={[W - 0.1, 0.12, 0.62]} m={body} />
        <Box p={[0, 0.07, -0.29]} s={[W - 0.1, 0.03, 0.04]} m={trim} />
        {[-0.9, -0.55, -0.2].map((x, i) => (
          <Cyl key={i} p={[x * (W / 2.6), 0.08, 0.05]} s={[0.09, 0.05, 0.09]} m={glowMat(`${m.id}:btn`, t.glow, 0.6)} />
        ))}
      </group>
      {children}
    </group>
  );
}

/** 窗口四周的跑马灯泡（狮王 / 熊猫）：两组材质交替闪烁，中奖时全亮 */
function Bulbs({ m, look, count = 18, ringScale = 1 }: { m: MachineConfig; look: MachineLook; count?: number; ringScale?: number }) {
  const f = machineFrame(m);
  const a = glowMat(`${m.id}:bulbA`, look.theme.glow, 1.6);
  const b = glowMat(`${m.id}:bulbB`, look.theme.glow, 1.6);
  const pts = useMemo(() => {
    const out: P3[] = [];
    const w = (f.windowW / 2 + 0.22) * ringScale;
    const h = (f.windowH / 2 + 0.22) * ringScale;
    const per = 2 * (w + h);
    for (let i = 0; i < count; i++) {
      let d = (i / count) * per * 2;
      let x = 0;
      let y = 0;
      if (d < w * 2) ((x = -w + d), (y = h));
      else if ((d -= w * 2) < h * 2) ((x = w), (y = h - d));
      else if ((d -= h * 2) < w * 2) ((x = w - d), (y = -h));
      else ((d -= w * 2), (x = -w), (y = -h + d));
      out.push([x, WINDOW_Y + y, FRONT_Z + 0.05]);
    }
    return out;
  }, [f.windowW, f.windowH, count, ringScale]);
  return (
    <group>
      {pts.map((p, i) => (
        <mesh key={i} geometry={GEO.sphereLow} material={i % 2 ? a : b} position={p} scale={0.045} />
      ))}
    </group>
  );
}

/** 每帧更新会动的灯：转动时跑马、悬念时变快、中奖时全亮（减少动态效果：不闪，只变亮） */
function useMachineLights(id: SlotMachineId) {
  useFrame(() => {
    const c = useSlotCine.getState();
    const t = performance.now() / 1000;
    const calm = prefersReducedMotion();
    const spinning = c.phase === 'spinning' || c.phase === 'tease';
    const rate = c.phase === 'tease' ? 14 : spinning ? 7 : 1.6;
    const win = c.light;
    for (const [k, mm] of glowMats) {
      if (!k.startsWith(id + ':')) continue;
      const base = mm.userData.base as number;
      const kind = k.slice(id.length + 1);
      let level = 1;
      if (kind === 'bulbA' || kind === 'bulbB') {
        const phase = kind === 'bulbA' ? 0 : Math.PI;
        level = calm ? 0.8 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * rate + phase));
      } else if (kind === 'strip') level = calm ? 0.9 : spinning ? 0.6 + 0.4 * Math.sin(t * rate * 1.6) : 0.85 + 0.15 * Math.sin(t * 2);
      else if (kind === 'btn') level = spinning ? 1.6 : 0.8;
      mm.emissiveIntensity = base * (level + win * 1.6);
    }
  });
}

function Marquee({ id, w, y, h = 0.62 }: { id: SlotMachineId; w: number; y: number; h?: number }) {
  return <mesh geometry={GEO.box} material={marqueeMat(id)} position={[0, y, FRONT_Z - 0.02]} scale={[w, h, 0.04]} />;
}

// ───────────── 每台机器的造型 ─────────────

function RoyalLion({ m, look, leverRef }: { m: MachineConfig; look: MachineLook; leverRef: React.MutableRefObject<THREE.Group | null> }) {
  const f = machineFrame(m);
  const t = look.theme;
  const gold = mat(t.trim, { rough: 0.22, metal: 1 });
  const velvet = mat('#5a0c12', { rough: 0.95, surface: 'canvas' });
  const W = f.bodyW;
  return (
    <Shell m={m} look={look}>
      {/* 侧面的红丝绒嵌板与金色立柱 */}
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <Box p={[sx * (W / 2 + 0.01), 2.0, FRONT_Z - 0.55]} s={[0.02, 2.4, 0.8]} m={velvet} />
          <Cyl p={[sx * (W / 2 + 0.04), 2.0, FRONT_Z + 0.02]} s={[0.07, 2.9, 0.07]} m={gold} />
          <mesh geometry={GEO.sphereLow} material={gold} position={[sx * (W / 2 + 0.04), 3.48, FRONT_Z + 0.02]} scale={0.12} />
        </group>
      ))}
      {/* 拱形顶（只有上半圆，不挡窗口）+ 金色拱边 + 招牌 + 皇冠 */}
      <mesh geometry={HALF_DISC} material={mat(t.cabinet, { rough: 0.3, metal: 0.4 })} position={[0, f.bodyH, FRONT_Z - 0.45]} rotation={[-Math.PI / 2, 0, 0]} scale={[W / 2, 0.9, 0.78]} castShadow />
      <mesh geometry={GEO.halfTorus} material={gold} position={[0, f.bodyH, FRONT_Z + 0.02]} scale={[W / 2, 0.78, 0.6]} />
      <Marquee id={m.id} w={W * 0.8} y={f.bodyH + 0.3} h={0.44} />
      <group position={[0, f.bodyH + 0.86, FRONT_Z - 0.3]}>
        <Cyl p={[0, 0, 0]} s={[0.32, 0.16, 0.32]} m={gold} />
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} geometry={GEO.cone} material={gold} position={[Math.cos((i / 5) * Math.PI * 2) * 0.26, 0.18, Math.sin((i / 5) * Math.PI * 2) * 0.26]} scale={[0.08, 0.24, 0.08]} />
        ))}
        <mesh geometry={GEO.sphereLow} material={glowMat(`${m.id}:btn`, t.glow, 0.6)} position={[0, 0.16, 0]} scale={0.1} />
      </group>
      <Bulbs m={m} look={look} count={22} />
      {/* 拉杆（右侧）：转动时被拉下 */}
      <group position={[W / 2 + 0.16, 1.9, FRONT_Z - 0.4]}>
        <Cyl p={[0, 0, 0]} s={[0.16, 0.3, 0.16]} m={gold} r={[0, 0, Math.PI / 2]} />
        <group ref={leverRef}>
          <Cyl p={[0.1, 0.6, 0]} s={[0.035, 1.2, 0.035]} m={mat('#d8d8dc', { rough: 0.2, metal: 1 })} />
          <mesh geometry={GEO.sphere} material={mat('#9e1b1b', { rough: 0.25, metal: 0.2 })} position={[0.1, 1.24, 0]} scale={0.13} castShadow />
        </group>
      </group>
    </Shell>
  );
}

function FoxFortune({ m, look }: { m: MachineConfig; look: MachineLook }) {
  const f = machineFrame(m);
  const t = look.theme;
  const gold = mat(t.trim, { rough: 0.25, metal: 1 });
  const strip = glowMat(`${m.id}:strip`, '#9a6aff', 1.3);
  const W = f.bodyW;
  return (
    <Shell m={m} look={look}>
      {/* 两侧弯曲的紫色光柱 */}
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <Cyl p={[sx * (W / 2 + 0.06), 2.0, FRONT_Z - 0.2]} s={[0.12, 3.0, 0.12]} m={mat(t.cabinet, { rough: 0.3, metal: 0.5 })} />
          <Box p={[sx * (W / 2 + 0.06), 2.0, FRONT_Z - 0.06]} s={[0.04, 2.7, 0.04]} m={strip} />
        </group>
      ))}
      <Marquee id={m.id} w={W * 0.92} y={3.6} h={0.56} />
      {/* 弯月顶饰 + 狐耳 */}
      <mesh geometry={GEO.halfTorus} material={gold} position={[0, 3.95, FRONT_Z - 0.3]} rotation={[0, 0, 0]} scale={[0.55, 0.55, 2]} />
      <mesh geometry={GEO.sphere} material={glowMat(`${m.id}:moon`, '#f4ecc8', 1.2)} position={[0.18, 4.22, FRONT_Z - 0.32]} scale={0.26} />
      <mesh geometry={GEO.sphere} material={mat(t.cabinet, { rough: 0.4 })} position={[0.3, 4.3, FRONT_Z - 0.28]} scale={0.22} />
      {[-1, 1].map((sx) => (
        <mesh key={sx} geometry={GEO.cone} material={mat('#c8501a', { rough: 0.5 })} position={[sx * (W / 2 - 0.25), 3.98, FRONT_Z - 0.4]} rotation={[0, 0, sx * -0.25]} scale={[0.22, 0.55, 0.12]} castShadow />
      ))}
      <Box p={[0, 3.3, FRONT_Z + 0.01]} s={[W - 0.1, 0.05, 0.04]} m={strip} />
      <Box p={[0, 1.42, FRONT_Z + 0.01]} s={[W - 0.1, 0.05, 0.04]} m={strip} />
    </Shell>
  );
}

function PandaBamboo({ m, look }: { m: MachineConfig; look: MachineLook }) {
  const f = machineFrame(m);
  const t = look.theme;
  const jade = mat('#2f8a5e', { rough: 0.25, metal: 0.2 });
  const bamboo = mat('#5c8a3a', { rough: 0.6 });
  const node = mat('#3a5a22', { rough: 0.6 });
  const W = f.bodyW;
  return (
    <Shell m={m} look={look}>
      {/* 两侧竹竿（带竹节）与竹叶 */}
      {[-1, 1].map((sx) => (
        <group key={sx}>
          {[0, 1].map((k) => (
            <group key={k}>
              <Cyl p={[sx * (W / 2 + 0.08 + k * 0.16), 2.05, FRONT_Z - 0.1 - k * 0.2]} s={[0.06, 4.1 - k * 0.5, 0.06]} m={bamboo} />
              {[0.6, 1.4, 2.2, 3.0, 3.7].slice(0, 5 - k).map((y) => (
                <Cyl key={y} p={[sx * (W / 2 + 0.08 + k * 0.16), y, FRONT_Z - 0.1 - k * 0.2]} s={[0.07, 0.04, 0.07]} m={node} />
              ))}
            </group>
          ))}
          {[3.2, 3.9].map((y, i) => (
            <mesh key={y} geometry={GEO.sphereLow} material={mat('#4ab886', { rough: 0.6 })} position={[sx * (W / 2 + 0.3), y, FRONT_Z - 0.1]} rotation={[0, 0, sx * (0.6 + i * 0.4)]} scale={[0.32, 0.05, 0.12]} />
          ))}
        </group>
      ))}
      {/* 翡翠镶边（金色窗框外面再一圈） */}
      <Box p={[0, WINDOW_Y + f.windowH / 2 + 0.2, FRONT_Z + 0.015]} s={[f.windowW + 0.42, 0.06, 0.04]} m={jade} />
      <Box p={[0, WINDOW_Y - f.windowH / 2 - 0.2, FRONT_Z + 0.015]} s={[f.windowW + 0.42, 0.06, 0.04]} m={jade} />
      {[-1, 1].map((sx) => (
        <Box key={sx} p={[sx * (f.windowW / 2 + 0.2), WINDOW_Y, FRONT_Z + 0.015]} s={[0.06, f.windowH + 0.46, 0.04]} m={jade} />
      ))}
      <Marquee id={m.id} w={W * 0.86} y={3.62} h={0.52} />
      {/* 灯笼顶饰 */}
      <group position={[0, 4.15, FRONT_Z - 0.3]}>
        <mesh geometry={GEO.sphere} material={glowMat(`${m.id}:moon`, '#ffcf6a', 0.9)} scale={[0.3, 0.26, 0.3]} />
        <Cyl p={[0, 0.27, 0]} s={[0.12, 0.05, 0.12]} m={mat(t.trim, { rough: 0.25, metal: 1 })} />
        <Cyl p={[0, -0.27, 0]} s={[0.12, 0.05, 0.12]} m={mat(t.trim, { rough: 0.25, metal: 1 })} />
      </group>
      <Bulbs m={m} look={look} count={16} ringScale={1.08} />
    </Shell>
  );
}

function TigerRush({ m, look }: { m: MachineConfig; look: MachineLook }) {
  const f = machineFrame(m);
  const steel = mat('#2a2c32', { rough: 0.35, metal: 0.9 });
  const strip = glowMat(`${m.id}:strip`, '#ff3a2a', 1.6);
  const W = f.bodyW;
  return (
    <Shell m={m} look={look}>
      {/* 棱角分明的侧翼与红色灯条 */}
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <Box p={[sx * (W / 2 + 0.12), 2.1, FRONT_Z - 0.35]} s={[0.24, 3.2, 0.7]} m={steel} r={[0, 0, sx * 0.05]} />
          <Box p={[sx * (W / 2 + 0.25), 2.1, FRONT_Z - 0.0]} s={[0.035, 3.0, 0.035]} m={strip} r={[0, 0, sx * 0.05]} />
          <mesh geometry={GEO.cyl} material={mat('#0a0a0c', { rough: 0.9 })} position={[sx * (W / 2 - 0.3), 1.0, FRONT_Z + 0.02]} rotation={[Math.PI / 2, 0, 0]} scale={[0.16, 0.02, 0.16]} />
        </group>
      ))}
      {/* 楔形顶 + 爪痕 */}
      <Box p={[0, 3.78, FRONT_Z - 0.4]} s={[W + 0.3, 0.9, 0.5]} m={steel} r={[0.18, 0, 0]} />
      <Marquee id={m.id} w={W * 0.9} y={3.6} h={0.5} />
      {[-0.35, 0, 0.35].map((x) => (
        <Box key={x} p={[x, 4.12, FRONT_Z - 0.18]} s={[0.07, 0.42, 0.04]} m={strip} r={[0, 0, -0.35]} />
      ))}
      <Box p={[0, 3.32, FRONT_Z + 0.01]} s={[W, 0.04, 0.04]} m={strip} />
      <Box p={[0, 1.42, FRONT_Z + 0.01]} s={[W, 0.04, 0.04]} m={strip} />
    </Shell>
  );
}

function DarkMoon({ m, look }: { m: MachineConfig; look: MachineLook }) {
  const f = machineFrame(m);
  const t = look.theme;
  const silver = mat(t.trim, { rough: 0.3, metal: 1 });
  const W = f.bodyW;
  return (
    <Shell m={m} look={look}>
      {/* 尖拱顶 + 血月 */}
      <mesh geometry={GEO.cone} material={mat(t.cabinet, { rough: 0.35, metal: 0.3 })} position={[0, 4.25, FRONT_Z - 0.55]} scale={[W / 2 + 0.05, 1.8, 0.5]} castShadow />
      <mesh geometry={GEO.cyl} material={glowMat(`${m.id}:moon`, '#ff2a36', 1.1)} position={[0, 4.1, FRONT_Z - 0.18]} rotation={[Math.PI / 2, 0, 0]} scale={[0.42, 0.04, 0.42]} />
      <mesh geometry={GEO.torusThin} material={silver} position={[0, 4.1, FRONT_Z - 0.15]} scale={[0.46, 0.46, 1]} />
      <Marquee id={m.id} w={W * 0.88} y={3.55} h={0.48} />
      {/* 两侧：哥特立柱与蜡烛 */}
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <Box p={[sx * (W / 2 + 0.05), 2.1, FRONT_Z - 0.2]} s={[0.14, 3.6, 0.14]} m={silver} />
          <mesh geometry={GEO.cone} material={silver} position={[sx * (W / 2 + 0.05), 4.1, FRONT_Z - 0.2]} scale={[0.1, 0.5, 0.1]} />
          <Cyl p={[sx * (W / 2 + 0.38), 1.6, FRONT_Z + 0.1]} s={[0.07, 0.5, 0.07]} m={mat('#d8d0c8', { rough: 0.7 })} />
          <mesh geometry={GEO.sphereLow} material={glowMat(`${m.id}:flame`, '#ff8a4a', 2.2)} position={[sx * (W / 2 + 0.38), 1.92, FRONT_Z + 0.1]} scale={[0.04, 0.08, 0.04]} />
          <Cyl p={[sx * (W / 2 + 0.38), 1.34, FRONT_Z + 0.1]} s={[0.14, 0.04, 0.14]} m={silver} />
        </group>
      ))}
      <Box p={[0, 3.3, FRONT_Z + 0.01]} s={[W, 0.03, 0.04]} m={glowMat(`${m.id}:strip`, '#a5121f', 1.2)} />
    </Shell>
  );
}

/** 一台机器（机身 + 灯光动画 + 拉杆）；转轮由调用者放在窗口里 */
export function Cabinet({ machine, look }: { machine: MachineConfig; look: MachineLook }) {
  const lever = useRef<THREE.Group | null>(null);
  const spinId = useRef<string | null>(null);
  const pulledAt = useRef(0);
  useMachineLights(machine.id);
  useFrame(() => {
    const c = useSlotCine.getState();
    if (c.spinId && c.spinId !== spinId.current && c.phase === 'spinning') {
      spinId.current = c.spinId;
      pulledAt.current = performance.now();
    }
    if (!lever.current) return;
    const x = (performance.now() - pulledAt.current) / 650;
    lever.current.rotation.x = x < 1 ? Math.sin(Math.min(1, x) * Math.PI) * 0.9 : 0;
  });
  useEffect(() => () => void (lever.current = null), []);
  switch (machine.id) {
    case 'royal-lion':
      return <RoyalLion m={machine} look={look} leverRef={lever} />;
    case 'fox-fortune':
      return <FoxFortune m={machine} look={look} />;
    case 'panda-bamboo':
      return <PandaBamboo m={machine} look={look} />;
    case 'tiger-rush':
      return <TigerRush m={machine} look={look} />;
    case 'dark-moon':
      return <DarkMoon m={machine} look={look} />;
  }
}
