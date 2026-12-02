// 老虎机 3D 场景：复用俱乐部房间、灯光、动物、镜头、气泡与失败演出；机器本身、转轮、粒子是老虎机自己的。
// 结果、余额、停止位置全部来自视图（服务器 / 本地控制器）；这里只负责画面。
import { useEffect, useMemo, useRef } from 'react';
import { useWinVfxColor } from '../season/tableCosmetics';
import { useMachineLook } from '../../animation/slot/useMachineLook';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { machineById } from '../../core/slot/machines';
import { SLOT_HOST_ID, type SlotView } from '../../core/slot/types';
import { useSlotCine } from '../../animation/slot/cineStore';
import { useDefeat } from '../../animation/defeat/defeatStore';
import { damp } from '../../animation/motion';
import { useFx } from '../../store/fxStore';
import { useGame } from '../../store/gameStore';
import { useSettings } from '../../store/settingsStore';
import { sound } from '../../audio/sound';
import { AnimalModel } from '../animals/AnimalModel';
import { GEO, mat } from '../animals/materials';
import { CameraRig } from '../camera/CameraRig';
import { Bursts } from '../effects/Bursts';
import { ClubEnvironment } from '../environment/ClubEnvironment';
import { SceneLights, sceneDim } from '../scenes/SceneLights';
import { yawToward } from '../scenes/SeatEntrance';
import { DefeatIsolationLight, useDefeatLook } from '../scenes/defeatStage';
import { DefeatFX, DefeatWarmup } from '../effects/DefeatFX';
import { BubbleAnchor } from '../blackjack/SeatPlates';
import { Cabinet } from './Cabinet';
import { Reels, cellCenter } from './Reels';
import { AmbientParticles, WinShower } from './SlotParticles';
import { FRONT_WORLD_Z, FRONT_Z, HOST_SCALE, MACHINE_Z, WINDOW_Y, machineFrame, slotLayout } from './layout';

/** 第一次坐下、还没转过时转轮停的位置（只是好看的初始画面） */
const restOf = (strips: readonly (readonly string[])[]) => strips.map((s, i) => (i * 7 + 3) % s.length);

/** 机器的补光（数量固定，只改亮度与颜色：显示 / 隐藏灯光会让所有材质重新编译） */
function MachineLights({ view }: { view: SlotView }) {
  const look = useMachineLook(view.machineId);
  const key = useRef<THREE.SpotLight>(null!);
  const win = useRef<THREE.PointLight>(null!);
  const rim = useRef<THREE.PointLight>(null!);
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, WINDOW_Y - 0.2, FRONT_WORLD_Z);
    return o;
  }, []);
  const lv = useRef({ win: 0, tension: 0 });
  useFrame((_, dt) => {
    const c = useSlotCine.getState();
    const L = look.lighting;
    lv.current.win = damp(lv.current.win, c.light, c.light > lv.current.win ? 6 : 1.5, dt);
    lv.current.tension = damp(lv.current.tension, c.tension, 2, dt);
    // 暗月：越转越暗（房间的环境光由 SceneLights 读取），其他机器只是略微变暗
    sceneDim.value = lv.current.tension * L.spinDim + lv.current.win * 0.15;
    key.current.color.set(L.key);
    key.current.intensity = 26 * L.keyIntensity * (1 + lv.current.win * 0.4);
    win.current.color.set(c.tier === 'big' || c.tier === 'mega' || c.tier === 'epic' ? L.bigWin : L.win);
    const t = performance.now() / 1000;
    win.current.intensity = lv.current.win * (8 + Math.sin(t * 6) * 2);
    rim.current.color.set(L.rim);
    rim.current.intensity = 10 * (0.7 + lv.current.tension * 0.8);
  });
  useEffect(
    () => () => {
      sceneDim.value = 0;
    },
    [],
  );
  return (
    <>
      <primitive object={target} />
      <spotLight ref={key} target={target} position={[0.6, 6.4, FRONT_WORLD_Z + 3.7]} angle={0.42} penumbra={0.7} decay={2} distance={16} />
      <pointLight ref={win} position={[0, WINDOW_Y, FRONT_WORLD_Z + 1.2]} distance={6} decay={2} intensity={0} />
      <pointLight ref={rim} position={[0, 3.6, MACHINE_Z - 2.3]} distance={8} decay={2} />
    </>
  );
}

/** 中奖线：逐条显示时画出这一条线（线状模式）；路数模式只高亮格子 */
function WinLine({ view, geomZ }: { view: SlotView; geomZ: number }) {
  const m = machineById(view.machineId);
  const f = machineFrame(m);
  const look = useMachineLook(view.machineId);
  const segs = useRef<(THREE.Mesh | null)[]>([]);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: look.theme.glow, transparent: true, opacity: 0.9, depthWrite: false }), [look.theme.glow]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    const c = useSlotCine.getState();
    const w = c.winIndex >= 0 ? c.wins[c.winIndex] : null;
    const pts = w && w.kind === 'line' && w.line !== undefined && m.lines[w.line] ? m.lines[w.line].map((row, reel) => cellCenter(m, f, reel, row)) : null;
    for (let i = 0; i < segs.current.length; i++) {
      const s = segs.current[i];
      if (!s) continue;
      if (!pts || i >= pts.length - 1) {
        s.visible = false;
        continue;
      }
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      s.visible = true;
      s.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
      s.rotation.set(0, 0, Math.atan2(y1 - y0, x1 - x0));
      s.scale.set(Math.hypot(x1 - x0, y1 - y0) + 0.04, 0.035, 1);
    }
    material.opacity = 0.65 + 0.3 * Math.sin(performance.now() / 120);
  });
  return (
    <group position={[0, WINDOW_Y, geomZ + 0.03]}>
      {Array.from({ length: m.reels - 1 }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            segs.current[i] = el;
          }}
          material={material}
          visible={false}
        >
          <planeGeometry args={[1, 1]} />
        </mesh>
      ))}
    </group>
  );
}

