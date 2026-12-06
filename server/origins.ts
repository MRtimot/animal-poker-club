// 允许连接游戏服务器的网页来源。
//
// 注意：来源检查只能挡住“别的网站上的网页”（浏览器一定会带上真实的 Origin，网页自己改不了）；
// 它不是身份验证——命令行工具可以随便填写 Origin。玩家身份靠服务器发的随机会话号，房间权限在服务器上逐项检查。
//
// 规则：
// · 同一个网站（Origin 的主机 = 请求的主机）永远允许；本地开发（Vite 代理）、局域网、Vercel 预览部署都属于这种情况
// · APC_ALLOWED_ORIGINS：额外允许的网页地址，逗号分隔，按“协议 + 主机 + 端口”严格匹配（大小写、默认端口会先标准化）；
//   网页和服务器分开部署时（例如网页在 Vercel、服务器在 Render）填写网页地址
// · 通配子域名：https://*.example.com（只匹配子域名，不匹配 example.com 本身）。
//   共享平台的域名（*.vercel.app、*.netlify.app 等）任何人都能注册子域名，这类通配会被忽略并在日志里警告
// · 没有设置时：只允许同一个网站（安全默认值）。写 * 才表示不限制来源（例如局域网里给任何网页用的自建服务器）
// · 没有 Origin 的请求（非浏览器客户端）：允许。浏览器建立 WebSocket 时一定会带 Origin；
//   非浏览器客户端本来就能伪造任何 Origin，拒绝它们不会提高安全性
//
// * 只放开“能不能建立实时连接”：登录 Cookie、跨站读取接口（CORS）、写操作的跨站检查只认明确写出的地址。
import type http from 'node:http';

/** 任何人都能注册子域名的共享平台：不能用通配 */
const SHARED_SUFFIXES = [
  'vercel.app',
  'now.sh',
  'netlify.app',
  'github.io',
  'gitlab.io',
  'pages.dev',
  'workers.dev',
  'onrender.com',
  'herokuapp.com',
  'web.app',
  'firebaseapp.com',
  'fly.dev',
  'railway.app',
  'up.railway.app',
  'glitch.me',
  'repl.co',
  'replit.dev',
  'surge.sh',
  'ngrok.io',
  'ngrok-free.app',
  'ngrok.app',
  'trycloudflare.com',
  'loca.lt',
  'azurewebsites.net',
  'appspot.com',
  'cloudfront.net',
  'amplifyapp.com',
];

export interface AllowList {
  /** 写了 *：不限制哪个网页可以建立实时连接 */
  any: boolean;
  /** 标准化后的精确来源（例如 https://animal-poker-club.vercel.app） */
  exact: Set<string>;
  /** 通配子域名：协议、主机后缀（小写，不含开头的点）、端口（默认端口为空） */
  wild: { protocol: string; suffix: string; port: string }[];
  /** 无法使用的条目（格式错误、通配了共享平台）及原因，用于日志 */
  rejected: { entry: string; reason: string }[];
}

function isSharedSuffix(host: string) {
  return SHARED_SUFFIXES.some((s) => host === s || host.endsWith('.' + s));
}

/** 解析允许列表（不读取、不输出任何敏感值：这里只有网址） */
export function parseAllowList(entries: string[] | string = process.env.APC_ALLOWED_ORIGINS ?? ''): AllowList {
  const list: AllowList = { any: false, exact: new Set(), wild: [], rejected: [] };
  const raw = Array.isArray(entries) ? entries : entries.split(',');
  for (const e0 of raw) {
    const entry = e0.trim().replace(/\/+$/, '');
    if (!entry) continue;
    if (entry === '*') {
      list.any = true;
      continue;
    }
    const wild = /^(https?):\/\/\*\.(.+)$/i.exec(entry);
    let u: URL;
    try {
      // 通配：用一个占位子域名解析，借用 URL 的标准化（大小写、默认端口）
      u = new URL(wild ? `${wild[1]}://x.${wild[2]}` : entry);
    } catch {
      list.rejected.push({ entry, reason: '不是有效的网址' });
      continue;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      list.rejected.push({ entry, reason: '只支持 http / https' });
      continue;
    }
    if (u.username || u.password || u.search || u.hash || u.pathname !== '/') {
      list.rejected.push({ entry, reason: '只能写协议 + 主机 + 端口，不能带路径或参数' });
      continue;
    }
    if (u.hostname.includes('*')) {
      list.rejected.push({ entry, reason: '通配只能写在最前面，例如 https://*.example.com' });
      continue;
    }
    if (wild) {
      const suffix = u.hostname.slice(2); // 去掉占位的 “x.”
      if (!suffix.includes('.') || isSharedSuffix(suffix)) {
        list.rejected.push({ entry, reason: '通配范围太大（顶级域名或任何人都能注册子域名的共享平台），请写完整网址' });
        continue;
      }
      list.wild.push({ protocol: u.protocol, suffix, port: u.port });
    } else {
      list.exact.add(u.origin);
    }
  }
  return list;
}

