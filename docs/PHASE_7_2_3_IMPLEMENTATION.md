# Phase 7.2.3.2 本地化基础（i18n Foundation）实施记录

- **日期**：2026-12-09
- **依据**：`docs/PHASE_7_2_3_LOCALIZATION_AUDIT.md`（7.2.3.1 审计）与已批准的决定 D1–D7。
- **范围**：只建立双语架构，并接入一小批通用界面。**全站翻译没有完成**：英文模式下大部分页面仍显示中文。
- **没有改动**：RNG、赔率、派彩、游戏规则、服务器权威逻辑、在线房间协议与状态转换、存档格式、经济系统。`api/ws.js` 重新生成后与原来逐字相同。
- **状态**：没有提交、没有推送、没有部署。

---

## 1. 架构

不依赖第三方库，新增代码集中在 `src/i18n/`。

| 文件 | 作用 |
| --- | --- |
| `src/i18n/types.ts` | 语言列表 `LANGUAGES = ['zh-CN', 'en']`、默认语言 `zh-CN`、`isLanguage`、语言原名（简体中文 / English）、复数类型、由字典推导键名的类型 `KeyPaths` |
| `src/i18n/messages/zh-CN.ts` | 简体中文字典：源语言、默认语言，也是回退。每一句都从原界面逐字搬过来，所以中文界面不变 |
| `src/i18n/messages/en.ts` | 英文字典，类型是 `PartialMessages<ZhMessages>`：中文字典里没有的键、拼错的键都是类型错误 |
| `src/i18n/index.ts` | `translate` / `t` / `useT` / `useLanguage` / `setLanguage` / `getLanguage`、插值、复数、缺词通知、`Intl` 格式化、字典完整性检查、网页语言同步 |
| `src/i18n/names.ts` | D2：物种与 AI 对手的英文显示名称（按稳定 ID） |
| `src/i18n/dialogue.ts` | D3：角色台词的多语言入口与台词包登记 |
| `src/ui/common/LanguageSwitch.tsx` | D5：语言切换（设置页完整版、大厅紧凑版） |

### 1.1 翻译函数

```ts
t('common.play')                        // 当前语言
t('common.version', { version: 'abc' }) // {name} 插值
translate('en', 'x.hands', { count: 2 }) // 复数：{ one, other }，按 Intl.PluralRules
```

- 查找顺序：**当前语言 → 简体中文 → 键名本身**。
- 英文缺一个键时回退中文。开发环境下每个缺的键只用 `console.warn` 警告一次，正式构建不警告。测试可以用 `onMissingTranslation` 接管这个通知。
- 键名由中文字典推导出类型 `MessageKey`：`t('comon.play')` 这种拼错的键过不了 `tsc`。
- `missingKeys('en')` 列出英文还缺哪些键。测试要求它为空。
- 格式化：`formatNumber`、`formatDateTime`、`formatList`，都用浏览器自带的 `Intl`，按语言取地区（zh-CN / en-US）。
- 游戏逻辑不能拿 `t()` 的结果做判断，判断一律用 ID 或枚举。`src/i18n/` 不引用牌局、经济、服务器模块，测试会检查这一点。

### 1.2 全局语言状态

- 语言是现有玩家设置（zustand 的 `useSettings`）里的一个字段：`language`。
- `useLanguage()` / `useT()` 订阅这个字段。切换后，所有用到它们的组件立即重新渲染，不刷新网页。
- 类组件和非 React 代码（错误边界、toast）用 `t()`，按调用当时的语言取文字。`App` 也订阅语言，所以错误页会跟着重新渲染。
- `setLanguage(lang)` 只改 `language` 这一项，不碰其他设置、存档、牌局、房间状态。

---

## 2. 语言切换流程

1. 玩家点“中 / EN”（大厅抬头）或“简体中文 / English”（设置页最上面）。
2. 调用 `setLanguage('en')`，`useSettings.set({ language: 'en' })`，zustand persist 写入 `apc-settings`。
3. 订阅了语言的组件重新渲染，显示新语言的文字。
4. `initDocumentLanguage()`（在 `main.tsx` 里启动一次）监听语言变化，同步三样东西：
   - `<html lang>`；
   - `<title>`；
   - `<meta name="description">`。
