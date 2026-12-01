// 老虎机符号的美术（Canvas 程序化绘制，没有任何外部图片）：每台机器一张图集（atlas）+ 一张竖向模糊的图集（转动时的动态模糊）。
// 同一种符号在不同机器上画法不同（字母、底色、边框、光泽都跟着机器的主题走）。纯视觉：不影响符号身份或结果。
import * as THREE from 'three';
import { machineById } from '../../core/slot/machines';
import type { SlotMachineId, SymbolDef } from '../../core/slot/types';
import { LOOKS } from '../../animation/slot/profiles';

type G = CanvasRenderingContext2D;
const SERIF = 'Georgia, "Times New Roman", "Songti SC", serif';
const SANS = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';

const TAU = Math.PI * 2;

function path(g: G, pts: [number, number][]) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

/** 金属渐变（金 / 银 / 红铜） */
function metal(g: G, x0: number, y0: number, x1: number, y1: number, kind: 'gold' | 'silver' | 'red' | 'jade' = 'gold') {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  const stops: Record<typeof kind, string[]> = {
    gold: ['#fff4c2', '#f1c75a', '#b07a1c', '#ffe08a', '#8a5a12'],
    silver: ['#ffffff', '#c9ccd6', '#7d808c', '#e8eaf0', '#55586a'],
    red: ['#ffb4a0', '#e0392b', '#7a0d0d', '#ff6a4a', '#4a0606'],
    jade: ['#e4fff0', '#6fd0a0', '#1d7a4e', '#a6f0c4', '#0f4a2e'],
  };
  stops[kind].forEach((c, i, a) => gr.addColorStop(i / (a.length - 1), c));
  return gr;
}

function glow(g: G, color: string, blur: number, fn: () => void) {
  g.save();
  g.shadowColor = color;
  g.shadowBlur = blur;
  fn();
  g.restore();
}

/** 切面宝石 */
function gem(g: G, cx: number, cy: number, r: number, base: string, light: string, dark: string) {
  const top: [number, number][] = [
    [cx - r * 0.62, cy - r * 0.55],
    [cx + r * 0.62, cy - r * 0.55],
    [cx + r, cy - r * 0.12],
    [cx, cy + r],
    [cx - r, cy - r * 0.12],
  ];
  glow(g, 'rgba(0,0,0,0.45)', r * 0.25, () => {
    path(g, top);
    g.fillStyle = base;
    g.fill();
  });
  // 切面
  const facets: [[number, number][], string][] = [
    [[[cx - r * 0.62, cy - r * 0.55], [cx - r * 0.2, cy - r * 0.12], [cx - r, cy - r * 0.12]], light],
    [[[cx - r * 0.62, cy - r * 0.55], [cx + r * 0.62, cy - r * 0.55], [cx + r * 0.2, cy - r * 0.12], [cx - r * 0.2, cy - r * 0.12]], light],
    [[[cx + r * 0.62, cy - r * 0.55], [cx + r, cy - r * 0.12], [cx + r * 0.2, cy - r * 0.12]], base],
    [[[cx - r, cy - r * 0.12], [cx - r * 0.2, cy - r * 0.12], [cx, cy + r]], base],
    [[[cx - r * 0.2, cy - r * 0.12], [cx + r * 0.2, cy - r * 0.12], [cx, cy + r]], light],
    [[[cx + r * 0.2, cy - r * 0.12], [cx + r, cy - r * 0.12], [cx, cy + r]], dark],
  ];
  for (const [pts, c] of facets) {
    path(g, pts);
    g.fillStyle = c;
    g.globalAlpha = 0.85;
    g.fill();
    g.globalAlpha = 1;
  }
  path(g, top);
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = r * 0.04;
  g.stroke();
  // 高光
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath();
  g.ellipse(cx - r * 0.3, cy - r * 0.38, r * 0.16, r * 0.07, -0.3, 0, TAU);
  g.fill();
}

function coin(g: G, cx: number, cy: number, r: number, emblem: string, kind: 'gold' | 'silver' = 'gold') {
  glow(g, 'rgba(0,0,0,0.5)', r * 0.3, () => {
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fillStyle = metal(g, cx - r, cy - r, cx + r, cy + r, kind);
    g.fill();
  });
  g.beginPath();
  g.arc(cx, cy, r * 0.8, 0, TAU);
  g.lineWidth = r * 0.06;
  g.strokeStyle = kind === 'gold' ? 'rgba(120,70,10,0.7)' : 'rgba(60,60,80,0.7)';
  g.stroke();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r * 0.88, cy + Math.sin(a) * r * 0.88);
    g.lineTo(cx + Math.cos(a) * r * 0.97, cy + Math.sin(a) * r * 0.97);
    g.lineWidth = r * 0.03;
    g.stroke();
  }
  g.fillStyle = kind === 'gold' ? '#7a4a0a' : '#3a3c4a';
  g.font = `bold ${r * 0.95}px ${SERIF}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(emblem, cx, cy + r * 0.05);
}

function crown(g: G, cx: number, cy: number, s: number) {
  const w = s * 0.9;
  const h = s * 0.62;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const pts: [number, number][] = [
    [x, y + h],
    [x, y + h * 0.25],
    [x + w * 0.22, y + h * 0.55],
    [x + w * 0.5, y],
    [x + w * 0.78, y + h * 0.55],
    [x + w, y + h * 0.25],
    [x + w, y + h],
  ];
  glow(g, 'rgba(0,0,0,0.5)', s * 0.12, () => {
    path(g, pts);
    g.fillStyle = metal(g, x, y, x + w, y + h);
    g.fill();
  });
  g.fillStyle = metal(g, x, y + h, x + w, y + h * 1.2);
  g.fillRect(x - w * 0.04, y + h * 0.86, w * 1.08, h * 0.22);
  for (const [px, py, c] of [
    [x + w * 0.5, y + h * 0.62, '#c0142a'],
    [x + w * 0.2, y + h * 0.78, '#1a5ad0'],
    [x + w * 0.8, y + h * 0.78, '#1a9a50'],
  ] as const) {
    g.beginPath();
    g.arc(px, py, s * 0.055, 0, TAU);
    g.fillStyle = c;
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath();
    g.arc(px - s * 0.015, py - s * 0.015, s * 0.018, 0, TAU);
    g.fill();
  }
  for (const [px, py] of [
    [x, y + h * 0.25],
    [x + w * 0.5, y],
    [x + w, y + h * 0.25],
  ] as const) {
    g.beginPath();
    g.arc(px, py, s * 0.045, 0, TAU);
    g.fillStyle = '#fff2c0';
    g.fill();
  }
}

/** 百搭：圆形印章 + 中间的图案 + “WILD” 绶带 */
function wildSeal(g: G, cx: number, cy: number, s: number, kind: 'gold' | 'silver' | 'red' | 'jade', inner: (r: number) => void, label = 'WILD', ribbon = '#7a0d0d') {
  const r = s * 0.42;
  glow(g, 'rgba(0,0,0,0.55)', s * 0.12, () => {
    g.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const rr = i % 2 ? r : r * 1.08;
      g.lineTo(cx + Math.cos(a) * rr, cy - s * 0.05 + Math.sin(a) * rr);
    }
    g.closePath();
    g.fillStyle = metal(g, cx - r, cy - r, cx + r, cy + r, kind);
    g.fill();
  });
  g.beginPath();
  g.arc(cx, cy - s * 0.05, r * 0.78, 0, TAU);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fill();
  inner(r * 0.72);
  // 绶带
  const bw = s * 0.86;
  const by = cy + s * 0.27;
  path(g, [
    [cx - bw / 2, by - s * 0.07],
    [cx + bw / 2, by - s * 0.07],
    [cx + bw / 2 - s * 0.05, by + s * 0.0],
    [cx + bw / 2, by + s * 0.07],
    [cx - bw / 2, by + s * 0.07],
    [cx - bw / 2 + s * 0.05, by],
  ]);
  g.fillStyle = ribbon;
  g.fill();
  g.strokeStyle = 'rgba(255,230,160,0.9)';
  g.lineWidth = s * 0.012;
  g.stroke();
  g.fillStyle = '#fff3c8';
  g.font = `bold ${s * 0.11}px ${SERIF}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, cx, by + s * 0.005);
}

