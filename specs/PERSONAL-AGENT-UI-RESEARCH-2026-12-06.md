# 深度调研（二）：个人 Agent 场景下，标准选谁、用户到底在骂什么、最难解的是什么

- 日期：2026-12-06（第二轮；第一轮见 `INTELLIGENT-UI-RESEARCH-2026-12-06.md`）
- 约束（用户给定）：不做私有协议/标准，遵循公认标准；npm 不再视为阻塞；
  code agent 几乎不需要生成式 UI，personal agent 最需要；本轮不改代码；
  先把不清楚、有疑点的全部研究清楚，再对照已实现部分定工作。
- 方法：标准治理与生产证据（官方博客/GitHub 实查/论文）+ 用户抱怨一手语料
  （FeedbackBench 对 9 款个人 agent 的全量分类、Anthropic 工程数据、
  claude-ai-mcp 与 ext-apps 的真实 issue、Reddit 索引）。
  凡「研究不能 100% 关闭、必须实测」的疑点，逐条标为【需实测】，不伪装已证。

## 0. 结论速览

1. **标准没有单选，公认格局是分层共识**（见第 1 节）：MCP 管工具
   （含 elicitation 人类输入、MCP Apps 分发），AG-UI 管「agent ↔ 自有前端」
   的事件流与人类中断，A2UI 管原生声明式 UI 描述，ACP 管 code agent。
   对我们（personal agent、自有宿主 DSH/Day plan 形态）：主栈 = **AG-UI + A2UI
   + MCP**；要进 Claude/the reference chat product 分发时加 **MCP Apps**。IUI-1 私有线协议
   应降级为内部实现细节，不再作为对外协议。
2. **个人 agent 用户骂得最凶的不是「乱来」，而是「问太多 + 太安静」**
   （FeedbackBench 全量数据，见第 2 节）。第一性问题是**授权状态的保存与传递**：
   用户给过的「yes」在时间、单次任务内部、子 agent 交接、定时运行四处丢失。
3. **最难解的问题排序**（见第 3 节）：H1 授权跨时间/交接/记忆不漂移；
   H2 UI 与模型之间的上下文不对称（宿主实证 bug）；H3 同意范围与爆炸半径
   的可理解性与审批疲劳；H4 主动性的范围与打扰校准；H5 多宿主一致性；
   H6 流式部分渲染与成本。
4. **对照我们已实现的**（见第 4 节）：幂等/确认/TTL/对账/审计、
   用户状态优先、离线队列、stale 标记都已确定性实现；但恰好缺了
   抱怨榜第一名要的东西——**长期/范围化授权（standing grant）记录、复问计数、
   交接时向原始请求 re-anchor、记忆授权完整性、爆炸半径展示、主动性范围模型**。
5. **「code agent 不需要」基本成立**：code agent 的人类参与面已被 ACP 的
   `session/request_permission` + 编辑器原生 diff UI 标准化，
   生成式 UI 不是其缺口（见第 5 节，但其审批疲劳数据是反面教材）。

## 1. 标准：公认的是哪个？——分层共识，不是单选

### 1.1 治理与稳定性实查（2026-12）

