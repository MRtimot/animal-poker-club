import { execSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * 版本号：提交的短哈希（Vercel 构建用它提供的提交编号；本机用 git；都没有时是 dev）。
 * 写进 index.html 的 <meta name="apc-build">，不写进主程序：主程序的文件名只随代码变化，
 * 只改文档的提交不会让玩家重新下载 1.7 MB 的主程序。
 */
export function buildVersion(env: NodeJS.ProcessEnv = process.env): string {
  const sha = env.VERCEL_GIT_COMMIT_SHA;
  if (sha && /^[0-9a-f]{7,40}$/i.test(sha)) return sha.slice(0, 7);
  try {
    const out = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return /^[0-9a-f]{7,40}$/i.test(out) ? out : 'dev';
  } catch {
    return 'dev';
  }
}

function buildMeta(): Plugin {
  return {
    name: 'apc-build-meta',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'apc-build', content: buildVersion() }, injectTo: 'head' }],
  };
}

export default defineConfig({
  plugins: [react(), buildMeta()],
  server: {
    port: 5173,
    proxy: {
      '/ws': { target: 'ws://localhost:3001', ws: true },
      '/api': { target: 'http://localhost:3001', ws: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
} as any);
