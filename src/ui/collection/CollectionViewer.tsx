// 收藏的 3D 预览（只在打开动物 / 装扮 / 表情物品时才加载）：自己的动物穿上这件圣诞装（或换成这只圣诞动物），
// 可以拖动旋转、缩放，播放待机 / 胜利 / 圣诞动作；背景是小小的雪夜。关闭时整个画布一起释放。
import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { AnimalModel } from '../../three/animals/AnimalModel';
import { christmasOutfitFor } from '../../three/season/seasonalLook';
import { useProfile } from '../../store/profileStore';
import type { ItemEffect } from '../../core/season/collection';
import type { AnimName } from '../../store/fxStore';
import { prefersReducedMotion } from '../../utils/reducedMotion';
import { XMAS_EMOTE_BY_EMOJI } from '../../core/season/christmasEmotes';
import { useT } from '../../i18n';

function Snow() {
  const ref = useRef<THREE.Points>(null);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const { geo, mat, base } = useMemo(() => {
    const n = 220;
    const base = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      base[i * 3] = (Math.random() - 0.5) * 6;
      base[i * 3 + 1] = Math.random() * 4;
      base[i * 3 + 2] = -1.5 - Math.random() * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    const mat = new THREE.PointsMaterial({ color: '#f4f6ff', size: 0.035, transparent: true, opacity: 0.85, depthWrite: false });
    return { geo, mat, base };
  }, []);
  useFrame(({ clock }) => {
    const a = geo.attributes.position as THREE.BufferAttribute;
    const t = clock.elapsedTime * (reduced ? 0.15 : 0.5);
    for (let i = 0; i < a.count; i++) {
      const y = (((base[i * 3 + 1] - t * (0.6 + (i % 7) * 0.08)) % 4) + 4) % 4;
      a.setXYZ(i, base[i * 3] + Math.sin(t + i) * 0.1, y - 0.2, base[i * 3 + 2]);
    }
    a.needsUpdate = true;
  });
  return <points ref={ref} geometry={geo} material={mat} />;
}

export default function CollectionViewer({ effect }: { effect: ItemEffect }) {
  const t = useT();
  const mine = useProfile((s) => s.animal);
  const config = useMemo(() => {
    if (effect.kind === 'animal') return christmasOutfitFor({ ...mine, species: effect.species });
    if (effect.kind === 'outfit') return { ...mine, ...effect.patch };
    return mine;
  }, [effect, mine]);
  const [anim, setAnim] = useState<{ name: AnimName; start: number } | null>(null);
  // 动画的开始时间是秒（与 AnimalModel 读取的 performance.now() / 1000 一致）
  const play = (name: AnimName) => setAnim({ name, start: performance.now() / 1000 });
  const emoteAnim = effect.kind === 'emote' ? XMAS_EMOTE_BY_EMOJI.get(effect.emoji)?.animation : undefined;
  return (
    <div className="xc-viewer">
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 1.3, 3.4], fov: 38 }} gl={{ antialias: true, powerPreference: 'low-power' }}>
        <color attach="background" args={['#0b1224']} />
        <fog attach="fog" args={['#0b1224', 4, 9]} />
        <hemisphereLight args={['#c8d4ff', '#2a1810', 0.6]} />
        <spotLight position={[2, 4, 3]} angle={0.5} penumbra={0.7} intensity={40} color="#ffd8a8" />
        <pointLight position={[-2, 1.5, 1]} intensity={6} color="#9fb4ff" />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
          <circleGeometry args={[1.4, 40]} />
          <meshStandardMaterial color="#e8eef8" roughness={0.9} />
        </mesh>
        <AnimalModel config={config} anim={anim} seed={7} />
        <Snow />
        <OrbitControls enablePan={false} minDistance={2.2} maxDistance={5.5} target={[0, 0.9, 0]} maxPolarAngle={Math.PI * 0.55} />
      </Canvas>
      <div className="xc-viewer-actions" role="group" aria-label={t('collection.xmas.previewActions')}>
        <button type="button" onClick={() => setAnim(null)}>
          {t('collection.xmas.idle')}
        </button>
        <button type="button" onClick={() => play('xmasVictory')}>
          {t('collection.xmas.victory')}
        </button>
        <button type="button" onClick={() => play('xmasGreet')}>
          {t('collection.xmas.greet')}
        </button>
        {emoteAnim && (
          <button type="button" onClick={() => play(emoteAnim)}>
            {t('collection.xmas.playEmote')}
          </button>
        )}
      </div>
    </div>
  );
}
