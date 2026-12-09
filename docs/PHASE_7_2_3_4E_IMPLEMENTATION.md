# Phase 7.2.3.4-e 服务器协议本地化：实施记录

> 依据：`docs/PHASE_7_2_3_4E_PROTOCOL_DESIGN.md`（方案 B），按批准分成 E1 / E2 / E3 三个子阶段，每个子阶段完成后暂停审查、单独提交。
> 本文件只记录实施；之前的审计 / 设计文档没有改动。

---

## E1 — 客户端协议兼容层（2026-12-10）

状态：已完成，**未提交、未推送、未部署**，等待审查。基准：本地 main `ed5ceb0`（比 origin/main 多 3 个提交）。

### E1.1 修改文件

| 文件 | 改动 |
|---|---|
| `src/core/messageCodes.ts`（新） | 与语言无关的共享代码表：49 个 error / ack 代码、14 个系统聊天代码；每个代码的参数白名单（类型：非负整数 / 名字 / 名字列表 / 房间代码 / 枚举）；`checkMsgMeta`、`checkSysRef` 校验函数。不引用 i18n，不含中文。服务器在 E1 **没有**引用它 |
| `src/ui/common/messageRegistry.ts`（新） | 集中对照表：代码 → 显示方式（error / warning / notice）+ 词典条目；枚举参数细分到具体说法；`pickKey`（参数不全时退回通用说法） |
| `src/ui/common/serverText.ts` | 新增 `describeServerMessage`（先代码、再原文反查、最后通用说明，同时返回显示方式）与 `toastKind`；反查表 `SERVER_MESSAGES` 改为从集中对照表展开（仍是同样的 92 条）；`serverText` 保留为只有原文时的简写 |
| `src/ui/common/systemChat.ts` | `systemChatText(text, lang, sys?)`：先用可选的 `sys`，ID 换成当前语言名称；认不出照旧按原文反查 |
| `src/net/validate.ts` | error / ack 的可选 `code` / `params`、聊天的可选 `sys`：通过白名单时换成规范化副本，否则**只删掉这些字段**，消息本身保留；非系统聊天的 `sys` 一律删掉 |
| `src/core/protocol.ts` | **只加类型**：error / ack 增加可选 `code?`、`params?`；`ChatMessage` 增加可选 `sys?`；`import type`（编译后消失）。`PROTOCOL_VERSION` 仍是 5；notice 不变 |
| `src/net/netClient.ts` | error / ack 整条交给 `describeServerMessage`，提示条样式按代码决定；ack 只有代码、没有原文时也显示 |
| `src/net/session.ts` | 本机牌局的错误同样按代码决定样式（`localError`） |
| `src/store/gameStore.ts`、`src/styles.css`、`src/ui/common/ui.tsx` | 新增提示条样式 `warning`（琥珀色边框）；“处理中”按钮在错误或提醒出现时都解除 |
| `src/ui/game/ChatPanel.tsx` | 系统消息把 `m.sys` 一起交给 `systemChatText` |
| `src/i18n/messages/server.ts` | 新增 `server.generic.*` 3 条通用说法（只有代码、没有细分参数时用；不参与原文反查） |
| `tests/protocol-codes-client.test.ts`（新） | E1-01～06，43 项 |
| `tests/i18n-core-ui.test.ts`、`tests/i18n-online-settings.test.ts` | 4 项接线 / 协议形状断言改成新写法（I18N-15、16、18 接线、23 协议形状） |

没有改动：`server/`、`api/ws.js`（重新生成后 SHA-1 与之前相同 `22e3c7bd…`）、引擎 / 控制器 / 规则模块、RNG、赔率、派彩、经济、存档格式、`.claude/launch.json`。

### E1.2 协议字段变化

- 线上传输的内容：**没有变化**（服务器没改，仍然只发中文）。
- 类型层面（客户端能读、服务器以后能发）：`error.code?`、`error.params?`、`ack.code?`、`ack.params?`、`ChatMessage.sys?: { code, params? }`。全部可选；`message` / `text` 仍是必需的中文原文。
- 显示顺序：有效的 code + params → 按代码；否则按原文反查（与 ed5ceb0 相同）；仍认不出 → 简体中文显示原文、英文显示通用说明。
- 简体中文界面：只要有原文就原样显示原文（与以前相同）。
- 显示方式按代码：error 15 个（服务器失败、加入失败、内部错误等）、warning 32 个（操作被拒绝、额度、限流）、notice 2 个（`ROOM_CLOSED` 房间按时关闭、`DUPLICATE_ACTION`）。旧服务器的原文经反查得到代码后同样适用，所以**房间按时关闭从现在起显示为普通通知**，不再是红色错误。

### E1.3 代码设计（按语义，不是逐条机械转换）

- 49 个 error / ack 代码；14 个代码用一个枚举参数细分说法（例如 `HOST_ONLY.action`、`ROOM_CLOSED.reason`、`ILLEGAL_MOVE.move`、`INVALID_BET.variant`），没有这个参数时显示通用说法（3 条 `server.generic.*` 或已有的一条）。
- 带数字的说法（`{n}`）只有在 `n` 合格时才用；缺少时退回通用说法，没有通用说法时按原文反查。
- 系统聊天参数只放 ID（模式、性格、机器、牌桌等级）与名字，不放中文名称。
- 代码只增不改：测试锁定 E1 的 49 个代码名字。