let cached: { raw: string; list: AllowList } | null = null;
/** 当前环境变量对应的允许列表（环境变量变化时重新解析；无法使用的条目只警告一次） */
function currentList(): AllowList {
  const raw = process.env.APC_ALLOWED_ORIGINS ?? '';
  if (cached?.raw !== raw) {
    const list = parseAllowList(raw);
    for (const r of list.rejected) console.warn(`[服务器] APC_ALLOWED_ORIGINS 中的“${r.entry}”被忽略：${r.reason}`);
    cached = { raw, list };
  }
  return cached.list;
}

/** 兼容旧接口：允许列表里明确写出的地址（标准化后） */
export function allowedOrigins(): string[] {
  return [...currentList().exact];
}

/** 把 Origin 标准化成“协议://主机[:非默认端口]”；不是有效的 http(s) 来源（包括 "null"）时返回 null */
export function normalizeOrigin(origin: string): string | null {
  try {
    const u = new URL(origin);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin;
  } catch {
    return null;
  }
}

/**
 * 来源是否在允许列表中明确列出（不含“同一个网站”，也不含 *）。
 * 用于：登录 Cookie、跨站读取接口、写操作的跨站检查，所以 * 在这里不算。
 */
export function inAllowList(origin: string, list: AllowList | string[] = currentList()): boolean {
  const l = Array.isArray(list) ? parseAllowList(list) : list;
  const o = normalizeOrigin(origin);
  if (!o) return false;
  if (l.exact.has(o)) return true;
  const u = new URL(o);
  return l.wild.some((w) => u.protocol === w.protocol && u.port === w.port && u.hostname.endsWith('.' + w.suffix));
}

function firstHeader(v: string | string[] | undefined): string {
  const s = Array.isArray(v) ? v[0] : v;
  return (s ?? '').split(',')[0].trim().toLowerCase();
}

/**
 * Origin 的主机是否就是这个请求的主机（同一个网站）。
 * 只比较主机和端口、不比较协议：TLS 常常在前面的代理上结束，服务器看到的协议不可靠；
 * 浏览器里的网页无法伪造 Origin，也无法修改 Host / X-Forwarded-Host。
 */
export function isSameSite(req: http.IncomingMessage, origin: string): boolean {
  const o = normalizeOrigin(origin);
  if (!o) return false;
  const host = firstHeader(req.headers['x-forwarded-host']) || firstHeader(req.headers.host);
  if (!host) return false;
  try {
    // 用同一个协议解析两边，去掉默认端口后比较（例如 example.com 与 example.com:443）
    const proto = new URL(o).protocol;
    return new URL(o).host === new URL(`${proto}//${host}`).host;
  } catch {
    return false;
  }
}

/**
 * 是否允许建立实时连接：没有 Origin（非浏览器客户端）、同一个网站、允许列表中的地址；
 * 允许列表写了 * 时不限制。没有设置允许列表时只允许同一个网站。
 */
export function originAllowed(req: http.IncomingMessage): boolean {
  const raw = req.headers.origin;
  const origin = Array.isArray(raw) ? raw[0] : raw;
  if (origin === undefined || origin === '') return true;
  if (isSameSite(req, origin)) return true;
  const list = currentList();
  return list.any || inAllowList(origin, list);
}