5. CSS：`html[lang='en']` 换用拉丁字母优先的字体栈。中文界面字体不变。

**下一次打开游戏（首屏）**

- `<head>` 里的内联脚本先读 `apc-settings`。如果是英文，就在 React 加载前设置 `lang="en"` 和英文标题。
- `<body>` 末尾、主程序之前的内联脚本，把加载页上带 `data-en`、`data-en-label`、`data-en-valuetext`、`data-en-hide` 的元素换成英文或隐藏。
- 所以选了英文的玩家不会先看到一闪而过的中文加载页。
- 选中文（或从没选过）时，这两段脚本什么都不做，首屏与原来完全相同。

**切换入口位置（D5）**

- 设置页：完整版，放在第一项。
- 大厅（扑克大厅抬头）：紧凑版“中 / EN”，放在“换装”按钮旁边。
- **牌桌上没有切换入口**。牌桌的快速设置 `QuickSettings` 不包含语言切换，以免打局时误触。测试会检查这一点。

---

## 3. 存储方案（D1）

| 项目 | 做法 |
| --- | --- |
| 保存位置 | 复用现有的 `apc-settings`（zustand persist，version 2），新增字段 `state.language`，不新增存储键 |
| 第一次进入 | 没有设置时是 `zh-CN` |
| 旧版本设置 | 没有 `language` 字段：读成 `zh-CN`，其他设置原样保留，不需要迁移、不提升版本号 |
| 损坏或不支持的值 | `merge` 用 `isLanguage` 检查，`'fr'`、`'EN'`、数字、对象、`null` 都读成 `zh-CN`，不影响其他设置 |
| 刷新 / 重新进入 | 从 `apc-settings` 恢复（浏览器实测见第 7 节） |
| 存档文件（导出 / 导入） | `SETTING_KEYS` **不含** `language`：导入别人的或旧的存档，不会改掉玩家选的语言 |
| 账号同步（登录用户） | 客户端只同步 `SETTINGS_MAP` 里的项目，**不含** `language`：登录、同步都不会覆盖本机的语言 |

**不同设备之间同步语言（本阶段不做）**

- 账号设置的类型 `AccountSettings.language` 仍是 `'zh-CN'`（`src/core/account/types.ts:20`）。
- 服务器只接受 `'zh-CN'`（`server/account/accounts.ts:102`）。
- 本阶段没有改服务器，所以语言只保存在这台设备的浏览器里。

**已知限制：拒绝保存偏好设置**

- 玩家在“Cookie 与本机存储”里拒绝保存偏好设置时，`apc-settings` 会被删除（`src/privacy/consent.ts`）。
- 这时语言和画质、音量等其他偏好一样，只在这一次打开期间有效，下次打开回到简体中文。
- 这是现有的隐私设计，本阶段没有改变。

---

## 4. 字典结构

中文 87 个键，英文 87 个键，`missingKeys('en')` 为空。

| 命名空间 | 键数 | 内容 |
| --- | --- | --- |
| `meta` | 2 | 网页标题、描述（D7） |
| `brand` | 2 | 俱乐部名称、标语 |
| `common` | 15 | 开始游戏、首页、设置、我的收藏、游戏规则、动物创建器、取消、重试、返回首页、打开菜单、回到顶部、正在打开、正在进入牌桌、错误信息、版本 |
| `nav` | 7 | 首页导航：首页 / 牌桌 / 动物 / 牌局 / 在线 / AI |
| `language` | 3 | 语言区标题、切换按钮的无障碍名称、说明 |
| `loading` | 24 | 加载步骤（含简化模式与“先进入”）、圣诞季说法、卡住说明、虚拟游戏提示、片尾署名 |
| `conn` | 3 | 断线、服务器重启、断线时操作区停用说明 |
| `hub` | 8 | 扑克大厅、换装、正在进入、正在入座、四种玩法的主按钮 |
| `settings` | 11 | 设置标题、重置数据与确认框、虚拟游戏声明、存储说明、创始人 |
| `error` | 7 | 3D 画面错误、页面错误、整体错误 |
| `dialogue` | 1 | “这只动物的英文台词还没有完成” |
| `terms` | 4 | 术语表（见第 5 节） |