/** 失败演出：镜头跑到机器后面（从对面拍输家）时，机器暂时不画（否则会挡住镜头） */
function useOccluder(ref: React.MutableRefObject<THREE.Group | null>) {
  const { camera } = useThree();
  useFrame(() => {
    if (!ref.current) return;
    const d = useDefeat.getState();
    ref.current.visible = !(d.seq && camera.position.z < FRONT_WORLD_Z - 0.3 && Math.abs(camera.position.x) < 4);
  });
}

function Stool({ pos }: { pos: [number, number, number] }) {
  const leather = mat('#3a1416', { rough: 0.5, surface: 'leather' });
  const chrome = mat('#d8d8dc', { rough: 0.2, metal: 1 });
  return (
    <group position={[pos[0], 0, pos[2]]}>
      <mesh geometry={GEO.cyl} material={leather} position={[0, 0.62, 0]} scale={[0.5, 0.14, 0.5]} castShadow receiveShadow />
      <mesh geometry={GEO.cyl} material={chrome} position={[0, 0.3, 0]} scale={[0.06, 0.6, 0.06]} castShadow />
      <mesh geometry={GEO.cyl} material={chrome} position={[0, 0.02, 0]} scale={[0.36, 0.04, 0.36]} receiveShadow />
    </group>
  );
}

export function SlotScene({ view }: { view: SlotView }) {
  const quality = useSettings((s) => s.quality);
  const cameraMode = useGame((s) => s.cameraMode);
  const m = machineById(view.machineId);
  const look = useMachineLook(view.machineId);
  const vfxColor = useWinVfxColor();
  const f = machineFrame(m);
  const layout = useMemo(() => slotLayout(view.viewerId), [view.viewerId]);
  const me = layout.get(view.viewerId)!;
  const host = layout.get(SLOT_HOST_ID)!;
  const meLook = useDefeatLook(view.viewerId, me, layout);
  const hostLook = useDefeatLook(SLOT_HOST_ID, host, layout);
  // 动物看向转轮窗口（转动时）/ 看向对方（平时）
  const hostYaw = useMemo(() => yawToward(host, { ...me, seat: [0, 0, FRONT_WORLD_Z + 0.6] }), [host, me]);
  const meYaw = useMemo(() => yawToward(me, { ...host, seat: [0, 0, FRONT_WORLD_Z] }), [me, host]);
  const spinning = view.phase === 'spinning';
  const rest = useMemo(() => view.outcome?.stops ?? view.spin?.stops ?? restOf(m.strips), [view.outcome, view.spin, m.strips]);
  const machineRef = useRef<THREE.Group | null>(null);
  useOccluder(machineRef);

  useEffect(
    () => () => {
      useFx.getState().reset();
      sound.setBaseIntensity(0);
    },
    [],
  );

  const reelZ = FRONT_Z - 0.06;
  return (
    <>
      <SceneLights quality={quality} />
      <ClubEnvironment quality={quality} />
      <MachineLights view={view} />
      <group ref={machineRef} position={[0, 0, MACHINE_Z]}>
        <Cabinet machine={m} look={look} />
        <group position={[0, WINDOW_Y, 0]}>
          <Reels machine={m} look={look} spin={view.spin} restStops={rest} geom={{ cellW: f.cellW, cellH: f.cellH, gap: f.gap }} z={reelZ} />
        </group>
        <WinLine view={view} geomZ={reelZ} />
      </group>

      {/* 机器的动物：站在右前方，面向中心（与牌桌的庄家一样） */}
      <group position={host.seat} rotation={[0, host.angle + Math.PI, 0]} scale={HOST_SCALE}>
        <AnimalModel config={view.host.profile.animal} npc animKey={SLOT_HOST_ID} seed={31} thinking={spinning} lookYaw={spinning ? hostYaw : null} defeatLook={hostLook} />
      </group>
      <BubbleAnchor id={SLOT_HOST_ID} layout={host} dy={0.3} />

      {/* 自己：坐在机器左前方的高脚凳上 */}
      <Stool pos={me.seat} />
      <group position={me.seat} rotation={[0, me.angle + Math.PI, 0]}>
        <AnimalModel config={view.player.profile.animal} animKey={view.viewerId} seated seed={5} lookYaw={spinning ? meYaw : null} defeatLook={meLook} />
      </group>
      <BubbleAnchor id={view.viewerId} layout={me} />

      <group position={[0, 0, MACHINE_Z]}>
        <AmbientParticles vfx={look.vfx} quality={quality} />
        <WinShower vfx={vfxColor ? { ...look.vfx, winColor: vfxColor } : look.vfx} quality={quality} />
      </group>
      <Bursts density={quality === 'low' ? 0.4 : quality === 'medium' ? 0.7 : 1} />
      {/* 失败演出（与所有模式共用）：输家头顶的冷光、冲击的烟雾与粒子、处决时的头部 */}
      <DefeatIsolationLight layout={layout} />
      <DefeatFX layout={layout} />
      <DefeatWarmup />
      <CameraRig mode={cameraMode} layout={layout} preset="slot" />
    </>
  );
}