function lionFace(g: G, cx: number, cy: number, r: number) {
  // 鬃毛
  g.fillStyle = '#8a4a10';
  g.beginPath();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    const rr = i % 2 ? r * 0.82 : r;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
  g.fillStyle = metal(g, cx - r, cy - r, cx + r, cy + r);
  g.beginPath();
  g.ellipse(cx, cy + r * 0.05, r * 0.58, r * 0.62, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#5a2e08';
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + sx * r * 0.24, cy - r * 0.1, r * 0.09, r * 0.05, sx * 0.3, 0, TAU);
    g.fill();
  }
  path(g, [
    [cx - r * 0.13, cy + r * 0.12],
    [cx + r * 0.13, cy + r * 0.12],
    [cx, cy + r * 0.26],
  ]);
  g.fill();
  g.strokeStyle = '#5a2e08';
  g.lineWidth = r * 0.05;
  g.beginPath();
  g.moveTo(cx, cy + r * 0.26);
  g.quadraticCurveTo(cx - r * 0.12, cy + r * 0.4, cx - r * 0.24, cy + r * 0.32);
  g.moveTo(cx, cy + r * 0.26);
  g.quadraticCurveTo(cx + r * 0.12, cy + r * 0.4, cx + r * 0.24, cy + r * 0.32);
  g.stroke();
}

function scepter(g: G, cx: number, cy: number, s: number) {
  g.save();
  g.translate(cx, cy);
  g.rotate(-0.55);
  glow(g, 'rgba(0,0,0,0.5)', s * 0.1, () => {
    g.fillStyle = metal(g, -s * 0.04, -s * 0.4, s * 0.04, s * 0.4);
    g.fillRect(-s * 0.035, -s * 0.28, s * 0.07, s * 0.72);
  });
  g.beginPath();
  g.arc(0, -s * 0.33, s * 0.1, 0, TAU);
  g.fillStyle = metal(g, -s * 0.1, -s * 0.43, s * 0.1, -s * 0.23);
  g.fill();
  gem(g, 0, -s * 0.36, s * 0.07, '#c0142a', '#ff6a7a', '#6a0010');
  for (const y of [-0.15, 0.1, 0.3]) {
    g.fillStyle = metal(g, -s * 0.06, y * s, s * 0.06, y * s + s * 0.04);
    g.fillRect(-s * 0.06, y * s, s * 0.12, s * 0.035);
  }
  g.restore();
}

