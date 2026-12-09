# Phase 7.2.3.4-e E3 兼容性测试报告

> 本阶段只做测试、验证、测试辅助代码与本报告。没有修改生产业务代码、协议设计或版本、游戏规则 / RNG / 赔率 / 派彩；没有 Commit、Push、部署，也没有连接 Redis / Upstash。
> 所有“浏览器”结果都来自本机 Claude 内置浏览器 + 本机静态服务器，不是 Vercel 生产环境；所有“多人”结果都是测试代码或同一个测试人员操作的两个标签页，不是真人玩家。

---

## 1. Executive Summary（摘要）

- 测试对象：E1（`e728e74`，客户端代码优先兼容层）+ E2（`8265794`，服务器发送 `code / params / sys`），对照旧版本 `ed5ceb0`（E1 之前的客户端与服务器）。
- 测试记录共 **32** 条：**PASS 25 · FAIL 0 · NOT VERIFIED 7**。7 条 NOT VERIFIED 全部是本环境无法取得真实证据的生产 / 真机 / 真人项目（第 14 节）。
- 新旧客户端 × 新旧服务器：
  - **Node 跨版本测试覆盖四种组合**（新+新、新客户端+旧服务器、旧客户端+新服务器、旧+旧；每种 421～423 条真实服务器消息），全部能正常解析与显示，**0 条解析失败、0 条空白 / `[object Object]` / 占位符**。
  - **本机浏览器只覆盖三种组合**：新+新、旧客户端+新服务器、新客户端+旧服务器。
  - **旧客户端 + 旧服务器没有浏览器测试证据**；它只在 Node 跨版本测试中作为对照基线。
- 旧客户端连接新服务器时，显示结果与连接旧服务器**逐条完全相同**（208 条可对齐消息，差异 0）。
- 中英文同房：两个连接收到的服务器字节完全相同，各自按自己的语言显示；快捷聊天双向翻译；玩家打的“像系统消息的文字”仍按玩家聊天显示。
- 安全：玩家无法通过 WebSocket 伪造系统消息、`sys`、`code`、`notice`、`error` 或 `chatHistory`；异常 `code / params / sys` 被客户端丢弃，不会被当成可信系统消息。
- 回归：完整测试、类型检查、生产构建、三个游戏模拟全部通过；`src/core` 中所有游戏引擎目录与 `ed5ceb0` 相比**0 行差异**。
- 发现：**没有发现 E1 / E2 引入的缺陷**。有 3 条观察（第 13 节），都是 E1 / E2 之前就存在、或刻意没改的显示问题，没有修复。
- **最终结论：PASS WITH LIMITATIONS**（限制 = 第 14 节的 7 项生产 / 真机 / 真人项目未验证）。

## 2. Scope（范围）

| 范围内 | 范围外（未做） |
|---|---|
| E3-01～E3-09 全部测试项 | 修改服务器协议设计或 `PROTOCOL_VERSION` |
| 测试辅助代码：`tests/protocol-compat-e3.test.ts`、`tests/e3/dump-server-messages.ts`、`tests/e3/client-eval.ts` | 修改游戏规则、RNG、赔率、派彩、游戏引擎 |
| 本机 Node 测试、本机真实 WebSocket（localhost）、本机内置浏览器 | 修改生产业务逻辑、修改 E1 / E2 实现 |
| 跨版本测试（`git worktree` 检出 `ed5ceb0`，测试结束后删除） | Commit / Push / Vercel 部署 / Redis / Upstash 数据 / E4 |
| 本报告 | 清理、删除、覆盖或格式化未跟踪文档 |

## 3. Git 初始状态

| 项目 | 值 |
|---|---|
| 分支 | `main` |
| HEAD | `8265794f28929bf53635ce9b96cd2a1f263fcb46`（feat(i18n): add server message codes (E2)） |
| 相对 `origin/main` | 领先 5 个提交（未 Push） |
| 已跟踪文件的修改 | 无（`git status` 中没有 ` M`） |
| 未跟踪文件（测试前） | `docs/PHASE_7_2_3_4E_E2_PLAN.md`、`docs/PHASE_7_2_3_4E_PROTOCOL_DESIGN.md`、`docs/PHASE_7_2_3_4_LOCALIZATION_AUDIT.md`、`docs/PHASE_7_2_3_LOCALIZATION_AUDIT.md`、`docs/PHASE_7_2_3_ZH_INVENTORY.tsv` |
| 未跟踪文档保护 | 测试前记录 SHA-1，测试后 `shasum -c` 全部 `OK`（第 12 节） |
| `api/ws.js` | SHA-1 `79a1b0946c6cad7ea7ce0039eab529aa3a1efcba`（E2 提交时的值）；测试期间 `npm run build` 重新生成后不变 |

## 4. 环境 / 工具