### E1.3a 消息数量的统计口径（2026-12-10 最终审查时核对）

不同文档里的数字是**不同口径**，不能直接相加或互相比较：

| 数字 | 口径 | 出处 |
|---|---|---|
| **99** | I18N-18 测试用正则从源代码提取到的不同文字（WebSocket 路径 + 本机牌局主机 `localHost` / `localBlackjack` / `localBaccarat`） | 设计审计第 2 节 |
| **88** | 上面 99 条减去 11 条内部错误（只在程序出错时出现） | 设计审计第 2 节 |
| **11** | 内部错误：玩家已在桌上、牌桌已满（两种写法）、上一手牌尚未结束、至少需要 2 名有筹码的玩家、未知操作、现在不能发牌、现在不是庄家的回合、现在不能停止下注、现在不能开牌、还有牌没有公开 | 同上 |
| **92** | ed5ceb0 起客户端反查表的条目数（`SERVER_MESSAGES`）：玩家可能看到的服务器 / 规则原文，逐条人工核对过 | 本 E1 报告 |

**88 与 92 的差别（4 条）**：这 4 条都是真实的玩家可见原文，在源代码里逐字存在（I18N-18 第一项核对），但审计用的提取正则没有抓到，所以 88 少算了：

| 词典条目 | 原文 | 位置 | 正则没抓到的原因 |
|---|---|---|---|
| `server.room.waitRound` | 这一局结束后才能返回大厅 | `server/rooms.ts:1355` | 写在 `tx.error(条件 ? '…' : '…')` 的三元式里 |
| `server.game.handOver` | 这一手牌已经结束 | `server/rooms.ts:1307` | 先赋值 `result = '…'`，再经 `reply()` 发出 |
| `server.game.raiseMin` | 加注至少到 {n} | `src/core/table/engine.ts:410` | 模板字符串（反引号），正则只认单引号 |
| `server.game.machineNotReady` | 机器还没有准备好 | `src/net/localSlot.ts:61` | 正则没有扫描 `localSlot.ts`；**这一条只在本机老虎机出现，不经过 WebSocket** |

核对方法：用 I18N-18 的同一套提取规则重新统计，得到 99 条（88 + 11），88 条一一对应反查表里的 88 个条目，剩下的 4 个条目就是上表。另外：

- 设计审计第 2.2 节把“通知 2 条”（服务器重启、座位被另一页面取代）列在 88 之外，但这 2 条**本来就包含在 88 里**（提取规则会抓 `message: '…'`），不是另外的 2 条。
- 由此得出：玩家可能看到的不同原文 = **92**（其中 91 条经过 WebSocket，1 条只在本机老虎机出现）；内部错误 11 条另计。

**49 个代码如何覆盖 92 条**：

- 34 个代码各对应 1 条原文（共 34 条）。
- 14 个代码各对应几条原文，用一个枚举参数区分（共 58 条）：`HOST_ONLY` 5、`ROOM_NOT_IN_LOBBY` 2、`ROOM_CLOSED` 3、`NO_ACTIVE_GAME` 7、`STALE_ROUND` 3、`NOT_YOUR_TURN` 2、`NOT_SEATED` 4、`ACTION_NOT_ALLOWED` 7、`ILLEGAL_MOVE` 6、`INVALID_RAISE` 3、`INVALID_BET` 9、`REFILL_NOT_NEEDED` 2、`REFILL_UNAVAILABLE` 2、`GAME_ERROR` 3。
- `INTERNAL` 不对应任何原文（0 条）：给上面 11 条内部错误用，客户端只显示通用说明。
- 34 + 58 = 92；34 + 14 + 1 = 49 个代码。另有 3 条只给客户端用的通用说法（`server.generic.*`），不是服务器原文，不计入 92。

**最终审查时发现的覆盖缺口（ed5ceb0 就有，不是 E1 引入，E1 没有修改）**：老虎机下注检查 `betError`（`src/core/slot/evaluate.ts:30-33`）经控制器返回给玩家的 4 条文字——“下注必须是整数”“下注必须大于 0”“这台机器的下注只能是 {bets}”“虚拟金币不够这一注”——**不在 92 条里**，也不在 11 条内部错误里。正常界面只提供有效的下注选项并检查余额，所以通常到不了；但在余额变化的竞态下可能出现。现在英文界面会显示通用说明“That action couldn’t be completed.”，中文显示原文。语义上它们属于已有的 `INVALID_BET`（`variant: 'slot'`）和 `INSUFFICIENT_FUNDS`，E2 服务器可以直接附这两个代码，不需要改客户端代码表；是否把它们加进反查表留给后续审查决定。另外 `localBlackjack` / `localBaccarat` / `localSlot` 里的“不可用”“只能在下注阶段使用”“下一手：…”只在开发模式的调试命令里出现，不算玩家可见。

**系统聊天：审计的 18 与这里的 20**：