**规则**

- 中文字典的文字必须和原界面逐字相同。测试会对照以下来源：
  - `index.html` 的标题与描述；
  - `BOOT_STEPS`、`READY_LABEL`、`DEGRADED_LABEL`；
  - 圣诞季的 `bootLabels`。
- 英文字典除语言区标题（双语）外不能含汉字。
- 两种语言的 `{参数}` 必须相同。
- 中文加载页状态文字仍走原来的 `bootLabel()`（`loaderLabel` 在中文时直接调用它）。测试会逐一对照 6 种启动状态，包括节日季在内。

---

## 5. 术语表（D6：虚拟金币 ≠ 筹码）

| 概念 | 中文 | 英文 | 用在哪里 |
| --- | --- | --- | --- |
| 玩家的持久余额（`profile.chips`，账户 / 钱包） | 虚拟金币（短：金币） | virtual coins（短：coins） | 首页账户卡、大厅“我的金币”、老虎机余额、存档 |
| 牌桌上的筹码与下注单位 | 筹码 | chips | 牌桌筹码堆、下注、底池、派彩动画 |
| 总称（“只使用虚拟的……”） | 虚拟筹码 | virtual chips | 现有声明文字 |

- 键：`terms.coins`、`terms.coinsShort`、`terms.chips`、`terms.virtualChips`。
- 翻译时按上表选词，不能把 coins 与 chips 混用。经济系统本身没有任何改变。
- 审计发现现有中文混用：“虚拟筹码”26 处、“虚拟金币”43 处。本阶段**没有修改**原中文。统一中文用词需要另外批准。

---

## 6. D2 / D3 / D4 / D7 的实现

### D2 动物显示名称

- `animalName(species, lang)`：
  - 英文：`EN_SPECIES_NAME`，15 个物种都有，由类型保证；
  - 中文：原来的 `SPECIES_MAP[species].name`。
- 已接入的地方：
  - 大厅抬头（“青蛙哥 · Cat”）；
  - 动物创建器的物种格子；
  - 收藏页；
  - 圣诞收藏的展示卡。
- 存档、房间、服务器里保存的仍然是物种 ID，没有改动。
- `aiDisplayName(name, isAI, lang)`：
  - AI 对手的英文名字 `EN_AI_NAMES` 与 `AI_NAMES` 按性格、按位置一一对应，测试保证数量相同、没有重复；
  - 只有 `isAI` 为 true 时才翻译。真人玩家也可能叫“小橘”“青蛙哥”，那是玩家自己的名字，永远原样显示；
  - **本阶段只建立了函数，还没有接到牌桌上**，牌桌仍显示中文 AI 名字。
- 玩家自定义的昵称、角色名永远不翻译。

### D3 角色台词

- 选哪一句仍由服务器 / 本机控制器决定（`DialogueRef.id`，例如 `cool.react_allin.0`），选择规则完全不变。客户端只按 ID 在当前语言的台词包里取句子。
- `localizeDialogue(ref, text, lang, profanity)` 用于牌桌上的气泡、朗读和聊天记录：
  - 中文：`renderDialogue(...)`，和原来完全一样（按脏话设置生成）。测试对照了全部 5 个脏话档位；
  - 玩家自己写的口头禅（`custom.catchphrase`）：任何语言都原样显示（玩家内容）；
  - 其他情况：返回台词包里的句子。台词包里没有时返回 `null`，调用方不显示气泡、不朗读、不列入聊天记录，**绝不把中文台词给选了英文的玩家**。