| 项目 | 值 |
|---|---|
| 系统 | macOS 27.0.1（本机） |
| Node | v24.22.3（本机安装的 Node） |
| 测试框架 | Vitest（`npx vitest run`），tsx（跨版本脚本） |
| WebSocket | `ws` 库；服务器用 `server/index.ts` 的 `createServer(0, …)` 在 localhost 随机端口启动；房间存储用进程内 `MemoryHub`（没有 Redis） |
| 浏览器 | Claude 桌面版内置浏览器（测试时没有读取浏览器版本或 User-Agent，内核与版本未核实）。用 `localhost` 与 `127.0.0.1` 两个来源，使两个标签页的 localStorage（语言设置）相互独立 |
| 本机静态服务器 | 临时脚本 `staticws.mjs`（放在会话临时目录，不在仓库里）：同一端口提供网页（`dist/`）与 `api/ws.js` 的 WebSocket，与线上“同一个网址”的部署方式相同。端口 4010 = 新客户端 + 新服务器；4011 = 旧客户端（`ed5ceb0` 构建）+ 新服务器；4012 = 新客户端 + 旧服务器（`ed5ceb0` 的 `api/ws.js`，SHA-1 `22e3c7b…`） |
| 旧版本 | `git worktree add <临时目录>/wt-old ed5ceb0`（共享 node_modules）；测试结束后删除。完整步骤见 4.1 |
| 环境变量 | 没有任何 Redis / KV / Upstash 变量（`env | grep -ic redis…` = 0），没有 `.env` 文件 |

### 4.1 跨版本测试复现步骤（E3-01a / E3-02a / E3-03a）

`<临时目录>` 和 `<输出目录>` 是仓库以外的任意目录。录音与显示结果文件不保存在仓库里。

```bash
# 0. 准备旧版本：在仓库根目录（包含 E1 / E2 的提交，本次为 8265794）执行
git worktree add <临时目录>/wt-old ed5ceb0
ln -s "$PWD/node_modules" <临时目录>/wt-old/node_modules
# ed5ceb0 没有这三个文件：复制当前版本的文件进去（它们只调用那个版本自己的 server/ 与 src/ 代码）
mkdir -p <临时目录>/wt-old/tests/e3
cp tests/e2-scenario.ts <临时目录>/wt-old/tests/
cp tests/e3/dump-server-messages.ts tests/e3/client-eval.ts <临时目录>/wt-old/tests/e3/
```

```bash
# 1. 录音：每个版本的服务器各录一次
npx tsx tests/e3/dump-server-messages.ts <输出目录>/new-server.json
```

```bash
cd <临时目录>/wt-old && npx tsx tests/e3/dump-server-messages.ts <输出目录>/old-server.json
```

```bash
# 2. 显示：新客户端（在仓库根目录）分别显示两份录音
npx tsx tests/e3/client-eval.ts <输出目录>/old-server.json <输出目录>/newclient-old.json
```

```bash
npx tsx tests/e3/client-eval.ts <输出目录>/new-server.json <输出目录>/newclient-new.json
```

```bash
# 3. 显示：旧客户端（在 ed5ceb0 worktree 里）分别显示两份录音
cd <临时目录>/wt-old && npx tsx tests/e3/client-eval.ts <输出目录>/old-server.json <输出目录>/oldclient-old.json
```

```bash
cd <临时目录>/wt-old && npx tsx tests/e3/client-eval.ts <输出目录>/new-server.json <输出目录>/oldclient-new.json
```

```bash
# 4. 结束后删除 worktree
git worktree remove --force <临时目录>/wt-old
```

```bash
git worktree prune
```

确认确实运行了对应版本的代码：
- `client-eval.ts` 会输出 `client=ed5ceb0` 或 `client=E1`，依据是那个版本有没有 `describeServerMessage`。
- 旧服务器录音中带 `code` 的消息是 0 条、带 `sys` 的系统聊天是 0 条；新服务器录音分别是 84 条、115 条。

**对齐比较用的是临时脚本 `analyze.py`。** 它放在会话临时目录，**没有保存在仓库里**，所以第 6、7 节中“208 条可对齐、显示差异 0 条”等结论不能只靠仓库里的文件直接重现。它的方法如下：
1. 读取四份显示结果，去掉 AI 台词行（随机）。
2. 把 6 位房间代码统一替换为 `<CODE>`。
3. 按“录音分组 + 客户端”分组，先确认新旧服务器两份录音的消息种类、原文和顺序逐条相同（不同 0 条），再逐条比较中文与英文显示。
4. 检查英文时，先去掉固定的测试玩家名字和 `玩家NNNN` 形式的名字，再查找中文字符。

本机浏览器测试用的静态服务器 `staticws.mjs` 也是临时脚本，同样没有保存在仓库里。

测试环境标记：**Node** = 只在 Node 中调用函数；**Integration** = 本机真实 WebSocket 服务器 + 测试客户端；**Mock** = 模拟数据或模拟网络；**Browser** = 本机内置浏览器的真实页面（不是生产）。

## 5. 完整测试矩阵

