// 上线后运营：依赖安全回归测试
// DEP-01 服务器的 ws 不能回到有已知高危漏洞的版本（8.0.0 – 8.22.2：内存耗尽型 DoS、未初始化内存泄露；
//        GHSA-58qx-3vcg-4xpx、GHSA-96hv-2xvq-fx4p、GHSA-37g9-w4hg-h9qr）。线上的 api/ws.js 会把 ws 打包进去。
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '..');
const readJson = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const parts = (v: string) => v.replace(/^[^\d]*/, '').split('.').map(Number);
const atLeast = (v: string, min: string) => {
  const a = parts(v);
  const b = parts(min);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
};

describe('依赖安全', () => {
  it('DEP-01 ws ≥ 8.23.1（package.json、lock 文件、已安装的版本都一致）', () => {
    const pinned = readJson('package.json').dependencies.ws as string;
    const locked = readJson('package-lock.json').packages['node_modules/ws'].version as string;
    const installed = readJson('node_modules/ws/package.json').version as string;
    expect(atLeast(pinned, '8.23.1'), `package.json ws ${pinned}`).toBe(true);
    expect(locked).toBe(pinned.replace(/^[^\d]*/, ''));
    expect(installed).toBe(locked);
  });
});