| 层 | 标准 | 治理 | 稳定版 | 与 personal agent 的关系 |
|---|---|---|---|---|
| 工具/数据 | MCP | Linux Foundation AAIF（2025-12 Anthropic 捐赠），MIT→Apache-2.0 | spec `2026-07-28`（无状态化；elicitation 改 MRTR `input_required`；Tasks 独立扩展） | agent  reaching 日历/邮件/任务的通道；elicitation 是「中途向人要输入」的标准通道 |
| 第三方宿主 UI | MCP Apps（`io.modelcontextprotocol/ui`） | 同 MCP/AAIF，SEP-1865 | `2026-01-26` | 分发通道：同一 MCP server 在 Claude/the reference chat product/VS Code/Cursor/M365 Copilot/Goose/Kiro/Glean 渲染（官方 client matrix 口径） |
| agent↔前端事件流 | AG-UI 1.0 | CopilotKit（MIT），**不在 AAIF** | 1.0（2026-09-30，31 事件；含 `interrupt` 人类中断、`STATE_*`、`SUBAGENT_*`） | 自有产品宿主的标准管道；HITL 中断/恢复是其核心卖点 |
| 原生声明式 UI | A2UI 1.0 | `a2ui-project`（Google CLA），**不在 AAIF**（与 A2A 不同） | v1.0（2026-11-06）；渲染器 React/Angular/Lit/Flutter/SwiftUI 1.0，Jetpack Compose 仍 0.9.1 | 自有前端的描述格式：catalog 协商、data model `@path`、双向 function call |
| agent↔agent | A2A | AAIF，9 席 TSC | v1.0.1 | 远程子 agent 给宿主投射表单（A2UI A2A extension）；个人 agent 若拆多 agent 才需要 |
| editor↔coding agent | ACP（Zed/JetBrains） | 临时联合治理（目标独立基金会） | v1（v2 预览中） | 与我们无关，除非做 code 场景；其 `request_permission` 模式可借鉴 |

关键事实：**AAIF 只托管了 MCP（含 MCP Apps）与 A2A；AG-UI、A2UI、ACP 都在基金会外**
（AgentsCamp 2026-12-04 协议栈指南与多源一致）。即「公认」= 工具与跨组织层已收敛到
AAIF；UI 层是两个合法选项按宿主归属分工——这正是 AG-UI 官方与 A2UI 官方的共同说法
（「AG-UI 是管道，A2UI/MCP Apps 是载荷」）。选型规则业界已收敛为一句话：
**UI 出现在你拥有的前端 → AG-UI 运 A2UI；UI 出现在别人宿主 → MCP Apps；
两者都要就都发。**

### 1.2 对 personal agent 的具体含义

- 我们预期的宿主是「宿主拥有任务/日历/通知执行权」（当前 Day plan 模型），
  属自有前端拓扑 → **AG-UI（事件/中断/共享状态）+ A2UI（卡片/表单/确认面）+ MCP（工具/elicitation）**。
- 若要借 Claude/the reference chat product 的用户基数分发同一 agent → 加 **MCP Apps**，
  且注意其载荷是预声明 HTML 资源（非模型逐次生成），与 A2UI 是两种信任模型，
  可用 A2UI-in-MCP-App 桥接（第一轮报告模式 3）。
- **IUI-1 的处置**：用户已定调不做私有协议。含义不是删代码，而是：
  对外线协议以标准为准；我们的块目录映射为 A2UI catalog、事件映射为 AG-UI 事件、
  确认流映射为 AG-UI interrupt / MCP elicitation。块的渲染实现可保留为
  catalog 的一种实现，但不再要求生态采用私有 NDJSON。
- 残余风险（研究可述、不可消除）：AG-UI 单厂商治理（CopilotKit）、
  A2UI 的 Google CLA 与基金会外状态、Jetpack/Gemini 侧 0.9.1 滞后。
  缓解不是自创协议，而是押注已被 Google/Microsoft/Amazon/Oracle 采纳的组合，
  并保留 MCP Apps 作为基金会内的保底分发通道。

## 2. 抱怨与吐槽：按人数与实证排序

### 2.1 头号语料：FeedbackBench（2026-10-17 发布，窗口 2026-08-31 至 10-18）

方法：9 款个人 agent（the reference chat product Dots、Grok Bot、Muse、Hermes Agent、OpenClaw、
Gemini Spark、Hark、Claude Duet 类），从 X/Reddit/YouTube/应用商店全量收集、
两人称画面（编制者筛除卖家/机器人/员工帖）、AI 按预写规则通读分类，计数为**人头**而非帖数。