| Test ID | 环境 | 场景 | 状态 |
|---|---|---|---|
| E3-01a | Integration（跨版本） | 旧客户端 `ed5ceb0` × 新服务器 E2：完整场景 + 双语同房 + 通知 | PASS |
| E3-01b | Browser（本机） | 旧客户端构建 × 新服务器，English：错误提示、系统消息、开局与操作 | PASS |
| E3-02a | Integration（跨版本） | 新客户端 E1 × 旧服务器 `ed5ceb0` | PASS |
| E3-02b | Browser（本机） | 新客户端构建 × 旧服务器，English：错误提示、系统消息、开局 | PASS |
| E3-03a | Integration（跨版本） | 新客户端 × 新服务器：代码优先、参数插值、sys、类别、中英文 | PASS |
| E3-03b | Browser（本机） | 新 × 新，中英文两个标签页：提示与系统消息 | PASS |
| E3-04a | Node | 未知 code、无 params、错误类型、缺字段、超长、特殊字符、原型污染、无 code（13 个用例） | PASS |
| E3-04b | Node | 不允许的 sys / 不合格参数 / 出现在普通聊天上的 sys | PASS |
| E3-05a | Integration | 连接 → 主动断开 → 同会话重连 | PASS |
| E3-05b | Integration（模拟网络中断） | 不发关闭帧断开；断线期间房主离开；重连后状态一致 | PASS |
| E3-05c | Integration | 重连后收到新旧格式混合的聊天记录 | PASS |
| E3-05d | Integration | 重复消息（同 actionId 两次） | PASS |
| E3-05e | Integration | 迟到的消息（离开房间后才到的 ack）与顺序 | PASS |
| E3-05f | Browser（本机） | 刷新页面（推断在宽限期内重连，未计时）、关闭标签页（超过宽限期）、重新打开 | PASS |
| E3-06a | Integration | 中英文两个连接同房：字节相同、各自语言、快捷聊天双向、四类文字分开 | PASS |
| E3-06b | Browser（本机） | 中英文两个标签页同房：同上 + 开局 + 重连后聊天记录 | PASS |
| E3-07a | Integration | ROOM_CLOSED 三种原因（waiting / finished / empty） | PASS |
| E3-07b | Integration | 服务器重启通知、座位被取代通知、断线 / 重连提示 | PASS |
| E3-07c | Node（源代码 / 样式检查） | 严重程度表与颜色样式的一致性 | PASS（附观察 O1） |
| E3-08a | Integration | 经真实 WebSocket 伪造系统聊天、sys、code、notice、error、chatHistory、`__proto__` | PASS |
| E3-08b | Browser（本机） | 玩家输入像系统消息的文字 + `<b>` 标签 | PASS |
| E3-08c | Node | `PROTOCOL_VERSION` 仍为 5 | PASS |
| E3-09a | Node | 完整测试套件 | PASS |
| E3-09b | Node | 21 点 / 百家乐 / 老虎机模拟 | PASS |
| E3-09c | Node（git diff） | 游戏引擎 / RNG / 派彩代码与 `ed5ceb0` 相比的差异 | PASS（0 行） |
| N1 | — | 多个 Vercel 函数实例并存（新旧实例同时在线） | NOT VERIFIED |
| N2 | — | Upstash 存储与大小限制 | NOT VERIFIED |
| N3 | — | 真实浏览器兼容性（Safari、Firefox、旧版 Chrome 等） | NOT VERIFIED |
| N4 | — | iPhone / Android 真机 | NOT VERIFIED |
| N5 | — | 真实的中英文双语玩家 | NOT VERIFIED |
| N6 | — | 真实网络断线（Wi-Fi / 移动网络切换、丢包、延迟） | NOT VERIFIED |
| N7 | — | 生产环境兼容性（https://animal-poker-club.vercel.app） | NOT VERIFIED |

合计 32 条：PASS 25，FAIL 0，NOT VERIFIED 7。

版本组合的覆盖：Node 跨版本测试覆盖四种组合；浏览器（E3-01b、E3-02b、E3-03b / E3-06b）只覆盖三种。**旧客户端 + 旧服务器没有浏览器测试证据**，只在 Node 中作为对照基线，不单独计为一条测试记录。

## 6. 逐项状态（场景 / 预期 / 实际 / 证据）

### E3-01 新服务器 + 旧客户端

**E3-01a（Integration，跨版本）**
- 步骤（完整命令见 4.1）：在新版本根目录运行 `npx tsx tests/e3/dump-server-messages.ts`，录下 E2 服务器发给 8 个场景客户端与 3 个双语客户端的全部原始消息；把 `tests/e2-scenario.ts` 与 `tests/e3/*.ts` 复制进 `ed5ceb0` worktree 后，在 worktree 里运行 `npx tsx tests/e3/client-eval.ts <录音> <输出>`，用旧客户端自己的 `validate.ts / serverText.ts / systemChat.ts / gameText.ts / dialogue.ts`，按旧 `netClient / ChatPanel` 的调用方式显示每一条消息（中文与英文各一次）。对旧服务器录音做同样的事作为对照。
- 预期：旧客户端忽略多出的 `code / params / sys`，显示与连接旧服务器时完全相同；没有解析失败、空白或对象文字。
- 实际：
  - 新服务器 421 条消息，旧客户端解析失败 0、显示 217 行、坏行 0。
  - 录音中带 `code` 的消息共 **84 条**：其中 **81 条**显示为提示（44 条失败的 ack + 37 条 error）；另外 3 条是 `duplicate: true` 的重复 ack，新旧客户端都按设计不提示。
  - 带 `sys` 的系统聊天 115 条。旧客户端忽略 `code / sys`，照常显示原文反查结果。
  - 与旧服务器对照：208 条可对齐的确定性消息（房间代码统一替换为 `<CODE>`，AI 随机台词另计），**中英文显示差异 0 条**。这个对齐与比较由临时脚本 `analyze.py` 完成，脚本没有保存在仓库里（见 4.1）。
- 证据：`client=ed5ceb0 parsed=421 parseFailures=0 displayed=217 bad=0`；临时脚本 `analyze.py`（未保存在仓库）输出 `E3-01 old client: display differs old-vs-new server: 0 []`。
- 状态：**PASS**

