// 老虎机大厅的 3D 场景：五台机器沿弧线排开，镜头缓缓滑向选中的那一台（灯光随之改变），机器的动物站在它旁边。
// 只是展示：没有转动、没有结果。灯的数量固定，切换机器只改位置与颜色（不重新编译着色器）。
import { useEffect, useMemo, useRef } from 'react';
import { useSeason } from '../../store/seasonStore';
import { machineLook } from '../../animation/slot/profiles';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { machineById } from '../../core/slot/machines';
import { slotHostProfile } from '../../core/slot/hosts';
import { resetSlotCine } from '../../animation/slot/cineStore';
import { smoothDamp } from '../../animation/motion';
import { useGame } from '../../store/gameStore';
import { useSettings } from '../../store/settingsStore';
import { prefersReducedMotion } from '../../utils/reducedMotion';
import { AnimalModel } from '../animals/AnimalModel';
import { ClubEnvironment } from '../environment/ClubEnvironment';
import { SceneLights } from '../scenes/SceneLights';
import { Cabinet } from './Cabinet';
import { Reels } from './Reels';
import { AmbientParticles } from './SlotParticles';
import { FRONT_Z, HUB_ORDER, WINDOW_Y, hubSpot, machineFrame } from './layout';

const CENTER = new THREE.Vector3(0, 0, 6.8);

function HubCamera() {
  const { camera, size } = useThree();
  const pick = useGame((s) => s.slotPick);
  const vel = useRef({ px: { v: 0 }, py: { v: 0 }, pz: { v: 0 }, lx: { v: 0 }, ly: { v: 0 }, lz: { v: 0 } });
  const look = useRef(new THREE.Vector3(0, 2.2, 0));
  const pos = useRef(new THREE.Vector3(0, 6, 14));
  // 竖屏：下面是机器卡片与介绍面板，把画面中心往上移（选中的机器出现在顶栏与卡片之间）；离开大厅时恢复
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const portrait = size.width / size.height < 0.9;
    if (portrait) cam.setViewOffset(size.width, size.height, 0, Math.round(size.height * 0.16), size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  useEffect(
    () => () => {
      const cam = camera as THREE.PerspectiveCamera;
      cam.clearViewOffset();
      cam.updateProjectionMatrix();
    },
    [camera],
  );
  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw);
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const portrait = aspect < 0.9;
    const wantFov = portrait ? 62 : 44;
    if (Math.abs(cam.fov - wantFov) > 0.05) {
      cam.fov += (wantFov - cam.fov) * Math.min(1, dt * 4);
      cam.updateProjectionMatrix();
    }
    const i = Math.max(0, HUB_ORDER.indexOf(pick));
    const s = hubSpot(i);
    const target = new THREE.Vector3(s.pos[0], WINDOW_Y - 0.1, s.pos[2]);
    const dir = target.clone().sub(CENTER).setY(0).normalize();
    // 选中的机器在画面中间偏上（下面留给界面）；竖屏离得更远，看得到整台机器
    const back = portrait ? 4.2 : 5.6;
    const want = target.clone().sub(dir.clone().multiplyScalar(back + (portrait ? 2.9 : 0))).setY(portrait ? 3.5 : 3.1);
    const t = performance.now() / 1000;
    if (!prefersReducedMotion()) want.x += Math.sin(t * 0.3) * 0.12;
    const lookAt = target.clone().add(new THREE.Vector3(0, portrait ? -0.55 : -0.25, 0));
    const V = vel.current;
    const sm = 0.55;
    pos.current.set(smoothDamp(pos.current.x, want.x, V.px, sm, dt), smoothDamp(pos.current.y, want.y, V.py, sm, dt), smoothDamp(pos.current.z, want.z, V.pz, sm, dt));
    look.current.set(smoothDamp(look.current.x, lookAt.x, V.lx, sm * 0.8, dt), smoothDamp(look.current.y, lookAt.y, V.ly, sm * 0.8, dt), smoothDamp(look.current.z, lookAt.z, V.lz, sm * 0.8, dt));
    camera.position.copy(pos.current);
    camera.lookAt(look.current);
  });
  return null;
}