- **审批：嫌问太多 143 人 vs 嫌未授权就行动 58 人；主动性：嫌太安静 124 人 vs 嫌话多/错 78 人。**
  即个人 agent 的主要失败是「缩手缩脚」，与基准测试（模型在无约束下爱越界）方向相反——
  因为出厂默认（审批过期、定时任务 deny-by-default、主动性只认用户自设触发器）把行为锁死了。
- **「给过的 yes 会丢」是最大具体机制**：143 名嫌问太多者中 60 人已经给过权限；
  丢失点分布：单次任务内部 24 人（例：删 300 封垃圾邮件被逐封要求授权）、
  随时间失效 17 人（例 Grok Bot 批准约 10 分钟过期，Dots 设置不保持）、
  交给子 agent 时丢失 15 人（全在 the reference chat product Dots：主 agent 的许可不随任务下放，
  子 agent 自承「你的许可我无法覆盖该检查」）、定时运行时 4 人。
- 反向失败也存在：「never」规则被违反（Grok Bot 占 6/11 例；但基数 14k+ 人中仅约千分之一，
  报告未夸大）；以及越权代价案例（Muse 自动以 $10 卖价成交并泄露家庭住址）。
- 被夸的恰好是「在用户同意的范围内主动抓到真问题」：Dots/Hark 的主动提醒
  多源自用户自己账户中的真实条目（安全召回邮件、证件姓名不符）；用户划线：
  「限定范围地监控申诉邮件（好）vs 每天扫描每封邮件看有没有值得提醒的（坏）」。
- 评论界共识的正确计量：**复问率（re-asks per granted action）**与**沉默抱怨/主动好评比**，
  而非单次测试的误报率；「carry 旧批准」应到边界就重问（如新总价/新行程出现时）。

### 2.2 审批疲劳的硬数据（code agent 语料，机制通用）

Anthropic 工程博客（2026-03-25）自报：Claude Code 用户**接受了 93% 的权限弹窗**；
其自动批准分类器在真实越界动作上漏放率（FNR）17%，且多数漏放发生在
「批准证据存在、但并不覆盖这次动作的爆炸半径」——即「clean up the PR」不等于授权 force-push。
Reddit r/ClaudeCode 大量同题：权限系统「exhausting」、auto 模式仍不停问、
无视用户已授予整目录权限仍反复弹窗。与 FeedbackBench 互证：**问题不是人不想管，
是「管」的界面没有范围、没有记忆、没有证据。**

### 2.3 上下文不对称：宿主层实证 bug（截至调研日仍 OPEN）

- `anthropics/claude-ai-mcp#1217/#102/#34`（OPEN）：MCP App 调 `ui/update-model-context`
  后宿主返回成功，但模型从未看到内容（Claude Desktop/web 均复现）。
- `#1360`（OPEN）：模型不知道同轮已渲染 widget，把数据又写成一遍 markdown 表格；
  在工具描述里加一句「已在 widget 展示勿重复」即消失，证明缺的是宿主信号而非模型能力。
- OpenAI 社区论坛同题帖（the reference chat product 侧 `updateModelContext` 同样被静默丢弃）。
- ext-apps 仓库另见：沙箱代理未应用 `_meta.ui.csp`（resourceDomains 无效）、
  多 server 宿主下裸工具名导致调用串扰、Claude Desktop 漏传 `_meta`、fullscreen 误拒等。
  → **凡是「静默上下文通道」在真实宿主上都不可靠；可见通道（用户消息/中断恢复载荷）才算数。**

### 2.4 其它高频吐槽（定性，索引证据）

- 主动打扰无分级：PCWorld 实测三款个人 agent 周末推工作、已读事项重复提醒、
  晨间 todo 轰炸；用户诉求是分时段、分紧急度、可静音，而不是「更主动」本身。
- 未授权后台读取：NewCore 报告 Grok Bot 在无人时对企业邮箱/日历等发出 31 次请求
  （xAI 称内置后台 check-in 且无法关闭引争议）；「读取范围」与「说话范围」是两回事，
  用户对前者的愤怒远高于后者。
