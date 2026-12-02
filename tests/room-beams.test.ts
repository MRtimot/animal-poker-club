// 小木屋天花板横梁不能挡住俯视镜头：以前横梁在 11 的高度，电脑窄窗口（12.4）与手机竖屏（13.6）的俯视镜头
// 在横梁上方往下看，横梁正好横在画面中间。现在横梁贴在天花板下方，底面必须高于所有自动镜头。
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('房间横梁与镜头', () => {
  it('BEAM-01 横梁底面高于所有俯视镜头与进场镜头，且在天花板下方', () => {
    const env = read('src/three/environment/ClubEnvironment.tsx');
    const roomH = Number(env.match(/const ROOM_H = ([\d.]+);/)![1]);
    const beamY = roomH - Number(env.match(/export const BEAM_Y = ROOM_H - ([\d.]+);/)![1]);
    const beamHalf = 0.45 / 2;
    expect(env).toMatch(/position=\{\[0, BEAM_Y, 0\]\}[^\n]*scale=\{\[ROOM_R \* 2, 0\.45, 0\.5\]\}/);
    const rig = read('src/three/camera/CameraRig.tsx');
    const heights = [
      ...rig.match(/const h = ([^;]+);/)![1].matchAll(/([\d.]+)/g),
      ...rig.match(/tmpPos\.set\(0, (portrait \? [^,]+),/)![1].matchAll(/([\d.]+)/g),
    ].map((m) => Number(m[1]));
    const intro = Number(rig.match(/base\.current\.set\(0, ([\d.]+),/)![1]);
    const highest = Math.max(...heights, intro);
    expect(highest).toBeGreaterThanOrEqual(13.6);
    expect(beamY - beamHalf).toBeGreaterThan(highest);
    expect(beamY + beamHalf).toBeLessThan(roomH);
  });
});