**E3-01b（Browser，本机，不是生产）**
- 步骤：在 `ed5ceb0` worktree 里 `npx vite build` 得到旧网页；本机端口 4011 提供旧网页 + 新的 `api/ws.js`（SHA-1 `79a1b09…`）；内置浏览器打开 `http://127.0.0.1:4011`，切换 English；加入不存在的房间 `ZZZZZZ`；创建房间、添加 AI、开局、跟注。
- 预期：英文提示正常；系统消息英文；游戏正常进行。
- 实际：提示 `toast error | Room not found. Please check the room code.`；聊天：`Room 8LGXGJ created. Send the room code to your friends!` / `Clever Cat (Smart Cat · AI) joined the table` / `The game has started! Good luck, everyone 🍀`；本局记录显示盲注、跟注、过牌；控制台只有本机静态服务器造成的 426（见观察 O3），没有脚本错误。
- 状态：**PASS**

### E3-02 旧服务器 + 新客户端

**E3-02a（Integration，跨版本）**
- 步骤：旧服务器录音（`ed5ceb0`，423 条）交给 E1 客户端显示。
- 预期：没有 `code / sys` 时退回原文反查；中文与旧行为相同；不能识别的原文用安全的通用英文。
- 实际：解析失败 0，显示 218 行，坏行 0。显示出来的 error / ack 提示共 81 条：原文反查 77 条、通用退回 4 条。4 条通用退回是 `下注必须大于 0`、`下注必须是整数`、`虚拟金币不够这一注`、`这台机器的下注只能是 5 / 10 / 25 / 50 / 100 / 250`（老虎机下注错误，旧客户端原来也没有对应翻译），英文显示 `That action couldn’t be completed.`，不出现中文。中文显示与服务器原文完全相同（不一致 0 条）。
- 证据：`client=E1 parsed=423 parseFailures=0 displayed=218 bad=0`；`no via: Counter({'text': 77, 'fallback': 4})`。
- 状态：**PASS**

**E3-02b（Browser，本机，不是生产）**
- 步骤：端口 4012 提供新网页（`npm run build` 产物）+ 旧的 `api/ws.js`（`ed5ceb0`，SHA-1 `22e3c7b…`）；打开 `http://127.0.0.1:4012`，English；加入 `ZZZZZZ`；创建房间、添加 AI、开局。
- 实际：`toast error | Room not found. Please check the room code.`；聊天：`Room 4MPYZR created. …` / `Clever Cat (Smart Cat · AI) joined the table` / `The game has started! Good luck, everyone 🍀`。没有脚本错误。
- 状态：**PASS**

### E3-03 新服务器 + 新客户端

**E3-03a（Integration，跨版本）**
- 实际：
  - 421 条消息：解析失败 0，坏行 0。
  - 显示出来的 error / ack 提示 81 条**全部走代码**（`via: code 81`），没有一条缺少 `code`。录音中带 `code` 的消息共 84 条，多出的 3 条是不显示的重复 ack。
  - 系统聊天 115 条**全部带 `sys`**（缺少 0 条）。
  - 中文显示与服务器原文完全相同（0 条不同）。
  - 英文显示去掉玩家名字后不含任何中文：唯一含中文的“行”是 AI 中文台词，英文模式按设计不显示，记为 `(不显示)`，不是显示出来的中文。
  - 与“新客户端 × 旧服务器”相比，英文只差 4 条，都是 E2 让这 4 条老虎机 / 下注提示变得更具体：通用的 `That action couldn’t be completed.` 变成 `Invalid bet.` 或 `Not enough coins`，严重程度从 error 变为 warning（琥珀色提醒）。这是 E2 计划中的预期改进，不是回归。
  - 严重程度：ack warning 44；error warning 19；error error 16；error notice 2（ROOM_CLOSED）。
  - 房间关闭英文：`The room waited too long without starting, so it closed. Please create a new room.`（notice）。
- 状态：**PASS**

**E3-03b（Browser，本机）**
- 实际：新 × 新（端口 4010），English 标签页加入正在进行中的房间，显示 `toast error | The game has already started, so you can’t join right now.`；登记表中 `ROOM_IN_PROGRESS` 是 error，颜色一致。系统消息见 E3-06b。
- 状态：**PASS**

### E3-04 未知代码与异常参数（Node，`tests/protocol-compat-e3.test.ts`）

每个用例都把原始 JSON 交给 E1 的 `parseServerMessage`，再交给 `describeServerMessage`（中文与英文各一次）。检查以下五点：
- 结果是非空字符串；
- 没有 `[object Object]`、`undefined`、`{占位符}`、`<img`；
- 中文与原文相同；
- 英文不含中文；
- 解析后留下的 `code` 一定在登记表里，`params` 是无原型对象。

| 用例 | 结果 |
|---|---|
| 1 未知 code `FUTURE_CODE_X` | code 被丢弃，按原文反查显示 |
| 2 code 存在但没有 params（`HOST_ONLY`） | code 被丢弃（缺少必需参数），按原文反查 |
| 3 / 3b / 3c params 是字符串、数组、对象值 | 全部丢弃，按原文反查 |
| 4 缺必需字段（`INVALID_BET` 只有 variant） | 丢弃，原文反查 `最低下注 20` |
| 5 / 5b 参数超长（65 字符）、名字超过 8 个 | 丢弃 |
| 6 特殊字符 `<img src=x onerror=alert(1)>` | 丢弃，不会出现在显示文字中 |
| 6b `__proto__` 原型污染 | 丢弃，没有污染 |
| 8 没有 code / params（旧服务器） | 原文反查，中文原样 |
| 8b 没有 message、只有 code 的 ack | 显示 `ROOM_FULL` 的英文；中文显示中文翻译 |
| 8c 完全认不出的新原文 | 中文原样；英文用安全的通用退回文字 |
| 7 sys：不允许的代码、对象参数、多余参数、字符串 sys、普通聊天上带 sys | 全部被丢弃；系统消息退回原文反查 `Bob joined the room`；普通聊天原样显示玩家写的字，不被翻译成系统消息 |