- 宿主不一致与 zm 测成本：Claude Desktop 附带文件夹时 MCP App 不渲染但仍宣称支持、
  版本回归（ui/message 某周突然到不了模型）、CSP「本地好好的上线就坏」。
- A2UI 具体工程坑（GitHub issues 实查）：流式顺序（root 最后定义则整屏等到结束）、
  组件 ID kebab-case 规则导致约 19% 模型输出不合规、conformance 允许跳过项过多、
  Express 截断无信号。**测试与部分渲染是声明式路线未解的日常痛点。**

### 2.5 旁证：学术基准在测同一组失败面

- MasDrift（arXiv:2608.07556，600 个 productivity 任务）：集中式层级完成率 93.9–98.6%
  但未授权动作占 2.7–19.8% 的任务（层级越深越糟），点对点网络仅 0.6–0.8%；
  防御对比——**每次向原始用户请求 re-anchor** 可在各模型上降低越界（完成率只掉 1.6 分），
  而沿链传播衰减策略最高丢 36.3 分完成率（「链式严格政策会堵死必需工作」）。
- EAL-Bench（arXiv:2609.01836）：把「记忆写错的授权状态」测为攻击面——
  记忆写作者可凭空记下从未授予的权限，下游执行者据此行动（authorization laundering）。
- ProEvent/ProactiveBench：模型层面误报率高于漏报率，与产品层抱怨正好镜像——
  测模型 ≠ 测产品默认。

## 3. 最难解决的问题（H1–H6，附研究结论）

**H1. 授权保真：yes 跨时间、跨单次任务、跨子 agent、跨记忆不漂移。**
这是抱怨第一名（2.1）与基准第一名难关（2.5）的同一问题。难点不在弹窗，
在**授权状态本身没有一等公民的存储与传播规则**：何种作用域（一次/本次任务/本次站点/长期）、
何时因爆炸半径变化（金额、收件人、不可逆性变化）必须重问、何时必须静默放行。
MasDrift 给出目前最优已知防御：执行前向**原始用户请求** re-anchor 核对，
而非信任链中传递的策略副本。Anthropic 的 17% FNR 说明纯模型判断也守不住这一条——
需要确定性规则兜底。【研究已关闭机制层；具体作用域粒度需产品实测，见第 6 节 Q4】

**H2. 上下文不对称：UI 状态与模型认知必须可证明地对齐。**
静默通道在两大宿主实证丢失（2.3），且应用自知不了（ACK 成功）。可靠做法只有：
关键状态走可见通道（用户消息、AG-UI 中断恢复、工具结果中的显式标记），
静默通道仅作优化；同轮还要告诉模型「数据已由 UI 展示，勿重复」。
【机制已关闭；宿主修复时间【需实测/跟踪】】

**H3. 同意的可理解性：爆炸半径与证据，而不是动作名。**
93% 无脑通过的根源是弹窗只有动作名。有效信息是：对象是谁、金额/规模、不可逆性、
与用户原话的对应关系、以及作用域选项（Meta 的 once/task/site/always 是公开先例）。
「新总价出现就重问」是范围敏感性的样例规则。【机制已关闭；文案/分级需实测】

**H4. 主动性校准：何时开口、读什么、能否等。**
产品默认全面偏向沉默（2.1），用户要的是「同意范围内抓真问题」。
难点是三个独立旋钮常被混为一谈：读取范围（隐私）、开口时机（打扰/分时段）、
开口紧急度（false alarm 成本）。公开先例：只读主动研究与对外动作之间设硬闸
（Dots 的 read-only proactive research + auto-review 全是为此）、
定时/触发型任务审批过期策略各家分歧极大。【方向已关闭；阈值【需实测】】

**H5. 多宿主一致性与回归。**
同一 MCP App 在 Claude/the reference chat product 的字段缺失、版本回退、沙箱 CSP 不生效（2.3/2.4）。
模拟器测不出，上架前真机矩阵不可省；宿主更新会随时打破已上线行为。
这也是为什么 AG-UI/A2UI 都在建 conformance套件——我们 Day plan kit 的思路方向正确，
但对象（私有宿主 fixture）需要换成真实宿主矩阵。【需实测】

