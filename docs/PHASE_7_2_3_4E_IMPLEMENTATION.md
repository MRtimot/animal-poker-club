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
