// 第六阶段 6.4 / 6.5：Vercel 部署配置（vercel.json）
// 注意：这里只检查配置文件本身；Vercel 平台是否按配置返回响应头，要在预览部署 / 线上用 curl 或 npm run check:prod 验证。
// HDR-01 所有路径都带安全响应头；CSP 只限制被嵌入（frame-ancestors），不限制资源加载（完整 CSP 未经测试不能加）
// HDR-02 改写到首页的规则排除 /api/ 与 /assets/：缺失的 /assets/ 文件回 404，而不是首页内容
// HDR-03 /assets/（文件名带内容哈希）长期缓存；首页不长期缓存
// HDR-04 构建、函数时长与以前相同
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const cfg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../vercel.json'), 'utf8'));
/** Vercel 的 source 按整个路径匹配 */
const matches = (source: string, p: string) => new RegExp(`^${source}$`).test(p);
const headersFor = (p: string) => {
  const out: Record<string, string> = {};
  for (const h of cfg.headers ?? []) if (matches(h.source, p)) for (const kv of h.headers) out[kv.key.toLowerCase()] = kv.value;
  return out;
};

describe('Vercel 配置', () => {
  it('HDR-01 所有路径都带安全响应头，CSP 只有 frame-ancestors', () => {
    for (const p of ['/', '/index.html', '/assets/index-abc.js', '/api/ws', '/favicon.svg', '/some/route']) {
      const h = headersFor(p);
      expect(h['x-content-type-options'], p).toBe('nosniff');
      expect(h['x-frame-options'], p).toBe('DENY');
      expect(h['content-security-policy'], p).toBe("frame-ancestors 'none'");
      expect(h['referrer-policy'], p).toBe('strict-origin-when-cross-origin');
      // 游戏用到全屏与剪贴板（复制房间代码）：不能被关掉
      expect(h['permissions-policy'], p).not.toMatch(/fullscreen|clipboard/);
      expect(h['permissions-policy'], p).toMatch(/camera=\(\)/);
    }
  });

  it('HDR-02 改写规则排除 /api/ 与 /assets/', () => {
    expect(cfg.rewrites).toHaveLength(1);
    const [r] = cfg.rewrites;
    expect(r.destination).toBe('/index.html');
    for (const p of ['/', '/room/ABC123', '/settings', '/favicon.svg']) expect(matches(r.source, p), p).toBe(true);
    for (const p of ['/api/ws', '/assets/index-abc.js', '/assets/nope.js']) expect(matches(r.source, p), p).toBe(false);
  });

  it('HDR-03 只有 /assets/ 长期缓存', () => {
    expect(headersFor('/assets/index-abc.js')['cache-control']).toBe('public, max-age=31536000, immutable');
    for (const p of ['/', '/index.html', '/api/ws', '/favicon.svg']) expect(headersFor(p)['cache-control'], p).toBeUndefined();
  });

  it('HDR-04 构建与函数配置不变', () => {
    expect(cfg.installCommand).toBe('npm ci');
    expect(cfg.buildCommand).toBe('npm run build');
    expect(cfg.outputDirectory).toBe('dist');
    expect(cfg.functions['api/ws.js'].maxDuration).toBe(300);
  });
});