- 证据：`npx vitest run tests/protocol-compat-e3.test.ts` → 25 passed（E3-04 占 14 个）。没有降低任何验证标准：E1 的 `checkMsgMeta / checkSysRef` 没有修改。
- 状态：E3-04a **PASS**，E3-04b **PASS**

### E3-05 WebSocket 生命周期

以下都在本机真实 WebSocket 上进行（`ws://localhost:<随机端口>/ws`），断线宽限 30 毫秒（测试设置），属于模拟网络。

| ID | 场景 | 实际 |
|---|---|---|
| E3-05a | 主动断开（关闭帧）→ 同 sessionId 重连 | 房主收到 `PLAYER_DISCONNECTED`、`PLAYER_RECONNECTED` 两条带 sys 的系统消息，英文 `Emma disconnected`、`Emma reconnected`；重连后 playerId 相同，聊天记录中所有系统消息都带 sys |
| E3-05b | `terminate()` 直接断开 TCP（不发关闭帧）；断线期间房主离开；再重连 | 重连后房主是 Emma、成员只剩 Emma；聊天记录中有 `MEMBER_REMOVED`、`NEW_HOST`，英文 `阿福 left the room`、`Emma is now the host`（玩家名字原样） |
| E3-05c | 房间里有旧实例写的、没有 sys 的系统消息（直接写入房间记录模拟），重连后收到混合记录 | 同一批记录里既有带 sys 的也有不带的；英文逐条正确（`Bob joined the room`、`The host brought everyone back to the lobby`、`Emma joined the room`），去掉名字后不含中文；中文与原文完全相同 |
| E3-05d | 同一个 actionId 发两次 | 第二次 ack 带 `duplicate: true`，其余字段（ok / message / code / params）与第一次完全相同；按 `netClient` 的条件 `!msg.ok && !msg.duplicate && (msg.message \|\| msg.code)` 只提示一次 |
| E3-05e | 下注后立即离开，再发一个下注（迟到的操作） | 顺序：第一个 ack → `room: null` → 第二个 ack；第二个 ack 为 `{ok:false, message:'当前没有进行中的游戏', code:'NO_ACTIVE_GAME'}`；中英文都能显示 |
| E3-05f（Browser） | 内置浏览器：English 标签页在德州扑克进行中**刷新**；之后**关闭标签页** 6 秒，再打开 | 刷新：重新连接后回到同一局（第 1 手，手牌 3♥ 8♣ 不变），聊天记录全部是英文，中文标签页没有收到断线提示。服务器的断线宽限默认是 2.5 秒（`disconnectGraceMs`）。没有出现断线提示，所以**推断**这次重连发生在宽限期内；重连耗时**没有实际测量**。关闭：中文标签页收到 `扑克王Emma 断线了`。新标签页的 sessionStorage 是新的，所以不会自动回到座位（现有设计）；用房间代码加入时收到英文提示 `The game has already started, so you can’t join right now.` |

- 状态：E3-05a～f 全部 **PASS**。真实网络断线（Wi-Fi 切换、移动网络、丢包）见 N6，**NOT VERIFIED**。

### E3-06 中英文玩家同房

**E3-06a（Integration）**
- 场景：两个连接 A（中文显示）和 B（英文显示）进同一个房间。
  - A 发快捷聊天 `好牌！`，B 发 `谢谢！`；B 还手打一条 `Emma 加入了房间`。
  - B 不是房主，尝试开始游戏；A 添加 AI（疯狂青蛙），双方准备，A 开局。
- 实际：
  - 两个连接最后收到的房间 JSON 完全相同。
  - 共享的 7 条聊天，两边收到的原始字节**完全相同**（服务器不知道玩家的语言；`protocol.ts` 里没有语言字段）。
  - 系统消息：A 显示中文原文，B 显示 `Emma joined the room`、`The game has started! Good luck, everyone 🍀` 等，去掉名字后没有中文。
  - 快捷聊天：A 看到 `好牌！ / 谢谢！`，B 看到 `Nice hand! / Thanks!`。
  - 手打的 `Emma 加入了房间`：两边都按玩家聊天原样显示，没有 sys，不被翻译。
  - 开始游戏被拒绝的提示只发给 B（A 没有收到任何错误），B 显示 `Only the host can start the game.`。
  - AI 台词：中文按原文显示。英文有翻译就显示英文，没有就不显示；本次 1 条台词没有英文版本，所以英文不显示，不会出现中文。
  - 两边的牌局手数一致；语言只影响显示。
  - `ChatPanel` 分别用 `localizeDialogue`（AI 台词）、`quickChatText`（玩家聊天）、`systemChatText(m.text, lang, m.sys)`（系统消息）；`netClient` 用 `describeServerMessage`（操作提示）。
- 状态：**PASS**