- `dialogueForLanguage(ref, text, lang)` 与上面相同，但中文不经过脏话设置。动物创建器的试听、首页 AI 介绍以前就直接用原句，用它保证中文行为不变。
- 接入点：
  - 牌桌台词导演 `src/animation/director.ts`（德州 / 21 点 / 百家乐）；
  - 老虎机主持人 `src/animation/slot/useSlotDirector.ts`；
  - 聊天记录 `src/ui/game/ChatPanel.tsx`；
  - 动物创建器试听；
  - 首页 AI 介绍区（“听狼说一句”按钮，以及两条示范气泡）。
- 英文没有台词时：
  - 创建器和 AI 介绍区显示“English lines for this character are coming soon.”；
  - 牌桌上安静地不说话。
- `registerDialoguePack('en', {...})` 留给以后的阶段按需加载台词包。本阶段**没有翻译任何台词**。
- 开发者调试面板 `VoiceDebug`（只在调试开关打开时出现）仍显示原句，供开发测试用。

### D4 英文模式隐藏重复的英文装饰

| 位置 | 中文界面 | 英文界面 |
| --- | --- | --- |
| 四种玩法的主按钮 | 中文主文案 + 英文小字 | 只有英文主文案（“Play · Blackjack”） |
| 首页导航的品牌 | 中文名 + “ANIMAL POKER CLUB” | 只有 “Animal Poker Club” |
| 加载页 | “ANIMAL POKER CLUB” 眉题、“创始人”标签 | 不显示 |

- 有实际意义的说明没有隐藏，例如“VIRTUAL GAME • FOR ENTERTAINMENT ONLY”、“NO REAL-MONEY GAMBLING”。

### D7 网页标题、描述与分享

- 运行时：`applyDocumentLanguage` 同步 `<html lang>`、`<title>`、`meta description`。英文标题是 “Animal Poker Club · Virtual Card Games”。
- 首屏：`<head>` 内联脚本在英文时先设置 `lang` 与标题。
- 分享卡片（`og:*` / `twitter:*`）是静态 HTML，爬虫不执行脚本：
  - 描述改为**中文原句在前，后面附一句英文**；
  - 新增 `og:locale:alternate = en_US`；
  - `og:locale`、`og:title`、图片、网址没有变；
  - 原有测试 PB1-10（描述包含四种玩法）仍然通过。

---

## 7. 测试结果

### 7.1 自动测试

| 项目 | 结果 |
| --- | --- |
| `npm test` | **PASS**：67 个文件 741 项全部通过（原有 698 项 + 新增 `tests/i18n.test.ts` 43 项） |
| `npm run typecheck` | **PASS** |
| `npm run build` | **PASS**；`api/ws.js` 重新生成后没有变化 |
| `npm run sim:blackjack` / `sim:baccarat` / `sim:slot` | **PASS**：三个模拟都报告没有发现问题 |

**新增测试 `tests/i18n.test.ts`**

| 编号 | 内容 |
| --- | --- |
| I18N-01 | 第一次进入是中文；旧设置（没有 language）、损坏的值都读成中文且其他设置保留；选英文后写入 `apc-settings`，重新载入后恢复，再切回中文也保存；切换只改 language；不支持的语言代码被忽略 |
| I18N-02 | 回退中文、缺词通知每个键一次、开发警告、中文缺词显示键名、插值、复数、`t()` 跟随语言、`Intl` 数字 / 日期 / 列表 |
| I18N-03 | 英文不缺键、没有多余键、没有汉字；参数占位符一致；中文标题 / 描述 / 加载文字与原来逐字相同；`loaderLabel` 中文等于 `bootLabel`（6 种状态 × 普通 / 圣诞） |
| I18N-04 | `index.html`：head 脚本的英文标题、`data-en*` 文字与英文字典一致；替换脚本在主程序之前；中文首屏不变；分享描述中文在前并附英文 |
| I18N-05 | 15 个物种的英文名、AI 英文名一一对应；只翻译 AI；原始数据没有被修改 |
| I18N-06 | 台词：中文等于 `renderDialogue`（5 个脏话档位）；英文没有时为 null；口头禅原样；登记台词包后按 ID 取英文 |
| I18N-07 | 存档文件、账号同步的设置列表都不含 language |
| I18N-08 | 切换入口位置（设置页 + 大厅，不在牌桌快速设置）；切换只调用 `setLanguage`；所有显示台词的地方都经过语言选择；网页语言同步；D4；D6 术语表；`src/i18n/` 不引用牌局 / 经济 / 服务器模块 |