/** 跟着选中机器的聚光与补光（数量固定，只改位置与颜色） */
function HubLights() {
  const pick = useGame((s) => s.slotPick);
  const spot = useRef<THREE.SpotLight>(null!);
  const fill = useRef<THREE.PointLight>(null!);
  const target = useMemo(() => new THREE.Object3D(), []);
  const at = useRef(new THREE.Vector3(0, WINDOW_Y, -2.2));
  const color = useRef(new THREE.Color('#ffffff'));
  useFrame((_, dt) => {
    const i = Math.max(0, HUB_ORDER.indexOf(pick));
    const s = hubSpot(i);
    at.current.lerp(new THREE.Vector3(s.pos[0], WINDOW_Y, s.pos[2]), Math.min(1, dt * 4));
    target.position.copy(at.current);
    const dir = at.current.clone().sub(CENTER).setY(0).normalize();
    spot.current.position.copy(at.current.clone().sub(dir.clone().multiplyScalar(4)).setY(7));
    color.current.lerp(new THREE.Color(machineLook(pick, useSeason.getState().active).lighting.key), Math.min(1, dt * 3));
    spot.current.color.copy(color.current);
    fill.current.position.copy(at.current.clone().sub(dir.clone().multiplyScalar(2.2)).setY(2.4));
    fill.current.color.copy(new THREE.Color(machineLook(pick, useSeason.getState().active).theme.glow));
  });
  return (
    <>
      <primitive object={target} />
      <spotLight ref={spot} target={target} angle={0.38} penumbra={0.75} decay={2} distance={18} intensity={60} />
      <pointLight ref={fill} distance={7} decay={2} intensity={6} />
    </>
  );
}

export function SlotHubScene() {
  const quality = useSettings((s) => s.quality);
  const pick = useGame((s) => s.slotPick);
  useEffect(() => {
    resetSlotCine();
    return () => resetSlotCine();
  }, []);
  const spots = useMemo(() => HUB_ORDER.map((id, i) => ({ id, ...hubSpot(i) })), []);
  const host = slotHostProfile(pick);
  const pickSpot = spots[Math.max(0, HUB_ORDER.indexOf(pick))];
  const hostPos = useMemo(() => {
    const dir = new THREE.Vector3(pickSpot.pos[0], 0, pickSpot.pos[2]).sub(CENTER).setY(0).normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const f = machineFrame(machineById(pick));
    const p = new THREE.Vector3(...pickSpot.pos).add(side.multiplyScalar(f.bodyW / 2 + 0.75)).sub(dir.multiplyScalar(1.1));
    return { p: [p.x, 0.08, p.z] as [number, number, number], yaw: Math.atan2(CENTER.x - p.x, CENTER.z - p.z) };
  }, [pick, pickSpot]);
  return (
    <>
      <SceneLights quality={quality} />
      <ClubEnvironment quality={quality} />
      <HubLights />
      {spots.map((s) => {
        const m = machineById(s.id);
        const f = machineFrame(m);
        const look = machineLook(s.id, useSeason.getState().active);
        return (
          <group key={s.id} position={s.pos} rotation={[0, s.yaw, 0]}>
            <Cabinet machine={m} look={look} />
            <group position={[0, WINDOW_Y, 0]}>
              <Reels machine={m} look={look} spin={null} restStops={m.strips.map((st, k) => (k * 5 + 2) % st.length)} geom={{ cellW: f.cellW, cellH: f.cellH, gap: f.gap }} z={FRONT_Z - 0.06} />
            </group>
          </group>
        );
      })}
      <group key={pick} position={hostPos.p} rotation={[0, hostPos.yaw, 0]} scale={1.08}>
        <AnimalModel config={host.profile.animal} npc animKey={`hub-${pick}`} seed={11} />
      </group>
      <group position={pickSpot.pos} rotation={[0, pickSpot.yaw, 0]}>
        <AmbientParticles key={pick} vfx={machineLook(pick, useSeason.getState().active).vfx} quality={quality === 'ultra' ? 'high' : quality} />
      </group>
      <HubCamera />
    </>
  );
}