- 设计审计第 2.1 节写“离开原因 1 处有 3 种”，按 18 个模板统计。核对 `server/rooms.ts` 后，`removeMember` 实际有 **5 种**原因：房间已关闭（:948）、长时间离线，已移出房间（:1003）、已被移出牌桌 / 已被房主移出房间（:1179）、离开了房间（:1521）。所以服务器会发的系统聊天模板是 **20** 个（15 个其他模板 + 5 种离开原因），审计的 18 少算了 2 个。设计审计文档按要求没有修改，以本节为准。
- 14 个系统聊天代码覆盖这 20 个模板：
  - 11 个代码各对应 1 个：`WELCOME_TEXAS`、`WELCOME_BLACKJACK`、`WELCOME_BACCARAT`、`WELCOME_SLOT`、`ROOM_CREATED`、`BACK_TO_LOBBY`、`MODE_CHANGED`、`PLAYER_JOINED`、`PLAYER_RECONNECTED`、`PLAYER_DISCONNECTED`、`NEW_HOST`（`NEW_HOST` 有 2 个发出位置 :992、:1563，同一个模板）。
  - `AI_JOINED` 1 个。
  - `GAME_STARTED` 按 `mode` 对应 3 个（德州 / 21 点 / 百家乐开局）。
  - `MEMBER_REMOVED` 按 `reason` 对应 5 个（left / kicked / idle / ai / closed）。
  - 合计 12 + 3 + 5 = 20。
- 本机牌局专用的 21 点 / 百家乐欢迎语（带限额与庄家名）和练习桌说明只在浏览器里产生，不经过协议，不需要代码。

### E1.4 参数白名单

- 参数名必须属于这个代码；多出 / 未知的参数名 → 整组不认。
- 类型：非负安全整数（≤ 1e12）；名字（1～64 字，不含控制字符与 `<>`）；名字列表（1～8 项）；房间代码（`^[A-Z0-9]{4,8}$`）；枚举（固定取值）。每条最多 8 个参数。
- 只接受普通对象；结果是冻结、没有原型的新副本；`__proto__` / `constructor` 等键不认，不污染原型。
- 不合格时只丢掉 code / params / sys，按原文兜底，消息本身不会被丢弃。

### E1.5 测试与构建

以下是最终审查（提交前）重新执行的结果，不是沿用之前的结果：

| 项目 | 结果 |
|---|---|
| `npm test` | 退出码 0；70 个文件 862 项全部通过（新增 43 项） |
| `npm run typecheck` | 退出码 0 |
| `npm run build` | 退出码 0；`api/ws.js` 重新生成，SHA-1 前后都是 `22e3c7bd2f25e4fc23dafe5b42aaa7cb929d8f05` |
| `sim:blackjack` | 退出码 0，“没有发现任何问题” |
| `sim:baccarat` | 退出码 0，“没有发现任何问题” |
| `sim:slot` | 退出码 0，“逐转核对没有发现问题” |
| `git diff server/ api/ 引擎 / 规则 / save` | 无改动 |

新增测试覆盖：对照表完整性与一一对应、代码只增不改、枚举取值与核心数据一致、92 条原文反查不变；白名单（未知代码、错误类型、超长、超量、HTML、控制字符、`__proto__`、类实例）；解析（旧格式不变、新格式规范化、不合格只删字段、必需字段仍必需、玩家聊天不能带 `sys`、新旧混合聊天记录）；用复制的 ed5ceb0 校验逻辑证明“新服务器 + 旧客户端”接受新字段；显示（旧服务器结果与 ed5ceb0 完全相同、每个代码与细分无中文、名字带“、”不再拆错、缺少 / 无效参数、未知代码、内部错误、代码与原文冲突、房间关闭按通知显示）；系统聊天 `sys`；接线与样式。

### E1.6 浏览器检查（本机构建 + 本机 WebSocket 服务器，桌面视口；不是真机、不是真人）

- 组合是“**旧服务器 + 新客户端**”（服务器没改，不发代码）。
- 英文界面加入不存在的房间：显示 “Room not found. Please check the room code.”，红色错误样式（反查得到 `ROOM_NOT_FOUND` → error）。
- 两个标签页（同一浏览器、两个会话）加入同一房间：正常。
- 提醒 / 通知样式：客户端在人数不足或有人没准备时直接停用“开始”按钮，正常界面触发不到服务器的提醒；所以只把三种提示条**手动插入页面**看样式（红 / 琥珀 / 中性三种边框可以区分）。这只检查了样式，**不是**真实流程。
- 收尾：测试浏览器语言改回简体中文，关闭第二个标签页，停止本机服务器。

### E1.7 PASS / FAIL / NOT VERIFIED

| 项目 | 结果 | 方式 |
|---|---|---|
| 支持可选 code / params / sys，旧格式照常 | PASS | 单元测试 |
| 优先按代码翻译；未知代码安全兜底；保留原文反查 | PASS | 单元测试 |
| 集中对照表；参数白名单与类型检查 | PASS | 单元测试 |
| 按代码决定错误 / 提醒 / 通知样式 | PASS（逻辑）；样式只看了手动插入的示例 | 单元测试 + 浏览器样式检查 |
| 新服务器 + 旧客户端（接受新字段） | PASS（静态复制的旧校验逻辑） | 单元测试 |
| 旧服务器 + 新客户端 | PASS（单元测试 + 本机浏览器 error 路径） | — |
| 服务器、`api/ws.js`、协议版本、游戏逻辑不变 | PASS | git diff、SHA-1、测试 |
| 新服务器 + 新客户端的真实传输 | NOT VERIFIED | 服务器还不发代码（E2） |
| 浏览器里真实触发提醒 / 通知 | NOT VERIFIED | 界面停用了这些按钮；房间过期要等很久 |
| 断线重连、中英文玩家同房、真机、真人多人 | NOT VERIFIED | 留到 E3 |