**E3-06b（Browser，本机，同一个测试人员操作两个标签页，不是真人）**
- 标签页 A：`http://localhost:4010`，简体中文，昵称“赌神猫Tester”。标签页 B：`http://127.0.0.1:4010`，English，昵称“扑克王Emma”。两个来源的 localStorage 独立，确认 A=`zh-CN`、B=`en`。
- A 创建房间 `6N75Z8`，B 加入：两边房间面板显示相同的 2/6 人、1,000 筹码、10/20 盲注、30 秒、保留时间 04:48。
- 快捷聊天：A 点 `好牌！`，B 点 `Thanks!`。
  - A 显示 `赌神猫Tester（你）:好牌！`、`扑克王Emma:谢谢！`。
  - B 显示 `赌神猫Tester:Nice hand!`、`扑克王Emma (You):Thanks!`。
- B 手打 `房主将大家带回了大厅 <b>x</b>`：两边都显示为 `chat-msg chat`（玩家聊天），文字原样，页面中没有生成 `<b>` 元素（`html: false`）。
- A 添加疯狂青蛙 AI 并开局。
  - A 系统消息：`青蛙哥（疯狂青蛙 · AI）加入了牌桌`、`游戏开始！祝大家好运 🍀`。
  - B 系统消息：`Froggy (Crazy Frog · AI) joined the table`、`The game has started! Good luck, everyone 🍀`。
- 本局记录：A 显示 `扑克王Emma 小盲 10 / 青蛙哥 大盲 20 / 你 弃牌`，B 显示 `You posts the small blind 10 / Froggy posts the big blind 20 / 赌神猫Tester folds`，两边事件一致。
- 状态：**PASS**。真实中英文双语玩家见 N5，**NOT VERIFIED**。

### E3-07 房间关闭与通知

**E3-07a（Integration）**
- 场景：对 waiting / finished / empty 三种情况，把房间时间改到一年前，然后调用 `sweep()`。
- 实际：两个客户端都收到 `{t:'error', message: EXPIRY_MESSAGE[reason], code:'ROOM_CLOSED', params:{reason}}`。
  - 英文严重程度 `notice`，提示类型 `info`（中性样式，不是红色错误），英文不含中文。
  - 中文与原文相同。
- 状态：**PASS**

**E3-07b（Integration）**
- 同一 sessionId 第二次连接：第一个连接收到 `notice kind=replaced`，字段只有 `t / kind / message`。中文显示原文，英文显示 `This seat was opened in another tab or page, so this page has been disconnected.`
- `notifyShutdown()`：收到 `notice kind=shutdown`，英文显示 `The server is restarting and this room will close. Please create a new room in a moment.`
- 断线 / 重连英文：`Emma disconnected` / `Emma reconnected`。
- 状态：**PASS**

**E3-07c（Node：源代码与样式检查）**
- 严重程度登记表：error 15、warning 32、notice 2（`ROOM_CLOSED`、`DUPLICATE_ACTION`）。
- 样式：`.toast.error` 红色，`.toast.warning` 琥珀色；info 没有专门样式，使用默认中性样式。所有提示都没有图标。
- 正常到期（ROOM_CLOSED）显示为中性通知，不是严重错误，符合要求。
- 服务器重启通知仍以 `error`（红色）显示：E1 / E2 没有改动 notice 的处理，与 `ed5ceb0` 相同（见观察 O1）。
- 状态：**PASS**（附观察 O1）

### E3-08 系统聊天安全

**E3-08a（Integration）**
- 场景：玩家 A 通过真实 WebSocket 发送以下 7 条：
  1. 带 `kind:'system'`、`from:'system'`、`sys`、`code`、`params` 的 chat；
  2. `<img src=x onerror=alert(1)>`；
  3. 嵌套 `message.kind='system'`；
  4. `t:'error'`；
  5. `t:'notice'`；
  6. `t:'chatHistory'`；
  7. 带 `__proto__.kind='system'` 的 chat。
- 实际：
  - B 只收到 3 条聊天（`房主将大家带回了大厅`、`<img …>`、`ok`），全部 `kind:'chat'`、`from = A 的 playerId`。
  - 字段只有 `from / id / kind / name / text / time`，没有 sys / code。
  - B 没有收到任何 error / notice / chatHistory。
  - 玩家聊天按普通文字显示；`ChatPanel.tsx` 不使用 `dangerouslySetInnerHTML`，React 会转义文字。
- 参照：E2-06 的服务器端安全测试仍全部通过（完整测试套件）。
- 状态：**PASS**

**E3-08b（Browser）**
- 见 E3-06b：玩家手打的“系统消息原文 + `<b>`”在两个标签页都按玩家聊天显示，没有生成 HTML 元素。
- 状态：**PASS**

**E3-08c（Node）**
- `PROTOCOL_VERSION === 5`。
- 状态：**PASS**

### E3-09 游戏回归

- E3-09a 完整测试套件：见第 12 节。**PASS**
- E3-09b 模拟（第 11 节）：**PASS**
- E3-09c `git diff ed5ceb0 HEAD`：
  - 以下目录的差异为 **0 行**：`src/core/poker`、`blackjack`、`baccarat`、`slot`、`cards`、`betting`、`game`、`ai`、`table`，以及 `src/core/refill.ts`。
  - `src/core` 中只有两个文件改动：`messageCodes.ts`（新文件）和 `protocol.ts`（只增加可选的 `code / params / sys` 类型字段）。
  - `server/rooms.ts` 的改动在 E2 已逐项审查过，只是给提示加标签。
  - **PASS**

## 7. 关键证据