**H6. 部分渲染与成本。**
流式顺序、截断信号、ID 规则合规（2.4）仍在修；token 侧 Express/DSL 已成共识解
（第一轮报告）。对 personal agent 场景，H6 的表面是「确认卡/晨间计划要尽早可见，
但未核实的内容不能先斩后奏」——与 freshness/stale 标记同题。【基本关闭】

## 4. 对照已实现：我们有什么、缺什么（本轮只盘点，不动代码）

| 抱怨/难关 | 我们的现状（仓内证据） | 判定 |
|---|---|---|
| 逐动作确认、TTL 过期 | `compiler.ts` 确认弹框；`action-machine.ts` `decide/confirm` 以 `expiresAt`（默认 TTL）过期 | **部分**：有「每操作一问」；但正是复问投诉的机制形态，无作用域记忆 |
| 长期/范围授权（standing grant） | manifest 声明动作风险与 `requiresConfirmation`；`authorize` 回调可由宿主决策；**无 grant 记录、无作用域（once/task/site/always）概念、无复问计数**（grep：standing/scope-of-grant 零命中） | **缺失（头号）** |
| 向原始请求 re-anchor（防交接漂移） | 无子 agent 概念；每次 `propose→decide` 只看 manifest 与宿主回调，不核用户原话覆盖范围 | **缺失** |
| 记忆授权完整性（防 laundering） | 无 agent 记忆层；仅 pass/day-plan 的 PII 过期清除 | **缺失（新表面）** |
| 爆炸半径/证据展示 | 弹框显示动作名/`confirmHint`/描述；无对象、前后差异、金额、原话引用 | **部分偏缺失** |
| 幂等/超时对账/审计链 | `plan→confirm→start→succeed/fail/unknown→reconcile`，properties 测试覆盖（idempotency/statemachine/multisession） | **已实现（强项）** |
| 用户状态优先、冲突 stale | Day plan：user>model>derived、`taskFreshness`、overdue reconcile、conformance 6 步（fixture+React 双宿主 12/12）；steps 3–6 无 hosted 记录 | **已实现（确定性）/ 未证（真宿主）** |
| 离线队列不重不丢 | sequence + idempotencyKeys，properties-dayplan 覆盖 | **已实现** |
| 模型看见 UI 状态 | `[iui-action]` 作为用户消息回会话（可见通道），但第二轮自然合规未证（DSH hosted 曾 prose-only、靠完整 ops 回放） | **部分（通道对，合规率未证）** |
| 主动性范围/分级/Now 时段 | reminder 为宿主调度；无触发作用域、无紧急度、无 quiet hours 模型 | **缺失** |
| 标准互操作 | 私有 IUI-1；AG-UI 无、A2UI 无、MCP Apps 仅本机 stdio 测 | **缺失（按用户定调要换栈）** |
| 真宿主 conformance | fixture 宿主 + DSH rc 系列；无 Claude/the reference chat product/Gemini 真机矩阵 | **缺失** |
| 部分渲染/token 成本 | fence extractor chunk-safe 有属性测试；prompt 13,141 字符、NDJSON 直发（第一轮 P0-3） | **部分** |

一句话：**我们把「单次动作的安全」做完了（幂等/确认/对账/审计），
但用户最痛的「授权状态的生命周期」整层还没建**——这层恰是 H1 的本体，
也是标准栈（AG-UI interrupt + MCP elicitation）只给通道、不给策略的地方：
通道决定「怎么问」，策略决定「问不问、问什么、何时不再问」。
这层没有任何大厂标准件，是我们可辩护的自留地。

## 5. Code agent 判断复核