**修改的旧测试**（文字从组件移到字典，检查改为对照字典，中文内容不变）

- `tests/ui-batch2.test.ts`：UI2-03 断线说明、UI2-04 四种玩法主按钮；
- `tests/product-batch1.test.ts`：版本号；
- `tests/game-notice.test.ts`：加载页虚拟游戏提示。

### 7.2 浏览器实测

- **环境**：本机构建（`dist/`）+ 本机 WebSocket 服务（同一端口），在内置浏览器里用视口模拟测试。**不是真机**。
- 测试用的已有存档是旧格式设置（没有 language 字段），游客 Lv.2，有 8 个成就和圣诞收藏。

| 测试 | 结果 | 说明 |
| --- | --- | --- |
| A 第一次进入 | **PASS** | 用没有设置的网站来源（127.0.0.1）打开：中文、`lang="zh-CN"`、中文标题，没有写入语言 |
| B 中 → 英（大厅） | **PASS** | 立即变化：返回按钮、“Poker Lobby”、物种名“Cat”、“Outfit”、主按钮“Play · Blackjack”（英文小字隐藏）；标签页标题、`lang="en"`、描述、字体栈同步；事先选好的“俱乐部桌”保持选中 |
| B 英 → 中（大厅） | **PASS** | 立即恢复中文，英文小字恢复，牌桌选择保持 |
| B 设置页切换 | **PASS** | 中 ↔ 英立即生效；页底的重置按钮、重置确认框、声明、存储说明、创始人、版本为英文（确认框点了“Cancel”，没有重置） |
| C 刷新后保持 | **PASS** | 刷新后仍是英文：导航、加载页（标题、标语、进度、状态、提示、测试员）为英文 |
| C 首屏不闪中文 | **PASS（间接）** | React 接手后看不到静态首屏，所以把同一份 `index.html` 去掉主程序后放进 iframe 运行：`lang="en"`、英文标题、`data-en*` 文字全部换成英文，眉题和“创始人”隐藏。没有用录像逐帧确认首帧 |
| C 旧设置兼容 | **PASS** | 旧格式设置读成中文；多次切换与刷新后，存档、圣诞收藏、其他设置的指纹（SHA-256 前 6 字节）与切换前完全相同 |
| D 等级 / 收藏 / 统计 | **PASS** | 等级、局数、成就数、金币、收藏指纹不变 |
| D 在线房间 | **PASS（本机）** | 英文模式下创建房间（本机服务器）、添加本机 AI、开局正常；房间界面仍是中文（本阶段未翻译） |
| D3 英文不显示中文台词 | **PASS** | 在线房间里截获到服务器发来的一句 AI 台词（`mysterious.check.1`），画面没有气泡、聊天记录里也没有；首页 AI 介绍和创建器试听显示“English lines … coming soon.” |
| D3 中文台词不变 | **PASS** | 中文单人德州：AI 台词气泡正常出现（3 只动物各一句，带朗读标记）；首页 AI 介绍的两条示范气泡和原来相同 |
| F 375×812 | **PASS（有一点观察）** | 没有横向溢出；英文“Poker Lobby”折成两行（旁边多了语言切换）；中文“扑克大厅”一行；设置页语言按钮不截断；手机菜单为英文 |
| F 390×844 | **PASS（同上）** | 没有溢出；英文标题两行 |
| F 430×932 | **PASS** | 没有溢出；英文标题一行 |
| F 电脑（800×600、1280×800） | **PASS** | 大厅、设置页、首页导航、创建器正常 |
| 控制台 | **PASS** | 只有本机测试服务器没有实现的账号接口 `/api/player/me`、`/api/auth/config` 返回 426（测试环境造成，和本次改动无关），没有页面错误 |

**测试过程中的副作用（只在本机测试环境）**