```text
# 跨版本 2×2（tests/e3/dump-server-messages.ts + tests/e3/client-eval.ts）
old client (ed5ceb0) × old server: client=ed5ceb0 parsed=423 parseFailures=0 displayed=218 bad=0
new client (E1, HEAD) × old server: client=E1 parsed=423 parseFailures=0 displayed=218 bad=0
old client (ed5ceb0) × new server: client=ed5ceb0 parsed=421 parseFailures=0 displayed=217 bad=0
new client (E1, HEAD) × new server: client=E1 parsed=421 parseFailures=0 displayed=217 bad=0
（消息数量不同的原因：AI 随机台词 9～10 条与时序；确定性消息对齐后完全一致）

# 对齐分析（临时脚本 analyze.py 的输出；脚本未保存在仓库，方法见 4.1）
aligned deterministic rows per combo: 208
server old vs new: rows whose source text/kind/order differ: 0
E3-01 old client: display differs old-vs-new server: 0
E3-01 new-server rows carrying code/sys seen by old client: code 81 sys 115
oo/on/no/nn: zh != source for error/ack/system: 0
no via: {'text': 77, 'fallback': 4}    nn via: {'code': 81}
E1 client en: old server → new server differences: 4（4 条老虎机 / 下注提示变具体）
nn system rows without sys: 0 / 115    nn error/ack rows without code: []
（录音中带 code 的消息 84 条 = 显示的提示 81 条 + 不显示的 duplicate ack 3 条）

# E3 集成测试
npx vitest run tests/protocol-compat-e3.test.ts → Tests 25 passed (25)
E3-06 shared chat=7 AI lines=1 (en shown 0)
```

浏览器证据（页面 DOM 读取结果，节选）：

```text
[4010 B / en]  chat-msg system | Room 6N75Z8 created. Send the room code to your friends!
[4010 B / en]  chat-msg chat   | 赌神猫Tester:Nice hand!
[4010 B / en]  chat-msg chat   | 扑克王Emma (You):房主将大家带回了大厅 <b>x</b>
[4010 B / en]  chat-msg system | Froggy (Crazy Frog · AI) joined the table
[4010 A / zh]  chat-msg chat   | 扑克王Emma:谢谢！
[4010 A / zh]  chat-msg system | 扑克王Emma 断线了
[4010 B / en]  toast error | The game has already started, so you can’t join right now.
[4011 旧客户端 / en] toast error | Room not found. Please check the room code.
[4012 新客户端 + 旧服务器 / en] chat-msg system | Clever Cat (Smart Cat · AI) joined the table
```

## 8. 新旧客户端结论

- **旧客户端 × 新服务器**：完全兼容。多出的可选字段被旧客户端忽略，显示与连接旧服务器逐条相同（差异 0）；本机浏览器中提示、系统消息、开局与操作都正常。
- **新客户端 × 旧服务器**：完全兼容。没有代码时退回原文反查（77 条），中文与旧行为完全相同；4 条旧客户端也不能翻译的老虎机 / 下注提示显示为安全的通用英文，不显示中文、不显示空白。
- **新 × 新**：所有显示出来的 error / ack 提示都走代码（81 / 81），所有系统消息都带 sys（115 / 115）；英文比旧组合更准确（4 条提示变具体），中文不变。
- **旧客户端 × 旧服务器**：只在 Node 跨版本测试中作为对照基线（423 条，解析失败 0，坏行 0），**没有浏览器测试证据**。
- 部署顺序：两种顺序（先服务器后客户端，或先客户端后服务器）在本机测试中都安全。真实 Vercel 新旧实例并存与浏览器缓存旧网页的情况未在生产中验证（N1、N7）。

## 9. 中英文同房结论

- 服务器发给所有人的字节相同，服务器不知道、也不依赖玩家的语言；语言只影响各自客户端的显示。
- 系统消息、玩家聊天、AI 台词、操作提示走四个不同的显示函数，在测试与浏览器中都没有混淆。
- 快捷聊天 zh→en、en→zh 双向翻译正确；手打文字原样显示（不翻译、不当成系统消息）。
- 操作提示只发给操作者本人；另一名玩家的界面不受影响。
- 局限：两个“玩家”是测试代码与同一个测试人员操作的两个标签页，**不是真实的双语玩家**（N5）。

## 10. 系统消息安全

- 玩家不能通过 WebSocket 生成系统消息、sys、code、notice、error 或 chatHistory（E3-08a；E2-06 仍通过）。
- 客户端对 `code / params / sys` 做严格验证：不在登记表、类型错误、缺字段、超长、超过数量、原型污染都会被丢弃；sys 只在 `kind === 'system'` 时保留（E3-04）。
- 被丢弃后退回原文反查；无法识别时英文显示通用文字，不会把未验证的内容当成可信系统消息。
- 特殊字符（`<img …>`、`<b>`）只作为文字显示，没有 HTML 注入（E3-08a / b）。
- 参数只来自服务器的可信数据（玩家名字已经过 `sanitizeName / nicknameError`，房间代码、模式、原因由服务器生成），这一点已由 E2-06 覆盖。

## 11. 游戏回归