### E1.8 回滚

- E1 只改客户端，线上传输不变：回退 E1 的那一个提交即可，不需要数据迁移，也不影响存档、Redis 房间记录或服务器。
- 回退后客户端回到 ed5ceb0 的原文反查，房间关闭重新显示为红色错误。

### E1.9 未解决的兼容性风险

1. **显示样式变化**：操作被拒绝从红色改为琥珀色、房间按时关闭改为普通通知。这是有意的，但会让玩家看到的颜色与以前不同。
2. **代码与 E2 的约定**：E2 的服务器必须使用 E1 定下的代码名、参数名与枚举取值；服务器发出白名单以外的参数时，客户端会丢掉代码、按原文显示（安全，但英文会回到反查）。
3. **未知参数整组不认**：以后服务器给已有代码加新参数时，E1 客户端会退回原文反查；要加参数时应同时更新客户端，或新增代码。
4. `tests/protocol-codes-client.test.ts` 的 E1-06 断言 “server/ 还没有引用代码表”，E2 实施时需要改成新的断言。

---

## E2 服务器消息代码（实施记录）

> 日期：2026-12-10　·　基准：E1 提交 `e728e74`　·　协议版本仍是 5　·　计划：`docs/PHASE_7_2_3_4E_E2_PLAN.md`
> 本次只做本地修改、测试、构建：**没有**提交、推送、部署，没有开始 E3。

### E2.1 修改文件

| 文件 | 类型 | 改动 |
|---|---|---|
| `server/messageTags.ts`（新） | 源文件 | `meta(code, params)`、`sysRef(code, params)`：只调用 E1 的 `checkMsgMeta` / `checkSysRef`，不合格返回空（不附代码）；`tagMessage(text)`：牌局 `reply()` 出口的原文 → 代码（逐字表 + 6 个首尾锚定的数字模板），认不出返回空 |
| `server/rooms.ts` | 源文件 | `Tx.error(message, tag)`、`Tx.system(text, sys)`、`err(message, tag)`；40 个直接发送位置附代码；4 个 `reply()` 出口用 `tagMessage`；`expireRoom(tx, reason)`；`removeMember` 的原因改为枚举 + `REMOVED_TEXT`（中文逐字不变）；17 个系统聊天调用都带 `sysRef` |
| `api/ws.js` | **生成文件** | `npm run build` 重新生成（SHA-1 `22e3c7b…` → `79a1b09…`），没有手改 |
| `tests/protocol-codes-server.test.ts`（新） | 测试 | E2-01～E2-08，32 个测试 |
| `tests/e2-scenario.ts`（新） | 测试辅助 | 进程内模拟场景（8 个模拟客户端），不是测试文件本身 |
| `tests/fixtures/e2-baseline.json`（新） | 测试数据 | **修改服务器之前**用同一个场景录下的规范化提示记录（连续 3 次逐字节相同；E2.8 又在 `e728e74` 的独立工作区里重新生成，结果相同） |
| `tests/protocol-codes-client.test.ts` | 测试 | E1-06 “server/ 还没有引用代码表” → “server/ 只通过 messageCodes.ts 引用，只有 messageTags.ts 用值，不另定义代码或参数” |
| `tests/i18n-core-ui.test.ts` | 测试 | I18N-16 固定的源代码写法：系统聊天多了第二个参数、离开原因移到 `REMOVED_TEXT`（中文原文仍逐字检查） |
| `tests/vercel-bundle.test.ts` | 测试 | 新增一项：打包后的 `api/ws.js` 实际发出 `code` / `params` / `sys` |
| 本文件 | 文档 | 追加 E2 记录 |

没有改：`src/**`（客户端、`src/core` 的引擎 / 控制器 / 规则 / RNG / 赔率 / 派彩 / `messageCodes.ts` / `protocol.ts`）、`server/roomLifetime.ts`、`server/account/**`、`package.json`、`.claude/launch.json`、旧审计文档。

### E2.2 每个代码的发送位置（`server/rooms.ts` 当前行号）

直接发送（error，除注明为 ack）：

| 代码 | 参数 | 行 |
|---|---|---|
| `SERVER_ERROR` | — | 336 |
| `BAD_MESSAGE` | — | 345 |
| `RATE_LIMIT_DISCONNECT` | — | 351 |
| `RATE_LIMITED` | — | 357（ack）、358 |
| `NOT_CONNECTED` | — | 375 |
| `SERVER_BUSY` | — | 655 |
| `ROOM_CLOSED` | `reason`（`ExpiryReason`） | 959（`expireRoom`） |
| `INVALID_ROOM_SETTINGS` / `INVALID_SOLO_SETTINGS` | — | 1059 / 1075 |
| `ROOM_NOT_FOUND` | — | 1086、1088、1103 |
| `ROOM_EXPIRED` / `ROOM_FINISHED` | — | 1091 / 1093 |
| `ROOM_IN_PROGRESS` | — | 1094、1115 |
| `ROOM_FULL` | — | 1095、1116、1180 |
| `NO_ACTIVE_GAME` | — | 1132（ack）、1164（ack） |
| `NOT_IN_ROOM` | — | 1135 |
| `HOST_ONLY` | `action`: addAI / remove / start / mode / lobby | 1178 / 1186 / 1196 / 1206 / 1372 |
| `ROOM_NOT_IN_LOBBY` | `action`: addAI / remove | 1179 / 1187 |
| `GAME_ALREADY_STARTED` | — | 1197 |
| `NOT_ENOUGH_PLAYERS` | `n` = `mode.minPlayers` | 1199 |
| `PLAYERS_NOT_READY` | `names` = 没准备的成员名字 | 1201 |
| `MODE_LOCKED` / `MODE_UNAVAILABLE` | — | 1207 / 1208 |
| `NOT_SOLO` | — | 1356 |
| `GAME_IN_PROGRESS` | — | 1358、1375 |
| `WAIT_ROUND_END` | — | 1375 |
| `ROOM_CREATE_FAILED` | — | 1463 |
| `MODE_SOLO_ONLY` | — | 1727 |