- 在线房间测试时，脚本的按钮匹配规则误把快捷聊天“下一局！”当成操作按钮点了多次，在本机测试房间里发了多条“下一局！”。
- 这些消息只发在这个本机测试房间，对手是本机 AI，没有影响线上。

### 7.3 NOT VERIFIED

- 真机（iPhone / Android / 平板）。
- 真人多人：两个真人一中一英同桌。在线房间只用本机 AI 测试。
- 线上（Vercel）环境：没有部署。
- 分享卡片在社交平台（微信、WhatsApp、X、Facebook）的实际预览。
- 首屏第一帧的录像确认（见 C 的间接验证）。
- 屏幕阅读器实际朗读语言切换按钮。
- 牌局进行中切换语言：切换入口不在牌桌上，无法在牌桌上操作。
  - 已验证的部分：切换只改 language（单元测试）；大厅里切换不影响已选的牌桌。
  - 正在进行的单人牌局里切换语言没有实测。
- 拒绝保存偏好设置时语言不保留：只从代码确认，没有实测。

---

## 8. 文件清单

### 新增

- `src/i18n/types.ts`
- `src/i18n/index.ts`
- `src/i18n/messages/zh-CN.ts`
- `src/i18n/messages/en.ts`
- `src/i18n/names.ts`
- `src/i18n/dialogue.ts`
- `src/ui/common/LanguageSwitch.tsx`
- `tests/i18n.test.ts`
- `docs/PHASE_7_2_3_IMPLEMENTATION.md`（本文件）

### 修改

| 文件 | 改动 |
| --- | --- |
| `index.html` | 分享描述附英文；`og:locale:alternate`；head 语言脚本；加载页 `data-en*` 属性与替换脚本 |
| `src/main.tsx` | 启动 `initDocumentLanguage()` |
| `src/store/settingsStore.ts` | 新增 `language` 字段、默认值与 `merge` 校验 |
| `src/styles.css` | 语言切换样式；英文字体栈 |
| `src/App.tsx` | 错误边界、加载中文字改用字典；订阅语言 |
| `src/boot/boot.ts` | 新增 `bootLabelKey`（只返回步骤代码，原 `bootLabel` 不变） |
| `src/ui/boot/useLoaderFlow.ts` | 新增 `loaderLabel`（中文直接调用原来的 `bootLabel`） |
| `src/ui/boot/PremiumLoader.tsx`、`src/ui/boot/MobileLoader.tsx` | 加载页文字改用字典；英文隐藏装饰眉题与“创始人” |
| `src/ui/game/hud/ConnBanner.tsx` | 断线文字改用字典 |
| `src/ui/home/HomeNav.tsx` | 首页导航改用字典；英文隐藏重复品牌英文 |
| `src/ui/home/HubScreen.tsx` | 大厅标题、返回、换装、物种名；紧凑语言切换 |
| `src/ui/home/hubCta.tsx` | 主按钮按玩法 ID 取文字；英文隐藏英文小字 |
| `src/ui/blackjack/BlackjackSetup.tsx`、`src/ui/baccarat/BaccaratSetup.tsx`、`src/ui/slot/SlotSetup.tsx` | 主按钮改用玩法 ID |
| `src/ui/settings/SettingsScreen.tsx` | 语言区；标题、重置、声明、存储说明、创始人、版本改用字典 |
| `src/ui/creator/CreatorScreen.tsx` | 物种名；试听经过 `dialogueForLanguage` |
| `src/ui/collection/CollectionScreen.tsx`、`src/ui/collection/ChristmasCollection.tsx` | 物种名 |
| `src/ui/home/sections/AISection.tsx` | 示范气泡与试听经过 `dialogueForLanguage` |
| `src/ui/game/ChatPanel.tsx` | 聊天记录里的台词经过 `localizeDialogue` |
| `src/animation/director.ts`、`src/animation/slot/useSlotDirector.ts` | 牌桌 / 老虎机台词经过 `localizeDialogue` |
| `tests/ui-batch2.test.ts`、`tests/product-batch1.test.ts`、`tests/game-notice.test.ts` | 文字移到字典后改为对照字典 |

### 没有改动