function goldBar(g: G, cx: number, cy: number, s: number) {
  const bar = (x: number, y: number, w: number, h: number) => {
    path(g, [
      [x + w * 0.12, y],
      [x + w * 0.88, y],
      [x + w, y + h],
      [x, y + h],
    ]);
    g.fillStyle = metal(g, x, y, x + w, y + h);
    g.fill();
    g.strokeStyle = 'rgba(110,60,0,0.6)';
    g.lineWidth = s * 0.012;
    g.stroke();
  };
  glow(g, 'rgba(0,0,0,0.5)', s * 0.12, () => {
    bar(cx - s * 0.4, cy + s * 0.02, s * 0.38, s * 0.2);
    bar(cx + s * 0.02, cy + s * 0.02, s * 0.38, s * 0.2);
  });
  bar(cx - s * 0.2, cy - s * 0.2, s * 0.4, s * 0.21);
  g.fillStyle = '#7a1010';
  g.font = `bold ${s * 0.14}px ${SERIF}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('BAR', cx, cy - s * 0.095);
}

function moon(g: G, cx: number, cy: number, r: number, color: string, halo: string, craters = true) {
  glow(g, halo, r * 0.9, () => {
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    const gr = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.5, color);
    gr.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = gr;
    g.fill();
  });
  if (craters)
    for (const [dx, dy, rr] of [
      [-0.3, -0.1, 0.16],
      [0.25, 0.2, 0.12],
      [0.1, -0.35, 0.09],
      [-0.1, 0.38, 0.1],
    ]) {
      g.beginPath();
      g.arc(cx + dx * r, cy + dy * r, rr * r, 0, TAU);
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fill();
    }
}

function foxMask(g: G, cx: number, cy: number, r: number) {
  const pts: [number, number][] = [
    [cx - r * 0.9, cy - r * 0.95],
    [cx - r * 0.35, cy - r * 0.42],
    [cx + r * 0.35, cy - r * 0.42],
    [cx + r * 0.9, cy - r * 0.95],
    [cx + r * 0.78, cy - r * 0.05],
    [cx, cy + r * 0.85],
    [cx - r * 0.78, cy - r * 0.05],
  ];
  path(g, pts);
  g.fillStyle = '#fff6ea';
  g.fill();
  g.strokeStyle = '#c9a24e';
  g.lineWidth = r * 0.06;
  g.stroke();
  // 红纹
  g.fillStyle = '#d0302a';
  for (const sx of [-1, 1]) {
    path(g, [
      [cx + sx * r * 0.82, cy - r * 0.85],
      [cx + sx * r * 0.45, cy - r * 0.4],
      [cx + sx * r * 0.62, cy - r * 0.25],
    ]);
    g.fill();
    // 眼睛
    path(g, [
      [cx + sx * r * 0.12, cy - r * 0.08],
      [cx + sx * r * 0.52, cy - r * 0.2],
      [cx + sx * r * 0.42, cy - r * 0.02],
    ]);
    g.fillStyle = '#1a0a2a';
    g.fill();
    g.fillStyle = '#d0302a';
  }
  g.beginPath();
  g.arc(cx, cy + r * 0.62, r * 0.09, 0, TAU);
  g.fillStyle = '#1a0a2a';
  g.fill();
  g.strokeStyle = '#d0302a';
  g.lineWidth = r * 0.05;
  g.beginPath();
  g.moveTo(cx, cy - r * 0.35);
  g.lineTo(cx, cy + r * 0.2);
  g.stroke();
}

function lantern(g: G, cx: number, cy: number, s: number, c1: string, c2: string, fire: string) {
  glow(g, fire, s * 0.35, () => {
    g.beginPath();
    g.ellipse(cx, cy, s * 0.26, s * 0.3, 0, 0, TAU);
    const gr = g.createRadialGradient(cx, cy, s * 0.02, cx, cy, s * 0.32);
    gr.addColorStop(0, '#fff7d0');
    gr.addColorStop(0.45, c1);
    gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.fill();
  });
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = s * 0.012;
  for (const k of [-0.6, -0.2, 0.2, 0.6]) {
    g.beginPath();
    g.ellipse(cx, cy, s * 0.26 * Math.abs(k) + 0.001, s * 0.3, 0, 0, TAU);
    g.stroke();
  }
  g.fillStyle = metal(g, cx - s * 0.15, 0, cx + s * 0.15, 0);
  g.fillRect(cx - s * 0.13, cy - s * 0.34, s * 0.26, s * 0.06);
  g.fillRect(cx - s * 0.13, cy + s * 0.28, s * 0.26, s * 0.06);
  g.fillStyle = '#c0302a';
  for (let i = -2; i <= 2; i++) g.fillRect(cx + i * s * 0.03 - s * 0.006, cy + s * 0.34, s * 0.012, s * 0.1);
}

function key(g: G, cx: number, cy: number, s: number) {
  g.save();
  g.translate(cx, cy);
  g.rotate(-0.7);
  glow(g, 'rgba(0,0,0,0.5)', s * 0.1, () => {
    g.fillStyle = metal(g, -s * 0.3, -s * 0.3, s * 0.3, s * 0.3);
    g.beginPath();
    g.arc(0, -s * 0.22, s * 0.15, 0, TAU);
    g.arc(0, -s * 0.22, s * 0.07, 0, TAU, true);
    g.fill('evenodd');
    g.fillRect(-s * 0.035, -s * 0.09, s * 0.07, s * 0.48);
    g.fillRect(0, s * 0.22, s * 0.14, s * 0.05);
    g.fillRect(0, s * 0.32, s * 0.11, s * 0.05);
  });
  g.restore();
}

function pandaFace(g: G, cx: number, cy: number, r: number) {
  g.fillStyle = '#1b1b1f';
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.arc(cx + sx * r * 0.62, cy - r * 0.62, r * 0.3, 0, TAU);
    g.fill();
  }
  glow(g, 'rgba(0,0,0,0.4)', r * 0.2, () => {
    g.beginPath();
    g.ellipse(cx, cy, r * 0.88, r * 0.8, 0, 0, TAU);
    g.fillStyle = '#f7f5ee';
    g.fill();
  });
  g.fillStyle = '#1b1b1f';
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + sx * r * 0.33, cy - r * 0.06, r * 0.2, r * 0.27, sx * -0.5, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(cx + sx * r * 0.3, cy - r * 0.1, r * 0.075, 0, TAU);
    g.fillStyle = '#ffffff';
    g.fill();
    g.fillStyle = '#1b1b1f';
  }
  g.beginPath();
  g.ellipse(cx, cy + r * 0.25, r * 0.13, r * 0.09, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#1b1b1f';
  g.lineWidth = r * 0.05;
  g.beginPath();
  g.arc(cx - r * 0.1, cy + r * 0.38, r * 0.1, 0.2, Math.PI - 0.2);
  g.arc(cx + r * 0.1, cy + r * 0.38, r * 0.1, 0.2, Math.PI - 0.2);
  g.stroke();
  g.fillStyle = 'rgba(240,120,140,0.45)';
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.arc(cx + sx * r * 0.55, cy + r * 0.25, r * 0.1, 0, TAU);
    g.fill();
  }
}

function lotus(g: G, cx: number, cy: number, s: number) {
  const petal = (a: number, len: number, wid: number, c1: string, c2: string) => {
    g.save();
    g.translate(cx, cy + s * 0.12);
    g.rotate(a);
    const gr = g.createLinearGradient(0, 0, 0, -len);
    gr.addColorStop(0, c2);
    gr.addColorStop(1, c1);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(wid, -len * 0.5, 0, -len);
    g.quadraticCurveTo(-wid, -len * 0.5, 0, 0);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = s * 0.008;
    g.stroke();
    g.restore();
  };
  glow(g, '#a6f0c4', s * 0.3, () => {
    for (const a of [-1.2, 1.2]) petal(a, s * 0.34, s * 0.16, '#d8fff0', '#3aa070');
    for (const a of [-0.7, 0.7]) petal(a, s * 0.4, s * 0.16, '#f0fff8', '#4ab886');
    petal(0, s * 0.46, s * 0.17, '#ffffff', '#5ccc96');
  });
  g.fillStyle = metal(g, cx - s * 0.1, cy, cx + s * 0.1, cy + s * 0.2);
  g.beginPath();
  g.ellipse(cx, cy + s * 0.14, s * 0.12, s * 0.05, 0, 0, TAU);
  g.fill();
}

function jadeDisc(g: G, cx: number, cy: number, r: number) {
  glow(g, 'rgba(0,0,0,0.45)', r * 0.25, () => {
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.arc(cx, cy, r * 0.34, 0, TAU, true);
    const gr = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    gr.addColorStop(0, '#d6ffe8');
    gr.addColorStop(0.5, '#4fbf86');
    gr.addColorStop(1, '#0f5a36');
    g.fillStyle = gr;
    g.fill('evenodd');
  });
  g.strokeStyle = 'rgba(10,60,30,0.45)';
  g.lineWidth = r * 0.04;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.beginPath();
    g.arc(cx + Math.cos(a) * r * 0.66, cy + Math.sin(a) * r * 0.66, r * 0.1, 0, TAU);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.beginPath();
  g.arc(cx, cy, r * 0.92, 3.6, 4.6);
  g.stroke();
}

function koi(g: G, cx: number, cy: number, s: number) {
  g.save();
  g.translate(cx, cy);
  g.rotate(-0.5);
  glow(g, 'rgba(0,0,0,0.4)', s * 0.12, () => {
    g.beginPath();
    g.moveTo(-s * 0.36, 0);
    g.quadraticCurveTo(-s * 0.05, -s * 0.24, s * 0.25, -s * 0.02);
    g.lineTo(s * 0.42, -s * 0.16);
    g.lineTo(s * 0.38, 0);
    g.lineTo(s * 0.42, s * 0.16);
    g.lineTo(s * 0.25, s * 0.02);
    g.quadraticCurveTo(-s * 0.05, s * 0.24, -s * 0.36, 0);
    const gr = g.createLinearGradient(-s * 0.36, 0, s * 0.42, 0);
    gr.addColorStop(0, '#fff6ea');
    gr.addColorStop(0.5, '#ff7a3a');
    gr.addColorStop(1, '#d0302a');
    g.fillStyle = gr;
    g.fill();
  });
  g.fillStyle = '#fff6ea';
  g.beginPath();
  g.ellipse(-s * 0.05, -s * 0.04, s * 0.09, s * 0.05, 0.3, 0, TAU);
  g.fill();
  g.fillStyle = '#1a1a1a';
  g.beginPath();
  g.arc(-s * 0.26, -s * 0.03, s * 0.025, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(255,220,160,0.8)';
  g.lineWidth = s * 0.012;
  g.beginPath();
  g.moveTo(-s * 0.34, s * 0.02);
  g.quadraticCurveTo(-s * 0.44, s * 0.1, -s * 0.4, s * 0.18);
  g.stroke();
  g.restore();
}

function teapot(g: G, cx: number, cy: number, s: number) {
  glow(g, 'rgba(0,0,0,0.5)', s * 0.12, () => {
    g.fillStyle = metal(g, cx - s * 0.3, cy - s * 0.2, cx + s * 0.3, cy + s * 0.3, 'jade');
    g.beginPath();
    g.ellipse(cx, cy + s * 0.06, s * 0.28, s * 0.22, 0, 0, TAU);
    g.fill();
    // 壶嘴
    g.beginPath();
    g.moveTo(cx + s * 0.22, cy + s * 0.04);
    g.quadraticCurveTo(cx + s * 0.4, cy, cx + s * 0.44, cy - s * 0.16);
    g.lineTo(cx + s * 0.38, cy - s * 0.15);
    g.quadraticCurveTo(cx + s * 0.32, cy + s * 0.04, cx + s * 0.2, cy + s * 0.14);
    g.fill();
  });
  g.strokeStyle = metal(g, cx - s * 0.4, 0, cx, 0, 'gold');
  g.lineWidth = s * 0.05;
  g.beginPath();
  g.arc(cx - s * 0.3, cy + s * 0.04, s * 0.12, Math.PI * 0.6, Math.PI * 1.45);
  g.stroke();
  g.fillStyle = metal(g, cx - s * 0.15, cy - s * 0.2, cx + s * 0.15, cy - s * 0.1);
  g.beginPath();
  g.ellipse(cx, cy - s * 0.14, s * 0.15, s * 0.05, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(cx, cy - s * 0.2, s * 0.04, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.4)';
  g.beginPath();
  g.ellipse(cx - s * 0.1, cy - s * 0.02, s * 0.08, s * 0.04, -0.4, 0, TAU);
  g.fill();
}

function bamboo(g: G, cx: number, cy: number, s: number) {
  for (const [dx, h, w] of [
    [-0.16, 0.8, 0.09],
    [0.02, 0.9, 0.1],
    [0.19, 0.72, 0.085],
  ] as const) {
    const x = cx + dx * s;
    const top = cy - (h * s) / 2;
    g.fillStyle = metal(g, x - w * s, 0, x + w * s, 0, 'jade');
    g.fillRect(x - (w * s) / 2, top, w * s, h * s);
    g.fillStyle = 'rgba(10,60,30,0.6)';
    for (let k = 1; k < 4; k++) g.fillRect(x - (w * s) / 2 - s * 0.008, top + (k * h * s) / 4, w * s + s * 0.016, s * 0.018);
  }
  g.fillStyle = '#3aa070';
  for (const [x, y, a] of [
    [0.1, -0.28, -0.6],
    [-0.28, -0.05, 0.7],
    [0.3, 0.12, -0.3],
  ] as const) {
    g.save();
    g.translate(cx + x * s, cy + y * s);
    g.rotate(a);
    g.beginPath();
    g.ellipse(0, 0, s * 0.14, s * 0.035, 0, 0, TAU);
    g.fill();
    g.restore();
  }
}

function claw(g: G, cx: number, cy: number, s: number) {
  glow(g, '#ff3a1a', s * 0.25, () => {
    for (const dx of [-0.17, 0, 0.17]) {
      g.beginPath();
      g.moveTo(cx + (dx - 0.06) * s, cy - s * 0.38);
      g.quadraticCurveTo(cx + (dx + 0.12) * s, cy, cx + (dx - 0.02) * s, cy + s * 0.4);
      g.quadraticCurveTo(cx + (dx + 0.03) * s, cy, cx + (dx - 0.06) * s, cy - s * 0.38);
      g.fillStyle = metal(g, cx - s * 0.3, cy - s * 0.4, cx + s * 0.3, cy + s * 0.4, 'red');
      g.fill();
    }
  });
}

function flame(g: G, cx: number, cy: number, s: number, c1 = '#fff2a0', c2 = '#ff7a1a', c3 = '#b01010') {
  glow(g, c2, s * 0.35, () => {
    g.beginPath();
    g.moveTo(cx, cy + s * 0.4);
    g.bezierCurveTo(cx - s * 0.36, cy + s * 0.38, cx - s * 0.34, cy - s * 0.05, cx - s * 0.08, cy - s * 0.42);
    g.bezierCurveTo(cx - s * 0.06, cy - s * 0.18, cx + s * 0.06, cy - s * 0.2, cx + s * 0.06, cy - s * 0.3);
    g.bezierCurveTo(cx + s * 0.34, cy - s * 0.05, cx + s * 0.36, cy + s * 0.38, cx, cy + s * 0.4);
    const gr = g.createRadialGradient(cx, cy + s * 0.22, s * 0.02, cx, cy, s * 0.45);
    gr.addColorStop(0, c1);
    gr.addColorStop(0.45, c2);
    gr.addColorStop(1, c3);
    g.fillStyle = gr;
    g.fill();
  });
}

function ingot(g: G, cx: number, cy: number, s: number) {
  glow(g, 'rgba(0,0,0,0.5)', s * 0.14, () => {
    g.beginPath();
    g.moveTo(cx - s * 0.42, cy - s * 0.06);
    g.quadraticCurveTo(cx - s * 0.36, cy + s * 0.26, cx, cy + s * 0.26);
    g.quadraticCurveTo(cx + s * 0.36, cy + s * 0.26, cx + s * 0.42, cy - s * 0.06);
    g.quadraticCurveTo(cx + s * 0.2, cy + s * 0.04, cx, cy + s * 0.02);
    g.quadraticCurveTo(cx - s * 0.2, cy + s * 0.04, cx - s * 0.42, cy - s * 0.06);
    g.fillStyle = metal(g, cx - s * 0.4, cy - s * 0.1, cx + s * 0.4, cy + s * 0.3);
    g.fill();
  });
  g.beginPath();
  g.ellipse(cx, cy - s * 0.03, s * 0.19, s * 0.15, 0, Math.PI, TAU);
  g.fillStyle = metal(g, cx - s * 0.2, cy - s * 0.2, cx + s * 0.2, cy);
  g.fill();
}

function drum(g: G, cx: number, cy: number, s: number) {
  glow(g, 'rgba(0,0,0,0.5)', s * 0.12, () => {
    g.fillStyle = metal(g, cx - s * 0.3, 0, cx + s * 0.3, 0, 'red');
    g.fillRect(cx - s * 0.3, cy - s * 0.18, s * 0.6, s * 0.36);
  });
  for (const y of [-0.18, 0.18]) {
    g.beginPath();
    g.ellipse(cx, cy + y * s, s * 0.3, s * 0.08, 0, 0, TAU);
    g.fillStyle = y < 0 ? '#f0e0b8' : '#5a0a0a';
    g.fill();
    g.strokeStyle = '#d4a64a';
    g.lineWidth = s * 0.02;
    g.stroke();
  }
  g.fillStyle = '#ffd36a';
  for (let i = 0; i < 7; i++) {
    g.beginPath();
    g.arc(cx - s * 0.27 + (i * s * 0.54) / 6, cy - s * 0.1, s * 0.016, 0, TAU);
    g.fill();
  }
  g.strokeStyle = '#2a1408';
  g.lineWidth = s * 0.03;
  g.beginPath();
  g.moveTo(cx + s * 0.08, cy - s * 0.42);
  g.lineTo(cx + s * 0.32, cy - s * 0.26);
  g.stroke();
}

function wolfEye(g: G, cx: number, cy: number, r: number) {
  glow(g, '#ff2a3a', r * 0.6, () => {
    g.beginPath();
    g.moveTo(cx - r, cy);
    g.quadraticCurveTo(cx, cy - r * 0.75, cx + r, cy);
    g.quadraticCurveTo(cx, cy + r * 0.75, cx - r, cy);
    g.fillStyle = '#120608';
    g.fill();
  });
  const gr = g.createRadialGradient(cx, cy, r * 0.05, cx, cy, r * 0.42);
  gr.addColorStop(0, '#ffe0a0');
  gr.addColorStop(0.35, '#ff3a26');
  gr.addColorStop(1, '#5a0410');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(cx, cy, r * 0.42, 0, TAU);
  g.fill();
  g.fillStyle = '#050203';
  g.beginPath();
  g.ellipse(cx, cy, r * 0.07, r * 0.36, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.beginPath();
  g.arc(cx - r * 0.14, cy - r * 0.14, r * 0.06, 0, TAU);
  g.fill();
  g.strokeStyle = '#a8aab4';
  g.lineWidth = r * 0.05;
  g.beginPath();
  g.moveTo(cx - r, cy);
  g.quadraticCurveTo(cx, cy - r * 0.75, cx + r, cy);
  g.quadraticCurveTo(cx, cy + r * 0.75, cx - r, cy);
  g.stroke();
}

function raven(g: G, cx: number, cy: number, s: number) {
  glow(g, 'rgba(255,60,70,0.5)', s * 0.18, () => {
    g.beginPath();
    g.moveTo(cx + s * 0.38, cy - s * 0.12);
    g.lineTo(cx + s * 0.22, cy - s * 0.14);
    g.quadraticCurveTo(cx + s * 0.16, cy - s * 0.3, cx + s * 0.02, cy - s * 0.24);
    g.quadraticCurveTo(cx - s * 0.12, cy - s * 0.38, cx - s * 0.42, cy - s * 0.32);
    g.quadraticCurveTo(cx - s * 0.22, cy - s * 0.2, cx - s * 0.2, cy - s * 0.08);
    g.quadraticCurveTo(cx - s * 0.36, cy + s * 0.02, cx - s * 0.44, cy + s * 0.22);
    g.quadraticCurveTo(cx - s * 0.18, cy + s * 0.14, cx - s * 0.06, cy + s * 0.08);
    g.lineTo(cx + s * 0.02, cy + s * 0.36);
    g.lineTo(cx + s * 0.08, cy + s * 0.08);
    g.quadraticCurveTo(cx + s * 0.22, cy - s * 0.02, cx + s * 0.38, cy - s * 0.12);
    g.fillStyle = '#16121a';
    g.fill();
  });
  g.strokeStyle = 'rgba(168,170,180,0.7)';
  g.lineWidth = s * 0.012;
  g.stroke();
  g.fillStyle = '#ff3a46';
  g.beginPath();
  g.arc(cx + s * 0.16, cy - s * 0.16, s * 0.022, 0, TAU);
  g.fill();
}

function rose(g: G, cx: number, cy: number, s: number) {
  g.strokeStyle = '#2a3a2a';
  g.lineWidth = s * 0.03;
  g.beginPath();
  g.moveTo(cx, cy + s * 0.12);
  g.quadraticCurveTo(cx + s * 0.05, cy + s * 0.3, cx - s * 0.02, cy + s * 0.44);
  g.stroke();
  glow(g, 'rgba(165,18,31,0.7)', s * 0.25, () => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      g.beginPath();
      g.ellipse(cx + Math.cos(a) * s * 0.12, cy - s * 0.04 + Math.sin(a) * s * 0.1, s * 0.15, s * 0.11, a, 0, TAU);
      g.fillStyle = i % 2 ? '#3a0610' : '#5a0a16';
      g.fill();
    }
  });
  g.strokeStyle = '#a5121f';
  g.lineWidth = s * 0.02;
  g.beginPath();
  for (let t = 0; t < 14; t += 0.2) {
    const rr = s * 0.012 * t;
    g.lineTo(cx + Math.cos(t) * rr, cy - s * 0.04 + Math.sin(t) * rr * 0.85);
  }
  g.stroke();
}

function candle(g: G, cx: number, cy: number, s: number) {
  glow(g, 'rgba(0,0,0,0.6)', s * 0.1, () => {
    g.fillStyle = metal(g, cx - s * 0.12, 0, cx + s * 0.12, 0, 'silver');
    g.fillRect(cx - s * 0.11, cy - s * 0.12, s * 0.22, s * 0.48);
  });
  g.fillStyle = '#d8d0c8';
  g.beginPath();
  g.moveTo(cx - s * 0.11, cy - s * 0.12);
  g.lineTo(cx + s * 0.11, cy - s * 0.12);
  g.lineTo(cx + s * 0.11, cy - s * 0.02);
  g.quadraticCurveTo(cx + s * 0.06, cy + s * 0.08, cx + s * 0.04, cy - s * 0.04);
  g.quadraticCurveTo(cx - s * 0.04, cy + s * 0.12, cx - s * 0.06, cy - s * 0.02);
  g.lineTo(cx - s * 0.11, cy - s * 0.02);
  g.fill();
  flame(g, cx, cy - s * 0.26, s * 0.32, '#ffffff', '#ff6a3a', '#7a0a10');
}

function blankMark(g: G, cx: number, cy: number, s: number, color: string) {
  g.globalAlpha = 0.18;
  g.strokeStyle = color;
  g.lineWidth = s * 0.02;
  g.beginPath();
  g.moveTo(cx - s * 0.18, cy);
  g.lineTo(cx + s * 0.18, cy);
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, s * 0.04, 0, TAU);
  g.stroke();
  g.globalAlpha = 1;
}

/** 字母（低价值符号），按机器的风格 */
function letter(g: G, ch: string, cx: number, cy: number, s: number, m: SlotMachineId) {
  const size = s * (ch.length > 1 ? 0.5 : 0.62);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const styles: Record<SlotMachineId, { font: string; fill: (g: G) => string | CanvasGradient; edge: string; glowC: string }> = {
    'royal-lion': { font: `bold ${size}px ${SERIF}`, fill: (gg) => metal(gg, cx, cy - size / 2, cx, cy + size / 2), edge: '#5a1010', glowC: 'rgba(0,0,0,0.5)' },
    'fox-fortune': { font: `italic bold ${size}px ${SERIF}`, fill: (gg) => metal(gg, cx, cy - size / 2, cx, cy + size / 2), edge: '#3a1f6e', glowC: '#9fd0ff' },
    'panda-bamboo': { font: `bold ${size}px ${SERIF}`, fill: (gg) => metal(gg, cx, cy - size / 2, cx, cy + size / 2, 'jade'), edge: '#c8b06a', glowC: 'rgba(0,0,0,0.35)' },
    'tiger-rush': { font: `900 ${size}px ${SANS}`, fill: (gg) => metal(gg, cx, cy - size / 2, cx, cy + size / 2, 'silver'), edge: '#d63a2a', glowC: '#ff3a1a' },
    'dark-moon': { font: `bold ${size}px ${SERIF}`, fill: (gg) => metal(gg, cx, cy - size / 2, cx, cy + size / 2, 'silver'), edge: '#a5121f', glowC: '#a5121f' },
  };
  const st = styles[m];
  g.font = st.font;
  glow(g, st.glowC, s * 0.12, () => {
    g.lineWidth = s * 0.05;
    g.strokeStyle = st.edge;
    g.strokeText(ch, cx, cy + s * 0.03);
  });
  g.fillStyle = st.fill(g);
  g.fillText(ch, cx, cy + s * 0.03);
}

/** 六瓣雪花（节日季的转轮水印） */
function snowflake(g: G, cx: number, cy: number, r: number, color: string, width: number) {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ex = cx + Math.cos(a) * r;
    const ey = cy + Math.sin(a) * r;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(ex, ey);
    for (const k of [0.45, 0.7]) {
      const bx = cx + Math.cos(a) * r * k;
      const by = cy + Math.sin(a) * r * k;
      for (const d of [-0.6, 0.6]) {
        g.moveTo(bx, by);
        g.lineTo(bx + Math.cos(a + d) * r * 0.22, by + Math.sin(a + d) * r * 0.22);
      }
    }
    g.stroke();
  }
  g.restore();
}

/**
 * 节日季的转轮装饰：格子上沿的一层积雪、背景里淡淡的雪花、特殊符号旁的冬青。
 * 只是装饰：符号本身、名称、赔付表与判奖完全不变。
 */
function christmasCell(g: G, sym: SymbolDef, x: number, y: number, s: number, phase: 'under' | 'over') {
  if (phase === 'under') {
    snowflake(g, x + s * 0.78, y + s * 0.78, s * 0.16, 'rgba(255,255,255,0.10)', Math.max(1, s * 0.012));
    snowflake(g, x + s * 0.18, y + s * 0.3, s * 0.1, 'rgba(255,255,255,0.07)', Math.max(1, s * 0.01));
    return;
  }
  // 上沿积雪：柔和的白色带，边缘有几个圆鼓鼓的雪堆
  const cap = g.createLinearGradient(0, y, 0, y + s * 0.1);
  cap.addColorStop(0, 'rgba(250,252,255,0.95)');
  cap.addColorStop(1, 'rgba(250,252,255,0)');
  g.fillStyle = cap;
  g.fillRect(x, y, s, s * 0.1);
  g.fillStyle = 'rgba(250,252,255,0.9)';
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.arc(x + s * (0.1 + i * 0.2), y + s * 0.025, s * (0.045 + (i % 2) * 0.02), 0, Math.PI * 2);
    g.fill();
  }
  if (sym.rarity === 'special' || sym.kind === 'wild' || sym.kind === 'scatter') {
    // 冬青：两片叶子 + 三颗红果
    const hx = x + s * 0.12;
    const hy = y + s * 0.86;
    g.fillStyle = '#1f5a32';
    for (const d of [-0.5, 0.5]) {
      g.beginPath();
      g.ellipse(hx + d * s * 0.07, hy, s * 0.06, s * 0.025, d, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#c0182a';
    for (const [dx, dy] of [
      [0, -0.02],
      [0.025, 0.01],
      [-0.022, 0.012],
    ]) {
      g.beginPath();
      g.arc(hx + dx * s, hy + dy * s, s * 0.018, 0, Math.PI * 2);
      g.fill();
    }
  }
}

/** 一个符号格子：底色（按机器）+ 图案；稀有符号有一圈光 */
function drawSymbol(g: G, m: SlotMachineId, sym: SymbolDef, x: number, y: number, s: number, xmas = false) {
  const look = LOOKS[m].theme;
  const cx = x + s / 2;
  const cy = y + s / 2;
  // 底色：转轮纸面 / 夜色 / 玉色 / 金属 / 黑夜（上下略暗，像圆筒）
  const bg = g.createLinearGradient(0, y, 0, y + s);
  bg.addColorStop(0, look.reelBg2);
  bg.addColorStop(0.5, look.reelBg);
  bg.addColorStop(1, look.reelBg2);
  g.fillStyle = bg;
  g.fillRect(x, y, s, s);
  if (sym.rarity === 'special') {
    const halo = g.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.55);
    halo.addColorStop(0, look.glow + 'aa');
    halo.addColorStop(1, look.glow + '00');
    g.fillStyle = halo;
    g.fillRect(x, y, s, s);
  }
  g.save();
  g.beginPath();
  g.rect(x, y, s, s);
  g.clip();
  if (xmas) christmasCell(g, sym, x, y, s, 'under');
  const id = sym.id;
  switch (`${m}:${id}`) {
    case 'royal-lion:lion':
      wildSeal(g, cx, cy, s * 0.92, 'gold', (r) => lionFace(g, cx, cy - s * 0.05, r));
      break;
    case 'royal-lion:crown':
      crown(g, cx, cy, s * 0.72);
      break;
    case 'royal-lion:ruby':
      gem(g, cx, cy - s * 0.04, s * 0.32, '#c0142a', '#ff5a6a', '#5a0010');
      break;
    case 'royal-lion:scepter':
      scepter(g, cx, cy, s * 0.9);
      break;
    case 'royal-lion:bar':
      goldBar(g, cx, cy, s * 0.9);
      break;
    case 'royal-lion:coin':
      coin(g, cx, cy, s * 0.3, '♛');
      break;
    case 'royal-lion:blank':
      blankMark(g, cx, cy, s, look.text);
      break;
    case 'fox-fortune:mask':
      wildSeal(g, cx, cy, s * 0.92, 'gold', (r) => foxMask(g, cx, cy - s * 0.06, r * 0.8), 'WILD', '#3a1f6e');
      break;
    case 'fox-fortune:moon':
      moon(g, cx, cy, s * 0.3, '#f4ecc8', '#cfe0ff');
      break;
    case 'fox-fortune:amethyst':
      gem(g, cx, cy - s * 0.04, s * 0.32, '#7b3fd0', '#c8a0ff', '#2a0a5a');
      break;
    case 'fox-fortune:lantern':
      lantern(g, cx, cy - s * 0.04, s * 0.92, '#9fd0ff', '#3a4aa0', '#9fd0ff');
      break;
    case 'fox-fortune:key':
      key(g, cx, cy, s * 0.9);
      break;
    case 'panda-bamboo:panda':
      wildSeal(g, cx, cy, s * 0.92, 'jade', (r) => pandaFace(g, cx, cy - s * 0.05, r * 0.82), 'WILD', '#1f5a3e');
      break;
    case 'panda-bamboo:lotus':
      lotus(g, cx, cy, s * 0.9);
      break;
    case 'panda-bamboo:jade':
      jadeDisc(g, cx, cy, s * 0.32);
      break;
    case 'panda-bamboo:koi':
      koi(g, cx, cy, s * 0.92);
      break;
    case 'panda-bamboo:teapot':
      teapot(g, cx, cy, s * 0.92);
      break;
    case 'panda-bamboo:bamboo':
      bamboo(g, cx, cy, s * 0.9);
      break;
    case 'tiger-rush:tiger':
      wildSeal(
        g,
        cx,
        cy,
        s * 0.92,
        'red',
        (r) => {
          g.fillStyle = metal(g, cx - r, cy - r, cx + r, cy + r);
          g.font = `900 ${r * 1.3}px ${SANS}`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('虎', cx, cy - s * 0.04);
        },
        'WILD',
        '#1a1010',
      );
      break;
    case 'tiger-rush:claw':
      claw(g, cx, cy, s * 0.92);
      break;
    case 'tiger-rush:flame':
      flame(g, cx, cy, s * 0.92);
      break;
    case 'tiger-rush:ingot':
      ingot(g, cx, cy, s * 0.92);
      break;
    case 'tiger-rush:drum':
      drum(g, cx, cy, s * 0.92);
      break;
    case 'dark-moon:eye':
      wildSeal(g, cx, cy, s * 0.92, 'silver', (r) => wolfEye(g, cx, cy - s * 0.05, r * 0.9), 'WILD ×3', '#4a0a12');
      break;
    case 'dark-moon:bloodmoon':
      moon(g, cx, cy, s * 0.3, '#d0202e', '#ff3a46');
      break;
    case 'dark-moon:raven':
      raven(g, cx, cy, s * 0.92);
      break;
    case 'dark-moon:rose':
      rose(g, cx, cy, s * 0.92);
      break;
    case 'dark-moon:candle':
      candle(g, cx, cy, s * 0.92);
      break;
    default:
      letter(g, sym.id, cx, cy, s, m);
  }
  if (xmas) christmasCell(g, sym, x, y, s, 'over');
  g.restore();
  // 格子之间的细线（转轮上的分隔）
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(x, y, s, Math.max(1, s * 0.006));
}

export interface SymbolAtlas {
  texture: THREE.CanvasTexture;
  blur: THREE.CanvasTexture;
  cols: number;
  rows: number;
  index: Map<string, number>;
}

const atlases = new Map<string, SymbolAtlas>();

/** 一台机器的符号图集（同一台机器、同一个尺寸只画一次） */
export function symbolAtlas(m: SlotMachineId, cell = 256, xmas = false): SymbolAtlas {
  const key = `${m}:${cell}${xmas ? ':xmas' : ''}`;
  const hit = atlases.get(key);
  if (hit) return hit;
  const machine = machineById(m);
  const syms = machine.symbols;
  const cols = 4;
  const rows = Math.ceil(syms.length / cols);
  const c = document.createElement('canvas');
  c.width = cols * cell;
  c.height = rows * cell;
  const g = c.getContext('2d')!;
  const index = new Map<string, number>();
  syms.forEach((s, i) => {
    index.set(s.id, i);
    drawSymbol(g, m, s, (i % cols) * cell, Math.floor(i / cols) * cell, cell, xmas);
  });
  // 动态模糊版：每个格子在自己的范围内竖向叠几层（不越过格子边界）
  const b = document.createElement('canvas');
  b.width = c.width;
  b.height = c.height;
  const bg = b.getContext('2d')!;
  syms.forEach((_, i) => {
    const x = (i % cols) * cell;
    const y = Math.floor(i / cols) * cell;
    bg.save();
    bg.beginPath();
    bg.rect(x, y, cell, cell);
    bg.clip();
    bg.globalAlpha = 1;
    bg.drawImage(c, x, y, cell, cell, x, y, cell, cell);
    for (let k = 1; k <= 6; k++) {
      bg.globalAlpha = 0.28;
      bg.drawImage(c, x, y, cell, cell, x, y + k * cell * 0.05, cell, cell);
      bg.drawImage(c, x, y, cell, cell, x, y - k * cell * 0.05, cell, cell);
    }
    bg.restore();
  });
  const mk = (canvas: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  };
  const atlas = { texture: mk(c), blur: mk(b), cols, rows, index };
  atlases.set(key, atlas);
  return atlas;
}

/** 符号的预览图（界面里的赔付表 / 大厅卡片用；data URL，同一个只画一次） */
const previews = new Map<string, string>();
export function symbolPreview(m: SlotMachineId, id: string, size = 128): string {
  const key = `${m}:${id}:${size}`;
  const hit = previews.get(key);
  if (hit) return hit;
  const sym = machineById(m).symbols.find((s) => s.id === id);
  if (!sym) return '';
  const c = document.createElement('canvas');
  c.width = c.height = size;
  drawSymbol(c.getContext('2d')!, m, sym, 0, 0, size);
  const url = c.toDataURL('image/png');
  previews.set(key, url);
  return url;
}

/** 招牌文字（机器顶部的标题牌） */
export function marqueeTexture(m: SlotMachineId, w = 1024, h = 256): THREE.CanvasTexture {
  const machine = machineById(m);
  const t = LOOKS[m].theme;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, t.cabinetDark);
  bg.addColorStop(0.5, t.ui[1]);
  bg.addColorStop(1, t.cabinetDark);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = t.trim;
  g.lineWidth = h * 0.04;
  g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${h * 0.4}px ${SERIF}`;
  glow(g, t.glow, h * 0.18, () => {
    g.fillStyle = metal(g, 0, h * 0.2, 0, h * 0.62, m === 'dark-moon' || m === 'tiger-rush' ? 'silver' : 'gold');
    g.fillText(machine.en, w / 2, h * 0.42);
  });
  g.font = `${h * 0.17}px ${SANS}`;
  g.fillStyle = t.glow;
  g.fillText(machine.name, w / 2, h * 0.78);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