牌局出口（`reply()`：百家乐 1220、老虎机 1249、21 点 1279、德州 1312）：同一个 `tagMessage(message)` 的结果同时附在 ack（有 actionId）或 error（没有）上；重复动作重新查同一条原文，所以与第一次相同。`tagMessage` 覆盖的代码：`NO_ACTIVE_GAME`（round / baccarat / slot / 通用）、`INVALID_ACTION`、`STALE_ROUND`、`NOT_YOUR_TURN`、`NOT_SEATED`、`DEALING`、`ACTION_NOT_ALLOWED`、`ALREADY_BET`、`DUPLICATE_ACTION`、`ILLEGAL_MOVE`、`INVALID_RAISE`、`INSUFFICIENT_CHIPS`、`INVALID_BET`、`INSUFFICIENT_FUNDS`、`REFILL_NOT_NEEDED`、`REFILL_UNAVAILABLE`、`REFILL_DAILY_LIMIT`（`n = REFILLS_PER_DAY`）、`ROOM_REBUY_LIMIT`（`n = ROOM_REBUYS`）、`GAME_ERROR`、`INTERNAL`（原文与来源见计划第 2.3 节）。老虎机遗漏的 4 条：下注必须是整数 / 下注必须大于 0 / 这台机器的下注只能是 … → `INVALID_BET {variant:'slot'}`（下注列表不进参数），虚拟金币不够这一注 → `INSUFFICIENT_FUNDS`。

系统聊天（`sys`）：`PLAYER_RECONNECTED` 896、`PLAYER_DISCONNECTED` 936、`NEW_HOST` 1004 / 1587、`PLAYER_JOINED` 1118、`AI_JOINED` 1182、`MODE_CHANGED` 1213、`BACK_TO_LOBBY` 1394、`WELCOME_SLOT / BACCARAT / BLACKJACK / TEXAS` 1450–1453、`ROOM_CREATED` 1457、`MEMBER_REMOVED` 1583（reason：closed 960、idle 1015、ai / kicked 1191、left 1545）、`GAME_STARTED` 1627 / 1672 / 1716。合计 20 个模板。

`notice`（服务器重启、座位被取代）没有改动。

### E2.3 验证结果（本次实际执行）

| 检查 | 结果 |
|---|---|
| 原文一致：模拟场景 8 个客户端的**规范化提示记录**共 156 行（每个客户端按收到顺序记录 error、失败的 ack、notice、系统聊天、聊天记录里的系统消息；去掉 code / params / sys，随机房间代码换成 `<CODE>`；这个场景里没有 notice），与修改前快照逐字相同：文字、条数、顺序、接收人。比较的**不是**全部原始消息（见 E2.8） | PASS（E2-04） |
| 场景里 84 条 error / 失败 ack 全部带 E1 代码，参数通过 `checkMsgMeta`；100 多条系统聊天全部带 `sys`，通过 `checkSysRef`；成功的 ack 不带代码；notice 字段不变 | PASS |
| `tagMessage`：从源代码提取的服务器原文（与 I18N-18 相同规则 + 老虎机 5 条）每条都有代码或在发送位置直接附代码；内部错误只得到 `{ code: 'INTERNAL' }`；与客户端反查选到同一个词典条目（50 多条逐条比较） | PASS（E2-02） |
| 认不出的文字（空串、前后空格、缺数字、负数、小数、超长数字、`__proto__` 等）不附代码 | PASS |
| 多个模板参数值：21 点 / 百家乐每个牌桌等级的上下限、5 台机器、加注 5 个数值、补给次数、1～3 个名字（含空格、间隔号）、人数、3 个牌桌等级 × 2 种牌桌的欢迎语、每种盲注、每台机器、3 种模式切换、5 种 AI 性格、房间代码 | PASS（E2-03） |
| 参数白名单：非法枚举、多余参数、负数、小数、9 个名字、尖括号、DEL、65 字、坏房间代码、未知代码 → 不附 | PASS（E2-06） |
| 客户端伪造：聊天带 `kind:'system'` / `sys` / `code` / `params` → 广播出去是普通聊天、只有 6 个标准字段；牌局动作带伪造 `code` / `params` / `sys` → ack 的代码只由服务器原文决定 | PASS |
| 不合规的昵称（DEL、尖括号、控制字符、“、”、冒充“系统”）在进参数前已被服务器替换或清理 | PASS |
| 内部错误不公开细节：只附 `INTERNAL`、没有参数；原文与以前相同；服务器没有把错误对象的 stack 放进消息 | PASS |
| 重复动作：第二次 ack 的文字、代码、参数与第一次相同，`duplicate: true`；`recentActions` 仍只存 `[actionId, 原文]` | PASS（E2-07） |
| 房间到期 3 种原因：每位在线玩家收到 `ROOM_CLOSED` + `reason`，原文就是 `EXPIRY_MESSAGE`；客户端显示为普通通知；中文原样 | PASS |
| 旧客户端（复制的 ed5ceb0 检查）接受场景里全部消息；E1 客户端解析后保留 `code` / `params` / `sys` | PASS（E2-05） |
| 新旧系统聊天混合（一半有 `sys`、一半没有）：E1 客户端逐条处理，英文显示与全部带 `sys` 时相同 | PASS |
| 中文显示与原文逐字相同；英文：带代码与只看原文结果相同（反查认得的），去掉玩家名字后没有中文 | PASS |
| 同一房间两位玩家收到的系统聊天逐字节相同（服务器不按语言区分） | PASS |
| 协议：`PROTOCOL_VERSION` 5；`ServerMessage` 14 种不变；E1 代码 49 个、系统代码 14 个不变 | PASS（E2-08） |
| 客户端兜底：缺参数 → 通用说法；参数不合格 → 丢掉代码、按原文反查；未知代码 + 未知原文 → 通用说明 | PASS |
| 打包产物 `api/ws.js` 在独立 Node 进程里实际发出 `ROOM_NOT_FOUND`、`HOST_ONLY {action:'start'}`、`PLAYER_JOINED` sys | PASS（vercel-bundle） |

