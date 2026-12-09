// Phase 7.2.3.4-e E3：跨版本兼容测试的辅助脚本（不是测试文件本身）。
// 在某一个版本的代码里运行，用那个版本的客户端代码（src/net/validate.ts 的 parseServerMessage、
// serverText / describeServerMessage、noticeText、systemChatText、quickChatText、localizeDialogue）
// 按那个版本 netClient / ChatPanel 的调用方式，解析并显示 dump-server-messages.ts 录下的消息，输出简体中文与英文的显示结果。
// 用法（在要测试的版本的根目录）：npx tsx tests/e3/client-eval.ts <消息文件> <输出文件>
// 这里不渲染 React 组件，只运行决定“显示什么文字”的同一批函数；不是浏览器测试。
import fs from 'node:fs';

// i18n 读取 localStorage（设置保存位置）：Node 里给一个内存版本
const g = globalThis as any;
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};
g.window ??= globalThis;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
g.localStorage ??= mem();
g.sessionStorage ??= mem();

const validate = await import('../../src/net/validate');
const st: any = await import('../../src/ui/common/serverText');
const sc: any = await import('../../src/ui/common/systemChat');
const gt: any = await import('../../src/ui/common/gameText');
const dl: any = await import('../../src/i18n/dialogue');
const E1 = typeof st.describeServerMessage === 'function';
const LANGS = ['zh-CN', 'en'] as const;

type Row = { group: string; client: string; i: number; t: string; kind: string; source: string; out: Record<string, string>; severity?: string; via?: string; hasCode?: boolean; hasSys?: boolean };

/** 与这个版本的 netClient / ChatPanel 相同的显示逻辑 */
function display(m: any): { kind: string; source: string; text: (lang: string) => string; severity?: string; via?: string; hasCode?: boolean; hasSys?: boolean }[] {
  const rows: ReturnType<typeof display> = [];
  const chatRow = (c: any) => {
    if (c.kind === 'system') rows.push({ kind: 'system', source: c.text, text: (l) => sc.systemChatText(c.text, l, c.sys), hasSys: 'sys' in c });
    else if (c.kind === 'chat') rows.push({ kind: c.dialogue ? 'ai-line' : 'player-chat', source: c.text, text: (l) => (c.dialogue ? dl.localizeDialogue(c.dialogue, c.text, l, 'off') : gt.quickChatText(c.text, l)) ?? '(不显示)' });
  };
  switch (m.t) {
    case 'error':
      rows.push(
        E1
          ? { kind: 'error', source: m.message, text: (l) => st.describeServerMessage(m, l).text, severity: st.describeServerMessage(m, 'en').severity, via: st.describeServerMessage(m, 'en').via, hasCode: 'code' in m }
          : { kind: 'error', source: m.message, text: (l) => st.serverText(m.message, l), severity: 'error', hasCode: 'code' in m },
      );
      break;
    case 'ack':
      if (E1 ? !m.ok && !m.duplicate && (m.message || m.code) : !m.ok && !m.duplicate && m.message)
        rows.push(
          E1
            ? { kind: 'ack', source: m.message, text: (l) => st.describeServerMessage(m, l, 'action').text, severity: st.describeServerMessage(m, 'en', 'action').severity, via: st.describeServerMessage(m, 'en', 'action').via, hasCode: 'code' in m }
            : { kind: 'ack', source: m.message, text: (l) => st.serverText(m.message, l, 'action'), severity: 'error', hasCode: 'code' in m },
        );
      break;
    case 'notice':
      rows.push({ kind: 'notice-' + m.kind, source: m.message, text: (l) => st.noticeText(m.kind === 'replaced' ? 'replaced' : 'shutdown', m.message, l), severity: 'error' });
      break;
    case 'chat':
      chatRow(m.message);
      break;
    case 'chatHistory':
      for (const c of m.messages) chatRow(c);
      break;
  }
  return rows;
}

const [input, output] = process.argv.slice(2);
const dump = JSON.parse(fs.readFileSync(input, 'utf8')) as Record<string, Record<string, any[]>>;
const rows: Row[] = [];
let parsed = 0;
const parseFailures: string[] = [];
for (const [group, clients] of Object.entries(dump))
  for (const [client, msgs] of Object.entries(clients))
    msgs.forEach((raw, i) => {
      const m = validate.parseServerMessage(JSON.stringify(raw));
      if (!m) return void parseFailures.push(`${group}/${client}#${i} ${raw.t}`);
      parsed++;
      for (const d of display(m)) {
        const out: Record<string, string> = {};
        for (const l of LANGS) out[l] = d.text(l);
        rows.push({ group, client, i, t: raw.t, kind: d.kind, source: d.source, out, severity: d.severity, via: d.via, hasCode: d.hasCode, hasSys: d.hasSys });
      }
    });
const bad = rows.filter((r) => Object.values(r.out).some((s) => typeof s !== 'string' || s.trim() === '' || s.includes('[object Object]') || /\{\w+\}/.test(s) || s === 'undefined'));
fs.writeFileSync(output, JSON.stringify({ client: E1 ? 'E1' : 'ed5ceb0', parsed, parseFailures, rows, bad }, null, 1));
console.log(`client=${E1 ? 'E1' : 'ed5ceb0'} parsed=${parsed} parseFailures=${parseFailures.length} displayed=${rows.length} bad=${bad.length}`);
process.exit(0);