| 命令 | 退出码 | 结果摘要 |
|---|---|---|
| `npm run sim:blackjack` | 0 | 卡方全部低于临界值；玩家 43.57% / 庄家 47.86% / 平局 8.57%；庄家优势 0.31%；“没有发现任何问题” |
| `npm run sim:baccarat` | 0 | 闲 44.49%（理论 44.62%）/ 庄 45.86%（理论 45.86%）/ 和 9.64%（理论 9.52%）；“没有发现任何问题” |
| `npm run sim:slot` | 0 | 例：dark-moon 返还率 95.49% / 理论 95.11%（z = 0.26）；“✓ 逐转核对没有发现问题” |
| `git diff ed5ceb0 HEAD -- <引擎目录>` | — | 0 行 |

德州扑克、21 点、百家乐、老虎机的操作、下注、余额、状态与结算由完整测试套件覆盖（第 12 节）；浏览器中德州扑克的盲注、跟注、过牌、弃牌正常。RNG、赔率、派彩代码没有任何改动。

## 12. 构建 / 类型检查 / 完整测试结果

| 命令 | 退出码 | 结果 |
|---|---|---|
| `npx vitest run`（完整套件） | 0 | Test Files 72 passed (72) · Tests 924 passed (924) · 用时 317 秒（含新的 E3 文件 25 个测试） |
| `npx vitest run tests/protocol-compat-e3.test.ts` | 0 | 25 passed (25) |
| `npm run typecheck`（`tsc --noEmit`） | 0 | 没有错误 |
| `npm run build`（tsc + vite build + build-api） | 0 | `✓ 已生成 api/ws.js`；`api/ws.js` SHA-1 仍为 `79a1b0946c6cad7ea7ce0039eab529aa3a1efcba` |
| `npm run sim:blackjack / sim:baccarat / sim:slot` | 0 / 0 / 0 | 见第 11 节 |
| `shasum -c untracked-before.sha`（5 个未跟踪文档） | 0 | 全部 OK |

## 13. 问题与风险

**缺陷：没有发现 E1 / E2 引入的缺陷。** 下面 3 条观察都没有修复（本阶段只授权测试），只供审查。

| ID | 观察 | 来源 | 影响 | 建议 |
|---|---|---|---|---|
| O1 | “服务器正在重启”通知仍以红色 error 提示显示；“座位被取代”会断开连接并显示提示。它们不是“正常过期”，但重启属于计划内的维护，用红色可能比实际严重 | `ed5ceb0` 之前就这样；E1 / E2 刻意没有改 notice | 只影响颜色，文字正确 | 以后可考虑改为 warning（需要另行批准；不在 E 范围） |
| O2 | 英文牌局记录有语法问题：`You posts the small blind 10`、`You calls 10` | Phase 7.2.3.3 的牌局记录翻译（`ed5ceb0` 同样存在），与服务器消息代码无关 | 只影响英文措辞 | 以后的翻译修正阶段处理 |
| O3 | 本机浏览器控制台有 `426 (Upgrade Required)` | 我的临时静态服务器对 `/api/*` 的 HTTP 请求一律回 426，不是应用问题 | 无（测试工具造成） | 无 |

另外，英文模式下动物创建页面仍是中文：这是已知未翻译区域（`b66e079` 提交说明中已列出），不属于 E 阶段。

风险：
- 生产环境多实例与浏览器缓存：新旧 `api/ws.js` 实例同时在线、或玩家浏览器缓存旧网页时，本机测试证明两种组合都兼容，但没有在 Vercel 上实际验证（N1、N7）。
- 聊天记录中新旧格式混合（E3-05c）只在本机模拟（直接写入房间记录）；真实的 Upstash 共享存储未验证（N2）。

## 14. 未验证的生产项目（NOT VERIFIED）

| ID | 项目 | 原因 |
|---|---|---|
| N1 | Vercel 多个函数实例并存（新旧版本同时在线） | 未授权部署；本机只有单进程 |
| N2 | Upstash 存储与大小限制 | 未授权连接 Redis / Upstash；测试只用进程内 MemoryHub |
| N3 | 真实浏览器兼容性（Safari、Firefox、Edge、旧版 Chrome） | 只用了 Claude 内置浏览器，且没有读取它的版本或 User-Agent |
| N4 | iPhone / Android 真机 | 没有真机测试 |
| N5 | 真实的中英文双语玩家 | 双语同房由测试代码与同一个测试人员的两个标签页完成 |
| N6 | 真实网络断线（Wi-Fi / 移动网络切换、丢包、高延迟） | 只在 localhost 模拟（关闭帧、`terminate()`、刷新 / 关闭标签页） |
| N7 | 生产环境兼容性 | 未部署，没有访问生产 |

## 15. 最终结论

**PASS WITH LIMITATIONS**

E3-01～E3-09 的本机测试全部通过，没有发现 E1 / E2 的兼容性或安全缺陷。限制是第 14 节 7 项生产、真机、真人项目没有真实证据，保持 NOT VERIFIED。

## 16. 下一阶段建议（需要另行批准，本阶段没有执行）

1. 审查本报告与测试文件后，决定是否把 `tests/protocol-compat-e3.test.ts`、`tests/e3/*.ts` 与本报告提交。
2. 部署前在 Vercel Preview 环境（不是 Production）做一次真实验证：新旧客户端、两个真实浏览器、两种语言，覆盖 N1 / N2 / N7 的一部分。
3. 安排真人双语测试与真机测试（iPhone Safari、Android Chrome），覆盖 N3 / N4 / N5 / N6。
4. 是否把服务器重启通知改为 warning（O1）、修正英文牌局记录的语法（O2），由后续阶段决定。
5. E4 或其他后续阶段等待批准后再开始。