以上全部是**进程内模拟测试**（RoomServer + 假连接，或打包函数 + 本机 WebSocket），**不是**真实多人测试，也不是浏览器测试。

### E2.4 回归与构建

| 检查 | 结果 |
|---|---|
| `npx vitest run` | exit 0：71 个文件、895 个测试全部通过（E1 时 70 / 862）；E2.8 新增 E2-09 的 4 个覆盖率测试后再跑：71 个文件、899 个测试全部通过 |
| `npm run typecheck` | exit 0 |
| `npm run build`（tsc + vite + build-api） | 连续两次 exit 0 |
| `api/ws.js` | 两次构建 SHA-1 都是 `79a1b0946c6cad7ea7ce0039eab529aa3a1efcba`（逐字节相同）；文件头仍是“自动生成，请勿手动修改”；只由 `scripts/build-api.mjs` 从 `server/vercel.ts` 打包；`git diff --stat` 只有压缩后的 14 行变化；包含新代码 |
| `dist/` 前端 JS | 两次构建相同（`src/` 没有改动，`dist/` 不提交） |
| `npm run sim:blackjack` | exit 0，没有发现问题（庄家优势 0.17%） |
| `npm run sim:baccarat` | exit 0，没有发现问题 |
| `npm run sim:slot` | exit 0，逐转核对没有发现问题 |

### E2.5 与计划不同的地方

- 计划里的观察“`sanitizeName` 不去掉 DEL，这类名字不会带 `sys`”不成立：游客与 AI 角色的昵称还要过 `nicknameError`（只允许中文、字母、数字、空格、`_ - · .`），不合规就换成“玩家 + 数字”，账号昵称也用同一规则。所以名字里不会出现 DEL、尖括号或“、”，E1 记录的“名字带‘、’会被拆错”在实际数据里也不会发生。测试改为验证这一点。
- 新增了计划没有列出的 `tests/e2-scenario.ts` 与 `tests/fixtures/e2-baseline.json`（用来做“修改前后逐字相同”的比较），并调整了 I18N-16（固定源代码写法的测试）和 `vercel-bundle` 测试。
- 计划第 8 节第 12 项“测试里再生成一次核对”：没有在单元测试里并行再打包（会与 `vercel-bundle` 测试同时写同一个文件），改为在构建步骤里连续两次构建比较 SHA-1，`vercel-bundle` 测试则对它自己打包出的文件做实际连接检查。
- 现有行为保留：限流时只有 `action` / `bj` / `bac` 回 ack（老虎机走 error 提示），这是 E2 之前就有的，没有改。

### E2.6 PASS / FAIL / NOT VERIFIED

| 项目 | 结果 |
|---|---|
| 服务器附代码（40 个直接位置、4 个出口、20 个系统聊天模板、到期） | PASS |
| 中文原文、发送时机、顺序、接收人不变 | PASS（模拟场景快照） |
| 只复用 E1 的代码表与校验，没有第二套定义 | PASS（静态检查 + 类型） |
| 安全（伪造、白名单、内部错误） | PASS |
| 新服务器 + 旧客户端、新服务器 + E1 客户端、新旧混合 | PASS（模拟） |
| 全部测试、typecheck、build、3 个模拟 | PASS |
| `api/ws.js` 生成与稳定 | PASS |
| 没有 FAIL | — |
| 生产环境（Vercel 新旧实例并存、Upstash Redis 里带 `sys` 的房间记录、记录大小上限） | NOT VERIFIED |
| 浏览器里真实显示服务器发来的代码 | NOT VERIFIED（E3） |
| 断线重连、中英文玩家同房（真人 / 真机） | NOT VERIFIED（E3） |