- `server/`、`api/ws.js`（重新生成后相同）；
- `src/core/`：牌局、经济、RNG、台词选择规则、存档格式；
- `src/save/saveFile.ts`、`src/store/accountStore.ts`。

---

## 9. 完成与未完成的范围

### 已完成（最小范围）

- 语言切换：设置页、大厅；
- 设置页语言区；
- 全局语言状态；
- 中英文资源与英文基础资源；
- 持久保存；
- 立即更新；
- HTML lang 同步。
- 通用界面（common UI）：
  - 开始游戏、返回 / 首页、设置、我的收藏；
  - 在线（导航“Online”）；
  - 加载中；
  - 取消、确认（重置确认）、错误；
  - 重新连接。
- 架构：
  - 动物名称（D2）、台词（D3）；
  - 装饰隐藏（D4）；
  - 术语表（D6）；
  - 网页标题、描述、分享（D7）。

### 未完成（英文模式下仍显示中文）

- 首页各段落文案、首页账户卡；
- 大厅里的玩法卡、牌桌选择、统计；
- 四种玩法的牌桌界面（操作按钮、结果、提示、规则）；
- 在线房间与房间大厅；
- 收藏页、圣诞收藏、成就、等级文字、通知 / toast；
- 设置页的其他设置项；
- Cookie 与本机存储提示、游戏说明；
- 动物创建器的其他文字、稀有度名称；
- 节日徽章“圣诞季”（首页导航）；
- 所有角色台词（英文模式下不说话）；
- 牌桌上的 AI 名字（函数已有，未接入）；
- 服务器下发的中文消息：系统聊天、错误、提示。

**建议**：在主要流程（首页 → 大厅 → 牌桌 → 结果）翻译完成之前，不要把英文作为正式功能对外宣传。现在的切换入口会提示“部分内容暂时仍显示中文”。

---

## 10. 已知限制与观察

1. **英文大部分未翻译**（见第 9 节）。英文模式目前是“部分英文”。
2. **375 / 390 宽的大厅标题**：英文“Poker Lobby”因为旁边多了语言切换而折成两行。没有溢出，中文不受影响。可以在下一阶段统一调整大厅抬头的排版（需要批准设计）。
3. **服务器消息仍是中文**：
   - `error`、`ack`、`notice` 只有中文 `message`，没有错误代码；
   - 系统聊天由服务器拼成中文句子（审计第 3 节）。
   - 双语需要在协议里增加可选的 `code` 与参数。本阶段按要求没有修改服务器协议。
4. **界面文字参与逻辑判断**（审计已列出，本阶段未修改）：
   - `src/ui/account/AccountScreens.tsx:426`；
   - `src/ui/game/hud/ActionDock.tsx:144,146`。
   - 翻译这些文字之前必须先改成按代码判断。
5. **语言不跨设备同步**：账号设置与服务器只接受 `zh-CN`。
6. **拒绝保存偏好设置时语言不保留**：现有隐私设计。
7. **中文术语混用**：“虚拟筹码”与“虚拟金币”混用，本阶段没有改中文。
8. **字典与主程序打包在一起**：两个字典很小（各约 130 行）。以后台词包等大块内容可以用 `registerDialoguePack` 按需加载。

---

## 11. 下一阶段建议（7.2.3.3 起）

1. **7.2.3.3 主要流程翻译**：首页、大厅（玩法卡、牌桌选择、统计）、四种玩法的牌桌操作区与结果、通知 / toast。同时处理第 10 节第 4 点的两处逻辑依赖。
2. **7.2.3.4 名称与在线**：
   - 牌桌接入 `aiDisplayName`；
   - 在线房间界面；
   - 服务器协议增加可选的 `code` 与参数（旧客户端照常显示中文 `message`）。
3. **7.2.3.5 台词**：按性格分批翻译英文台词包，按需加载。
4. **7.2.3.6 收尾**：
   - 收藏、成就、设置其他项、Cookie 提示、规则页；
   - 大厅抬头在窄屏的英文排版；
   - 真机与屏幕阅读器测试；
   - 统一中文术语（需要批准）。