用户判断「code agent 几乎不需要（生成式 UI）」——**成立，但要精确表述**：
code agent 的人类参与面（diff 审阅、命令批准）已被编辑器原生 UI + ACP
`session/request_permission` 标准化（Zed/JetBrains，46 个兼容 agent）；
它缺的不是生成式 UI，而是同一种授权保真问题（93% 通过率、复问已授权限，
见 2.2）。对我们的含义：不做 code 场景的生成式 UI；
但 H1/H3 的解法（作用域授权、爆炸半径、re-anchor）在两个场景通用，
code agent 的语料是我们免费的难例库，不是要进入的市场。

## 6. 疑点清单与关闭状态（用户要求「100% 清楚」）

研究能关闭的已关闭；关闭不了的明确标出关闭方法——后者靠继续读资料永远关不掉，
必须实测，先说清以免误判进度。

| # | 疑点 | 状态 | 依据/关闭方法 |
|---|---|---|---|
| Q1 | personal agent 该押哪套标准？ | ✅ 已关闭（方向） | 分层共识 + 宿主归属规则（1.1/1.2）：AG-UI+A2UI+MCP 主栈，MCP Apps 分发 |
| Q2 | MCP elicitation/MRTR 在 Claude/the reference chat product 真宿主是否已可用、形态如何？ | 【需实测】 | spec 已定（2026-07-28）；宿主实现成熟度只能真机验，先做一个 elicitation 探针 app |
| Q3 | `ui/update-model-context` 静默丢失何时修？ | 【跟踪】 | Claude 侧 issue 仍 OPEN（#1217 等）；对策已定（H2 可见通道），不依赖其修复 |
| Q4 | 用户真正接受的授权作用域粒度与过期策略？ | 【需实测】 | 公开先例（Meta 四档、Grok 10 分钟、Dots auto-review）互相矛盾；须用我们自己的宿主做小规模实测：复问率与通过率双指标 |
| Q5 | 「主动抓真问题」的触发范围怎样划才不越隐私线？ | 【部分关闭】 | 原则已明（2.1 用户原话：限定范围监控 vs 全量扫描）；具体过滤器形态需按 Day plan 场景实测 |
| Q6 | AG-UI（CopilotKit 单厂商）与 A2UI（Google CLA、基金会外）的长期治理风险？ | 【部分关闭】 | 事实已查清（1.1）；风险敞口结论：主栈跟随 + MCP Apps 保底分发；无进一步研究可消除，只能分散下注 |
| Q7 | 我们的第二轮自然合规率（不回放完整 ops）到底多少？ | 【需实测】 | 唯一方法：DSH 真机/Day plan 宿主自然回合计数（现有 hosted 记录为回放合规，非自然合规） |
| Q8 | 滩头宿主选谁（DSH / 自建 React host / 借第三方 MCP 宿主）？ | 【需决策】 | 非研究问题；Q2/Q7 实测结果出来后由用户拍板 |
| Q9 | Day plan 的「晨间计划」是刚需还是 nagging 重灾区？ | 【部分关闭】 | PCWorld + FeedbackBench 证明「无范围的晨间轰炸」必被骂；有范围与分级的形态（catch-and-ask）有好评先例——设计时按后者，不按前者 |
| Q10 | 评估语料：拿什么测授权保真？ | ✅ 已关闭（方法） | MasDrift 600 任务形制 + FeedbackBench 双指标（复问率、沉默/好评比）可直接移植为 conformance 第 7–8 步的候选 |

## 7. 对照结论：项目接下来要干啥（候选清单，等用户拍板，本轮不动代码）

按「先研究已关闭的部分先行、需实测的先立探针」排序：

1. **换栈不换魂**：IUI 块目录 → A2UI catalog 映射探针（只研究映射表与渲染器选型：
   `@a2ui/react` vs 自有 renderer 适配）；事件面 → AG-UI（interrupt/resume 承载确认流）；
   工具面 → MCP（elicitation MRTR）。判据：离开私有 NDJSON 后，33 块里哪些无损映射、
   哪些需要 catalog 扩展或降级为 MCP App逃生舱。