### E2.7 风险与回滚

- **部署风险**：`api/ws.js` 会变；Vercel 上新旧函数实例可能短暂并存，同一房间的聊天一部分有 `sys`（E1 客户端逐条处理，已测）；客户端（E1）应与服务器（E2）同时或先于服务器上线——E2 服务器 + ed5ceb0 客户端也兼容，只是英文仍靠原文反查。每条 error / ack 多约 20–80 字节，`chatHistory` 最多多几 KB。
- **回滚**：回退 E2 的提交，再 `npm run build` 重新生成 `api/ws.js`。不需要数据迁移：Redis 里带 `sys` 的聊天对旧代码无害（整条转发），房间按过期时间自然删除；`recentActions`、存档、账号格式没有变化。回滚后用 `npm test`、`check:prod`、双标签页建房 / 加入 / 拒绝操作检查。

### E2.8 提交前最终核对（2026-12-10）

本节只核对证据、补测试和改文档；没有修改服务器或其他源代码，没有提交、推送、部署，没有开始 E3。

#### 1. 房间到期通知的“基线矛盾”

工作过程中有一次结果是“房间 4 按时间过期，A、B 都没有收到关闭提示，房间已经被删除”。那是**第一版场景脚本**（服务器时间一次快进 24 小时）在 **E1 代码上**的结果，当时服务器还没有修改。把快进改为 121 分钟后重新录制，录到的基线里 A、B 都收到了关闭提示。E2 没有“修复”任何通知。

| 问题 | 回答与证据 |
|---|---|
| 1. 基线是否包含房间到期场景？ | 包含。`e2-baseline.json` 里 `A` 与 `B` 的最后一行都是 `error\|房间等待太久还没开始，已自动关闭。请重新创建房间。`；整个文件里到期提示只有这 2 行（脚本读取 fixture 的输出） |
| 2. 基线里有房间 4 的记录吗？ | 有：A 的最后 3 行是房间 4 的“已创建 / 小橘 加入了房间 / 已自动关闭”，B 的最后 3 行是“小橘 加入了房间 / 聊天记录 / 已自动关闭”，D 的最后一行是房间 4 关闭后再加入得到的“房间不存在，请检查房间代码” |
| 3. 修改前后完整记录各多少条？ | 规范化提示记录：前后都是 **156 行**。在 `e728e74` 的独立工作区（`git worktree`，server/、src/ 与 e728e74 相同）跑 2 次、在 E2 工作区跑 2 次，4 份记录的 SHA-1 都是 `02f2785b840b…`，与 fixture 相同。**全部原始消息**每次不同：E1 两次 353、354 条，E2 两次 355、353 条。差异全在 `chat`（58–60 条，德州牌桌上 AI 随机回嘴的普通聊天）；error 37、ack 47、chatHistory 15、room 84、welcome 9 等类型的条数四次都一样。所以 byte-identical 只适用于规范化提示记录，不适用于全部原始消息 |
| 4. 到期通知是否在比较范围内？ | 在。它是 error 消息，属于规范化记录；位置见问题 1、2 |
| 5. 三种原因的测试（E2-07）与基线设置相同吗？ | **不同**。基线：8 个模拟客户端，房间 4 是默认设置（4 人、1000 筹码、10/20 盲注），服务器时间快进 121 分钟后调用一次清理。E2-07：每种原因新建一台服务器、两个客户端（甲、乙），把房间的 `waitingSince` / `finishedAt` / `emptySince` 改到一年前，再调用一次清理。为了比较，把 E2-07 同样的设置在 E1 与 E2 代码上各跑一次（临时测试，跑完已删除）：**E1** 三种原因 A、B 都收到 `{t:'error', message: EXPIRY_MESSAGE[reason]}`，房间删除，共享存储读不到；**E2** 结果相同，只多了 `code: 'ROOM_CLOSED', params: {reason}` |
| 6. 如果 E2 修好了通知，为什么记录仍相同？ | E2 没有修好任何东西：通知在 E1 就有。“没收到”只出现在 24 小时快进的脚本里，原因见下；同一个 24 小时脚本在 E1 与 E2 上的记录逐字节相同（A、B 都没有关闭提示，D 得到“房间不存在”） |

**24 小时快进时没有通知的原因**（E1、E2 相同，现有行为）：

1. 共享存储里房间记录的有效期是“到期时间 − 现在 + 10 分钟余量”（`storeTtl`、`STORE_MARGIN_MS`）。
2. 一次快进 24 小时，超过了 120 分钟等待期限再加 10 分钟。
3. 清理时，`mutate` 先用本机缓存的房间算出“到期、通知、删除”，提交到共享存储时版本检查失败（存储里的记录已经过期，`commitRoom` 把当前版本当作 0）。这一次的修改和通知随之丢弃。
4. 重试时从存储读到 null，`expireRoom` 不再执行。

临时测试的实测结果（E1、E2 两边相同）：快进 121 分钟，清理后客户端收到通知、房间被清空；快进 24 小时，客户端没有通知，`room` 仍保留旧值。

线上只有在房间到期后 10 分钟内没有任何一次清理时才会这样。有玩家连着时，服务器每 ≤ 5 秒清理一次。这是 E2 之前就有的边界情况，E2 没有改变，也不在 E2 范围内（记录为观察，NOT VERIFIED：线上是否发生过）。

#### 2. 行为变化分类

- **没有 intentional behavior change。** 到期通知的发送条件、时机、接收人、文字都没有变，只多了可选的 `code` / `params`。
- 房间删除、共享存储清理、房间寿命逻辑没有变：
  - `git diff e728e74` 里 `server/store.ts`、`server/redisStore.ts`、`server/roomLifetime.ts`、`server/vercel.ts`、`server/index.ts` 都没有变化。
  - `rooms.ts` 的 diff 里，涉及 `sweep`、`storeTtl`、`getRoomRec`、`commitRoom`、`tx.deleted`、`STORE_*`、`roomExpiry` 的行只有 `import` 那一行（加了 `type ExpiryReason`），逻辑行没有一行被修改。
  - `expireRoom` 只改了参数：从中文句子改为 `ExpiryReason`，函数里用 `EXPIRY_MESSAGE[reason]` 得到同一句话。
  - 上面的临时测试在 E1 与 E2 上的删除结果相同；`room-lifetime` 测试全部通过。
- E2 对玩家的可见变化只有一项：英文界面能按代码显示，这是 E1 已经确定的显示逻辑。新增的字段是可选的，中文与旧客户端看到的完全一样。

#### 3. E1 / E2 映射覆盖率（新增测试 E2-09，测试输出）

- **error / ack 代码：** 47/49 由服务器发出。没有发出的 2 个是 `SERVER_SHUTDOWN`、`SESSION_REPLACED`：这两种仍用 `notice` 的 `kind` 表示，E2 按计划不改 notice。
- **error / ack 枚举取值：** 没有发出的只有 `NO_ACTIVE_GAME` 的 `notStarted` / `roundNotStarted` / `machine`。这三个只在浏览器本机牌局出现，服务器不会发。
- **参数白名单：** 所有发出的组合都通过 `checkMsgMeta` / `checkSysRef`。
- **error / ack 翻译：** 每个发出的组合在英文都按代码显示，没有中文、没有残留占位符。`INTERNAL` 按设计没有具体说法，显示通用说明。
- **系统聊天代码：** 14/14 由服务器发出，共 37 个组合。没有发出的枚举取值只有 `MODE_CHANGED` 的 `slot-machine`：在线房间没有老虎机，`isRoomGameMode` 会拒绝。
- **系统聊天模板：** 20 个模板分布在 `rooms.ts` 的 17 个调用里，每个调用都带 `sysRef`。
- **系统聊天翻译：** 每个组合都有英文翻译（`SYS_REGISTRY`）。
- **原文 → 代码：** 从源代码提取 102 条服务器原文。
  - `tagMessage` 认得 69 条：内部错误 12 条、老虎机遗漏 4 条、其余 53 条与客户端反查逐条比较，**0 条不同**。
  - 另外 33 条在发送位置直接附代码（E2-01 静态检查每个位置），其中包括 3 条到期原文。
- **安全兜底：** 认不出的文字不附代码（E2-02 列出的 16 种输入），客户端按原文反查或显示通用说明（E2-08）。

#### 4. `api/ws.js`

| 证据 | 结果 |
|---|---|
| 包含 E2 新代码 | `ROOM_CLOSED`、`MEMBER_REMOVED`、`WELCOME_SLOT`、`PLAYERS_NOT_READY`、`RATE_LIMIT_DISCONNECT` 在 E2 文件里各出现 2 次，在 E1 文件（`git show e728e74:api/ws.js`）里 0 次（中文原文在打包文件里被转义成 `\u` 形式，所以按代码名搜索） |
| 与当前源代码一致 | 用 `scripts/build-api.mjs` 的副本（只把 outfile 改到临时目录，其余完全相同）从当前 `server/vercel.ts` 独立打包：SHA-1 `79a1b0946c6cad7ea7ce0039eab529aa3a1efcba`，与工作区的 `api/ws.js` 逐字节相同（`cmp` 无差异）；E1 是 `22e3c7b…` |
| 独立进程测试使用新文件 | `tests/vercel-bundle.test.ts` 先执行 `scripts/build-api.mjs`，再在子进程 `import('./api/ws.js')`；运行前后 SHA-1 都是 `79a1b09…`，2 个测试通过。**反向对照**：同一个测试文件放到 `e728e74` 工作区运行，那里重新生成的是 E1 打包文件（`22e3c7b…`），E2 那一项失败（收到的 error 只有 `t`、`message`）。这说明这项测试确实在检查新生成的文件 |

#### 5. 本节结果

| 项目 | 结果 |
|---|---|
| 到期通知：E1 与 E2 行为相同（三种原因都通知；24 小时快进时都不通知） | PASS（在两份代码上实际运行） |
| 规范化提示记录与基线逐字节相同；基线可在 E1 代码上重新生成 | PASS |
| 全部原始消息逐条相同 | 不适用：AI 随机聊天使条数每次不同；error / ack / room 等条数相同 |
| intentional behavior change | 没有 |
| 房间删除、存储清理、寿命逻辑不变 | PASS（diff + 测试） |
| 映射覆盖率 | PASS（未覆盖项都有原因，见第 3 点） |
| `api/ws.js` 内容、一致性、独立进程使用 | PASS |
| 到期后 10 分钟内没有清理时通知丢失 | 现有行为，E2 未改变；线上是否发生 NOT VERIFIED |