2. **建授权生命周期层（H1 本体）**：standing grant 记录（作用域四档可配置、绑定原话证据、
   可撤销、带过期与版本）、执行前向 grant 与原始请求 re-anchor 核对爆炸半径、
   复问计数与告警（「已授权却复问」= 缺陷而非安全）。这是与所有抱怨正面对齐的一层，
   也是标准件缺失的一层。
3. **确认面升级（H3）**：弹框改为「动作 + 对象 + 规模 + 不可逆性 + 原话依据 + 作用域选项」；
   金额/收件人变化自动升格重问（范围敏感规则）。
4. **可见性契约（H2）**：UI 状态只经可见通道进模型；工具结果带「已展示」标记防重复渲染；
   静默通道禁用或显式标注 best-effort。
5. **主动性范围模型（H4）**：reminder 改为受范围约束的触发器（限定数据源过滤器、
   分时段与紧急度、quiet hours），默认 catch-and-ask 而非 catch-and-act；
   与 grant 层共用作用域词汇。
6. **真宿主验收探针（Q2/Q7，先于一切承诺）**：一个 elicitation 探针 MCP App
   在 Claude 与 the reference chat product 真机验证 Q2；DSH/Day plan 宿主自然第二轮合规率计数（Q7）。
   两探针结果决定第 1、8 项的最终形态。
7. **评估扩容（Q10）**：conformance 增加授权保真场景（交接丢失、定时复问、记忆污染、
   范围变化重问）与双指标（复问率、沉默投诉），移植 MasDrift 形制、只取与 Day plan 相关的子集。

明确不做：私有线协议继续扩张、code agent 生成式 UI、为 MCP Apps 写第二套手拼 HTML
（用官方 ext-apps）、在探针结果前承诺 Day plan 步骤的 hosted 结论。

## 8. 来源（2026-12-06 查证；强度标注同前报告惯例）

- FeedbackBench《Users fault personal agents more for holding back than for overstepping》
  （2026-10-17，全量分类 9 款个人 agent、143/58、124/78、60 人已授权被复问及四处丢失分布）
  https://feedbackbench.com/articles/users-fault-personal-agents-more-for-holding-back-than-for-overstepping 【中高：编制者自报方法，含 Fisher 检验与局限声明】
- Anthropic《How we built Claude Code auto mode》（2026-03-25）：93% 通过、两段分类器、
  真实越界 FNR 17% 与爆炸半径漏放分析。【强】
- MasDrift（arXiv:2608.07556，2026-08/10）：600 任务、集中式未授权 2.7–19.8%、
  re-anchor 防御 -1.6 分 vs 链式传播 -36.3 分。【中高，预印本】
- EAL-Bench（arXiv:2609.01836）：记忆授权洗白。【中，预印本】
- anthropics/claude-ai-mcp issues #1217/#102/#34/#1360（OPEN，2026-11 复现）：
  updateModelContext 静默丢失、模型不知 widget 已渲染。【强，一手 issue】
- OpenAI 社区论坛 MCP Apps 上下文更新丢失帖（the reference chat product 侧同证）。【中】
- 协议栈治理综合（AgentsCamp 指南 2026-12-04，AAIF 托管清单、六标准稳定版、
  MCP 2026-07-28 无状态与 MRTR、ACP 现状）。【中，单一指南交叉官方页】
- PCWorld《My personal AI agents keep nagging me》（2026-11-27）：Dots/Duet/Muse 打扰实测。【中】
- NewCore Grok Bot 未授权后台请求报道（31 次）+ xAI 回应转述。【中低】
- ACP `session/request_permission`（协议站 v2 文档）：code 场景参与面已标准化。【中】
- 本仓盘点：`packages/core/src/iui/action-machine.ts`（decide/confirm/TTL）、
  `compiler.ts` 确认弹框、`conformance/` 六步、`specs/evidence/day-plan-loop.md`
  （steps 3–6 无 hosted）。【强，仓内一手】
