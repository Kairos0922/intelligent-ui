# 调研报告：Agent 输出 UI 场景的真实诉求、技术实现与本项目差距

- 日期：2026-12-06
- 对象：本仓库 Intelligent UI（IUI-1 协议，v0.2.2，33 个块，Day plan 滩头阵地）
- 方法：官方一手资料（Google / OpenAI / Anthropic / MCP 组织）+ GitHub 仓库实查 +
  X 公开发布索引 + HN/Reddit 讨论索引 + 生产案例长文。Reddit 与 X 直抓受限，
  相关条目来自搜索引擎索引快照，证据强度单独标注（见第 7 节）。
- 结论先行：用户前提「真正落地只有 the reference chat product」在 2026 年初已经过时。
  到 2026-12，至少有五条已上线生产路径。真正的竞争不在「谁的协议好」，
  而在分发（npm/目录/宿主）、互操作（A2UI/AG-UI/MCP Apps 三标准）、
  和 token 经济性。本项目的差异化资产（校验器、动作运行时、溯源/新鲜度、
  Day plan conformance kit）恰好是通用协议缺的治理层——但目前没有分发，
  所以价值为零。下面逐项给证据。

## 0. 一句话判断

这个赛道 2026 年已经从「demo 期」进入「协议定型 + 平台分发期」：
A2UI 1.0 于 2026-11-11 发布稳定版，MCP Apps 于 2026-01-26 成为 MCP 第一个官方扩展，
AG-UI 1.0 已冻结 spec，the reference chat product 的 Intelligent UI 于 2026-10-07 随 the new flagship model 向
全体用户 rollout。玩具与否的决定因素现在是：(1) 能不能 `npm install`；
(2) 能不能在别人宿主（Claude/the reference chat product/Gemini/Jira）里渲染；
(3) 每屏 token 成本是否可控。本项目三项目前全部不及格，详见第 4 节。

## 1. 真实诉求（需求侧证据）

把「需求」拆成四类有独立证据的需求，而不是一句「用户想要好看的 UI」。

### 1.1 文本墙失效：比较、探索、审批类任务

- Google Research 论文《Generative UI: LLMs are Effective UI Generators》
  （arXiv:2604.09577，2026-02）：100 个 LMArena prompt + 100 个信息类 prompt，
  每项 2 名人类评分员两两偏好。生成式 UI 对 Markdown 的胜率 82.8%（信息类 90.5%），
  ELO 1736.2，仅次于人类专家网站（1800.3）；与专家页「至少可比」约 50%。
  但论文明说评分忽略生成速度，实际生成耗时「常达一到两分钟」，流式可减半。
  → 需求真实，但延迟是硬约束，学术胜率不能直接当产品胜率。
- OpenAI flagship Intelligent UI（2026-10-07 官方）：官方定位即「比较适合并排、
  解释适合交互图、简单文本问答就用文本」，按任务选形态，并已向
  Plus/Pro/Business/Enterprise rollout、次日扩 Free/Go；the reference chat product 周活官方口径
  超过 12 亿。→ 这是平台级产品决策，不是实验功能。
- Google A2UI 1.0 发布文（2026-11-11）给的两个范例：请病假需跨 6 个 app
  （预约、改会、通知、OOO、接送、订餐），文本来回数轮；「把和 Priya 的晚餐挪到周五」
  需在同一屏对齐日历+餐厅空位+网约车价格。即需求本质是「一次确认、多 app 状态同屏」，
  不是好看。

### 1.2 人类审批（human-in-the-loop）是企业部署的头号治理诉求

- 二手统计（需谨慎引用）：Gartner 2026 CIO 调查（2501 名受访者）仅 17%
  的组织已部署 AI agent；BARC 2026 研究称 59% 组织要求敏感动作人类审批，
  71% 把 HITL 审批列为 2026 治理头号优先级。以上为多家二手转述，
  未取得原报告全文，证据强度【中】。
- 一手产品证据：AG-UI 1.0 把 `interrupt`（运行以待审批结束、用户 approve/edit/reject
  后 resume）做成核心事件；A2UI 1.0 新增双向 function call（如机票/预约选择器当场查可用性）；
  MCP 博客把「配置向导、合同审阅点选批准、实时监控」列为 MCP Apps 三大场景。
  → 「给 agent 一个可审、可改、可确认的界面」是三家巨头共同的核心场景。

### 1.3 数据探索：每轮交互都走一趟模型太慢

- MCP 官方博客（2026-01-26）：数据库工具返回几百行时，用户想排序/筛选/点进详情，
  纯文本要反复 prompt；MCP Apps 让 UI 在对话内直接操作、模型只看用户做了什么。
- CloudThinker 生产复盘（2026-04，2026-11 更新）：其 agent 仪表盘从
  「30–40 秒、约 $0.50/份」迁移到流式 DSL 后「<10 秒、约 $0.08/份」，
  约 75% 更快、84% 更便宜，设计系统一致性由白名单构造保证。
  这是目前公开最具体的单产品生产数字，证据强度【中高】（自述但含迁移前后对照）。

### 1.4 分发诉求：开发者要触达，而不是多一个库

- OpenAI Apps SDK（2025-10-06）：首批伙伴 Booking、Canva、Coursera、Expedia、
  Figma、Spotify、Zillow，面向「800 million the reference chat product users」官方口径（后升至 12 亿周活）。
- Anthropic（2026-01-26）：Claude 上线 MCP Apps 交互连接器，点名 Amplitude、Asana、
  Box、Canva、Clay、Figma、Hex、monday.com、Slack，覆盖全量计划档位。
- 第三方聚合统计（低置信）：the reference chat product 应用目录 2026-11 约 1.5 万个 app、
  23 天增 75%（8,540→14,983）的说法见一家 AI 新闻页；另一统计页给 16,780。
  两源不一致，只取「万级、高速增长、Apps SDK 占九成以上」这个量级结论。
  → 需求侧最强的信号是「宿主内分发」，不是本地 demo 效果。

## 2. 目前的实现技术（实现侧地图）

业界已收敛为两个独立轴（OpenUI 2026-06 报告与 LangChain 文档口径一致）：

- 传输轴：UI 出现在哪、谁拥有界面——自有产品用 AG-UI，进别人宿主用 MCP Apps。
- 生成轴：agent 发什么——Static（选预建组件）→ Declarative（按目录拼 spec）
  → Open-Ended（模型写整页 HTML）。生产默认落在 Declarative。

| 路线 | 代表 | 关键事实 | 证据 |
|---|---|---|---|
| 声明式 UI 协议 | Google A2UI | 2026-11-11 发 1.0 稳定版；JSON 消息流（createSurface/updateComponents/updateDataModel）；客户端目录协商（supportedCatalogIds）；渲染器 React/Angular/Lit/Flutter/SwiftUI/Jetpack Compose(0.9.1)；agent SDK Python/TS/Dart；Apache-2.0；GitHub 实查 19.4k stars、1.5k forks、2083 commits、315 issues | 官方博客 + GitHub |
| 宿主内嵌 UI 标准 | MCP Apps（MCP 第一个官方扩展） | 2026-01-26 经 SEP-1865 由 Anthropic+OpenAI+MCP-UI 社区共创；工具声明 `ui://` 资源、宿主沙箱 iframe、`postMessage` JSON-RPC；支持宿主 Claude、the reference chat product、VS Code、Goose、Postman、MCPJam 等；GitHub 3.2k stars、455 forks | 官方博客 + GitHub |
| 传输/运行协议 | AG-UI | 1.0 spec 已冻结（31 种事件、8 家族）；TS/Python/.NET SDK 由 schema 生成；Google/Microsoft/Amazon/Oracle 采纳，LangChain/Mastra/Google ADK 等内置；GitHub 22.7k stars、2.1k forks；本身不是生成 UI 规格，是搬运 A2UI/MCP Apps 的管道 | 官方博客 + GitHub |
| 平台自有（不可移植） | OpenAI Intelligent UI、Apps SDK、Gemini Dynamic View | the reference chat product Intelligent UI 用原生可流式组件库+编译器，专家训练模型选形态；HN 讨论称其用 streaming MDX（OpenAI 未官方确认实现细节，【低】）；Gemini Dynamic View 是模型直写整页 HTML（Google 论文路线），偏好率数据见 1.1，代价 1–2 分钟延迟 | 官方发布（实现细节为第三方） |
| 声明式格式竞争者 | OpenUI Lang、Vercel json-render、Thesys C1 | OpenUI：行式 DSL，7 场景基准 4,800 tokens vs json-render 10,180、YAML 9,122，60 tok/s 下电商场景 19.4s vs 40.8s（厂商自测，【中】）；json-render：JSON Patch 流，渲染面最广（Web/Email/PDF/Terminal/R3F 等）；Vercel AI SDK 的 `streamUI` 已暂停维护、官方推荐改用 AI SDK UI（CloudThinker 转述 Vercel 讨论帖，【中】） | 厂商基准 + 复盘文 |
| 速度新路线 | A2UI Express + 决策模型 (Jev) | Google 2026-10-27：Direct JSON 生成慢且易错，改发中间格式 Express（类 Python 行式语句），SDK 编译成标准 A2UI；官方称最高 3x 延迟降低、tokens 减少至多 3x；固定版式场景可用 System-One 决策模型（Jev）选布局，11 个 prompt 样本中组件树 92–298ms 上屏、整屏 0.8–1.7s（样本小，官方自标「first look」） | 官方博客（小样本声明在原文） |
| 组合模式 | A2UI × MCP Apps 三模式 | Google+MCP Apps 作者 2026-06-17 联文：① A2UI over MCP（`application/a2ui+json`，绕 iframe 原生渲染）② MCP App 作为 A2UI 组件（复杂状态-Games/选座进 iframe）③ A2UI inside MCP App（旧宿主不用改、renderer 进 iframe）。Alation 已用其在 Claude 里渲染数据 feed | 官方联文 |

社区信号（X / HN / Reddit 索引，【中低】，仅作定性）：

- X：A2UI 1.0 发布日 Google Cloud Tech、CopilotKit 创始人 Atai Barkai、
  Google for Developers 均发帖；CopilotKit 称 day-0 兼容，「Generative UI 真正成熟」。
  OpenAI 官方 X 宣布 the new flagship model Intelligent UI 向所有用户 rollout。
- HN（A2UI 1.0 帖，44 分 9 评）：最高赞担忧是「怎么知道 LLM 生成的 UI 好用？
  怎么测？按钮会不会被错配到关键功能？」——测试与错误分配是社区第一焦虑，
  与我们 Action Runtime 直接相关。
- Reddit（索引快照）：反复出现的生产坑是 auth 与确认（「broken was mostly auth
  and confirmation, not transport」）、CSP 配置（Alpic 24 个 the reference chat product App 复盘：
  「CSPs are the new CORS」，须逐域声明 connect/resource/frame/redirect）、
  上下文不对称（UI 点了什么模型不知道，需 `setWidgetState`/`data-llm` 显式同步）、
  懒加载失效要前置数据、以及「有人真把 MCP App 发进 the reference chat product 并由真实用户完成动作」。
  另有开发者直言 MCP Apps「haven't gotten more traction」——供给侧冷热不均。

## 3. 最佳实践效果（生产侧证据）

按证据强度排，不按名气排：

1. 【强】多宿主同发已成现实：Alation 用 A2UI+MCP Apps 在 Claude 与自有
   产品渲染同构 feed；Atlassian 在 Jira 工单内用交互卡向团队追问缺失信息；
   ByteDance Lynx 2026-06 出 A2UI renderer。Google 自用：Gemini Notebook
   用选项卡+评审卡引导生成、Gemini Enterprise 支持注册自有 A2UI agent
   （0.9.1，1.0 升级中）。DigitalOcean 类「仅 the reference chat product」判断已不成立。
2. 【强】CopilotKit 商业验证：2026-05 宣布 $27M A 轮，自述「production by
   majority of Fortune 500 and Global 50」（点名 DocuSign、S&P Global、Cisco、
   Deutsche Telekom、Function Health），SDK 周下载 400 万+、双仓 40k stars；
   其 2026-11 文明确以「Bring the reference product's Intelligent UI to your app」卖 A2UI 1.0。
   公司自述口径，下载/客户数无第三方审计，星数与 GitHub 实查方向一致。
3. 【中高】CloudThinker 仪表盘迁移：30–40s/$0.50 → <10s/$0.08，同设计系统；
   五条生产教训（约束即产品、流式改体验、token 经济性、单 DSL 多端、
   可调试性）与 OpenUI/Google 两边结论互相印证。
4. 【中】Alpic「15 lessons」：3 个月自研+客户共 24 个 the reference chat product App 后的复盘，
   含上下文不对称、延迟加载反转、三/display mode、CSP、工具标注、HMR/本地模拟器。
   是目前最完整的「上架 the reference chat product」实操清单。
5. 【中】Google 论文偏好数据（82.8%/90.5%）证明 Open-Ended 上限高，
   但其 1–2 分钟延迟与无目录约束决定它只能做逃生舱，不能做默认路径——
   OpenUI 与 LangChain 文档都给出同一结论：目录默认、沙箱 HTML 仅作单个组件逃逸。
6. 【低】应用目录规模：第三方统计约 1.5 万 app（两源 14,983 与 16,780 不一致），
   只可信「万级且 Apps SDK 为绝对主流」。

行业最佳实践的共识形状（六家独立来源一致）：

1. agent 只描述意图，renderer 拥有像素与设计系统（closed catalog）；
2. 每个组件实例可独立解析，半截输出即上屏（streaming-first grammar）；
3. 错误回给模型的提示要「像 prompt 一样写」（CloudThinker）；
4. UI 事件分级：本地事件不回模型、关键事件显式同步上下文（Alpic + A2UI 1.0 function）；
5. 安全靠「schema 无法表达危险标签」而非事后过滤（OWASP LLM05）；
6. 同一 spec 多端渲染（Web/PDF/Email）能暴露隐藏耦合，兼作回归测试。

## 4. 本项目差距分析（对着证据逐条对）

先记本项目已验证的资产（仓库内有提交证据）：IUI-1 NDJSON + 校验器 +
33 块目录、Answer Envelope（provenance/新鲜度双轴）、宿主 action runtime
（幂等键、确认、超时、对账、审计哈希链）、Day plan 六步 conformance kit、
60 任务真实模型覆盖 59/60（DeepSeek，含修复次数披露）、135 单测 + 5 Playwright。
第 1–3 节里 HN/Reddit 的头号焦虑（误配按钮、auth/确认、测试）正是我们
Action Runtime 与 conformance kit 的主场——这是真差异化，但被下面四条短板锁死：

### P0-1 没有分发：npm 未发布（最致命）

- `TASKS.md` P8-04/P8-05/P8-06 blocked：npm scope 与账号未确认，六个包只以
  tarball/GitHub release 分发；GitHub CLI 实查本仓 0 stars、0 forks、
  创建于 2026-10-25、API 显示 updatedAt 2026-10-28（与本地 2026-12-06 台账不一致，
  发版前需先核对推送状态；按 API 字面即「零分发」）。
- 对照：A2UI/AG-UI/ext-apps 的 npm/PyPI 包均已上架且有周下载量级（AG-UI 双仓周装
  200K+ 为 CopilotKit 其后页面口径）。没有 registry，任何「最大化场景」都是空话。

### P0-2 不在任何标准轨道里：自有 IUI-1，无 A2UI/AG-UI 互通，无真实宿主验收

- 本项目协议是私有 NDJSON；`ADAPTERS.md` 自认 AG-UI/Open WebUI 为 Roadmap，
  MCP Apps 仅本机 stdio 测试通过，`ROADMAP.md`「Remaining live host checks」
  未完成。四宿主证据全部是确定性 fixture + DSH rc 版本（rc.3 仅包级验证、
  无 hosted smoke）；Day plan 第 3–6 步（stale 标记、通知深链、签出 purge、
  回执界面）无 hosted 记录，`specs/evidence/day-plan-loop.md` 已如实写明。
- DSH hosted smoke 的第二轮靠宿主回放「精确完整 ops」——即模型自动 `[iui-action]`
  轮次合规未被证（模型只回 prose）。这与 Alpic「模型可见性」教训同题：
  我们的第二轮成功率没有真实数据。
- 对照三标准全是跨宿主分发（A2UI over MCP、MCP Apps 多宿主、AG-UI 事件流），
  有 Catalog 协商与双向 function。我们有 manifest 但无 catalog negotiation、
  无客户端 function call、无线格式互操作层。

### P0-3 token 经济性落后一代：模型直发 News JSON

- 基线：默认 prompt 13,734 字符（P5-01 瘦身后 13,141）；我们发的是 NDJSON
  （比 JSON 略省，但仍是逐字段带引号）。中间线竞争者结构性占优：
  A2UI Express 官方称 tokens 至多降 3x、延迟至多降 3x；OpenUI 基准
  4,800 vs json-render 10,180（7 场景总量）；CloudThinker 迁移后单份
  报告成本 $0.50→$0.08。同类场景下我们每屏多付 2–3 倍输出 token，
  且 prompt 1.3 万字符本身就是固定税。场景预设（P6-04）已部分缓解，
  但没有「模型发紧凑行式、服务端编译成 IUI-1」的 inference-format 层。

### P1-1 表达力停在目录内部：无数据绑定/表达式/宏，无逃生舱

- `SDK.md` 明说不支持 cross-block `bind`/`derive`；无 A2UI 式 data model
  独立流、无 Macros（服务端按 ID 取数回填、敏感值不进模型）、
  无沙箱 Open-Ended 组件。33 块里 `collage/rtHero/mediaRow/bike` 零覆盖
  （P0-03 基线扫描）。A2UI 1.0 的钩子——可见性/函数调用/本体扩展元数据——我们都没有对应物。

### P1-2 评估只有结构分，无质量分、无多模型统计

- 自认：评分器为结构+关键词+交互状态，不能证明事实正确、不评视觉质量；
  单模型单次 60 任务、无置信区间（`SCENARIO-COVERAGE.md` 第 6 节）。
  对照 Google PAGEN（专家页基准）与 A2UI eval（schema 检查+断言+LLM judge）、
  OpenUI 可复现基准，质量证据层我们空白。且 25 任务 benchmark 的三模型对比
  在 Roadmap 里仍未做。

### P2-1 包体与入口：全量未拆分上架

- 已测：chart-only 入口 gzip 13,120 vs 全量临时入口 70,257（约 1/5），
  但窄入口未发布为 export（`CHART-ENTRY.md` 结论自认需另行重构）；
  SDK.md 口径 index.js 111.9KB/28.5KB gzip（另有 i18n chunk）。
  竞争者都在做按需入口与多渲染器瘦身。

### 我们的真优势（标准件缺失、不要在改版中丢掉）

- 模型零信任校验 + host-field stripping + 未知块降级（对 OWASP LLM05 的完整回答）；
- Action Runtime：幂等、确认、超时进 unknown 后对账不盲重试、审计哈希链
  （HN 与 Reddit 的 auth/confirmation/误配焦虑，这里已有确定性测试）；
- Provenance + freshness 双轴与「结论可被标 stale」——A2UI/MCP Apps 都没有；
- Day plan 六步 conformance kit（离线完成→stale→深链→purge→回执）是现成垂直验收，
  且已有 fixture + React 双宿主 12/12。近期 Google 范例（病假跨 app 同屏）与
  我们的 Day plan loop 高度同构，叙事可直接对齐。

## 5. 最大化场景的路线（按杠杆排序，不做「加方块」）

定位建议（基于第 2–4 节）：不要再做第四个私有生成协议。
做「站在标准传输之上的可信动作面」：渲染交给 A2UI/MCP Apps，
我们卖校验、治理、溯源与 conformance——这是三标准都缺、且 HN/Reddit 反复在喊的那层。

1. 【分发先】完成 npm 发布（消掉 P8-04 阻塞：scope 归属+凭证），
   同步窄入口 export。没有这步，后面全是内部工作。
2. 【互通一】MCP Apps 真宿主验收：把现有 `mcp-apps` 包按官方 ext-apps 规范
   在 Claude 与 the reference chat product 各真机跑通一个 app（含 CSP 四域、display mode、
   widget state 同步），争取目录上架——这是唯一能借到「万级 app 生态」的路。
3. 【互通二】AG-UI adapter（传输层）+ A2UI exporter（IUI spec → A2UI 消息，
   33 块映射到 catalog）。有了这两层，同一 agent 可进自有前端、Gemini、
   Jira 类宿主，等于白拿 Google 分发面。
4. 【成本】加 inference-format 层：模型发紧凑行式语句（参考 A2UI Express/OpenUI Lang
   形态，语法自有），服务端确定性编译为 IUI-1/A2UI；prompt 改为由 catalog
   schema 生成 skill。目标写死：默认 prompt <5k 字符、单屏输出 token 降 ≥50%，
   用现有 60 任务套件回归验收。
5. 【证据】补 Day plan hosted 记录：拿一个真实宿主（DSH 签到 profile 或新 React 宿主）
   把第 3–6 步真跑一遍并留档；DSH 第二轮改为只靠 `[iui-action]` 自然指令，
   量化模型自动合规率（现在是靠完整 ops 回放，这是最大未证项）。
6. 【质量】评估升级：加 LLM judge + 视觉抽查维度，benchmark 补三模型，
   公开 raw 结果（Roadmap 已列，未做）。没有质量分，bid 永远输给有 PAGEN 的一方。
7. 【场景聚焦】滩头按证据选，不按情怀选：数据分析有真实模型 19/20 与
   CloudThinker 同构需求（已被生产验证的付费场景）；Day plan 有协议完整性
   但零 hosted 证据。二选一做深、另一个做「profile 保留」，不要三线并进
   （DECISION-LOG 已写「Do not ship three recipes side by side」，执行它）。

## 6. 对用户原始判断的修正

- 「其它都没有太好的使用」→ 已不成立（2026-12）：Claude（MCP Apps，9 家点名伙伴）、
  the reference chat product（Apps+Intelligent UI）、Gemini（Dynamic View + Notebook 卡片 +
  Enterprise A2UI agent）、Jira、Alation 均已上线；CopilotKit 拿到 $27M 且自述
  Fortune 500 多数在用。真正「只有 demo」的是我们这一档（零分发、零真宿主）。
- 「发挥真实价值的钥匙是场景」→ 只对一半。证据显示 2026 年的胜负手是
  分发与互操作，其次才是场景深度；先有轨道（npm+三标准），再谈滩头场景。
- 本项目并非无资产：治理层（校验/幂等/对账/溯源/conformance）在三标准里
  全是空白，正是 HN 与 Reddit 抱怨最凶的地方。这是可卖的东西，前提是接上轨道。

## 7. 证据与来源（2026-12-06 查证）

强度：强=官方发布/GitHub 实数/论文；中=具名生产复盘/厂商基准；中低=二手转述；
低=第三方聚合/论坛索引。

- Google A2UI 1.0 官方博客（2026-11-11）：Atlassian/Alation/ByteDance/Gemini Notebook、
  Gemini Enterprise、渲染器矩阵。https://developers.googleblog.com/a2ui-10-build-delightful-fast-reliable-agentic-experiences 【强】
- Google A2UI 介绍（2025-12-15）与 v0.9 博客：安全/目录哲学、生态地图。
  https://developers.googleblog.com/introducing-a2ui-an-open-project-for-agent-driven-interfaces 【强】
- A2UI+MCP Apps 联文（2026-06-17，含 MCP Apps 两位作者）：三模式。
  https://developers.googleblog.com/a2ui-and-mcp-apps 【强】
- A2UI Express/决策模型（2026-10-27）：3x tokens/延迟、Jev 11 样本 92–298ms。【强】
- GitHub 实查（gh/API 与页面）：a2ui-project/a2ui 19.4k★/1.5k fork/2083 commits；
  ag-ui-protocol/ag-ui 22.7k★/2.1k fork；modelcontextprotocol/ext-apps 3.2k★/455 fork；
  本仓 Kairos0922/intelligent-ui 0★/0 fork，created 2026-10-25。【强】
- MCP Apps 官方博客（2026-01-26）：SEP-1865、宿主名单、安全模型。
  https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps 【强】
- Anthropic Claude 交互连接器（2026-01-26）：9 家伙伴名单、全计划档位。【强】
  https://claude.com/resources/articles/interactive-tools-in-claude
- OpenAI Apps SDK 发布（2025-10-06）：首批伙伴、800M 口径。【强】
  (reference product developer announcement, Oct 2025)
- OpenAI flagship Intelligent UI（2026-10-07）：原生组件库+编译器、训练选形态、
  12 亿周活、rollout 节奏。【强】https://openai.com/index/the new flagship model-for-everyone/
- Google Research 论文 arXiv:2604.09577（2026-02-24）：82.8%/90.5% 偏好、
  1–2 分钟延迟、PAGEN。【强】https://arxiv.org/abs/2604.09577
- OpenUI《State of Generative UI 2026》（2026-06-10）：双轴框架、token 基准
  4,800 vs 10,180、60tok/s 场景秒数。【中，厂商自测】
  https://www.openui.com/blog/state-of-generative-ui-report
- CloudThinker 生产复盘（2026-04，更新 2026-11-02）：30–40s/$0.50 → <10s/$0.08、
  五条教训、Vercel streamUI 暂停转述。【中高】
  https://cloudthinker.io/blogs/generative-ui-in-production-lessons-shipping-agent-dashboards
- Alpic《15 lessons building the reference chat product Apps》（OpenAI 开发者博客转载）：
  24 个 app、上下文不对称、CSP、display mode。【中高】
  (reference product developer blog, 15 lessons)
- CopilotKit A 轮公告（2026-05-05）：$27M、Fortune 500 多数自述、400 万周下载。【中低，公司自述】
  https://copilotkit.ai/blog/series-a
- LangChain Generative UI 文档：三档谱系与选型表。【中】
  https://docs.langchain.com/oss/python/langchain/frontend/generative-ui-overview
- X 索引（Google Cloud Tech/CopilotKit/OpenAI 官方帖，2026-04 至 2026-11）：
  A2UI 0.9/1.0 与 Intelligent UI rollout 宣告。【中低，索引快照】
- HN《A2UI 1.0》帖（44 分 9 评）：可测性、误配按钮焦虑；MDX 路线质疑。【中低】
  https://news.ycombinator.com/item?id=50461919
- Reddit 索引（r/mcp、r/aiagents 等）：auth/confirmation 为生产第一坑、
  「Anyone using MCP apps?」冷热不均、5 个 GenUI agent 复盘（Static/Declarative/Open-ended）。【低】
- the reference chat product app 目录规模第三方统计（14,983 与 16,780 两源，2026-11）：仅取量级。【低】
- Gartner/BARC 企业部署与 HITL 比例：二手转述（17% 已部署、59% 需审批），未见原报告。【中低】
- 本仓证据：`README.md` 测试表、`specs/SCENARIO-COVERAGE.md`（59/60，含 caveat）、
  `specs/evidence/day-plan-loop.md`（步骤 3–6 无 hosted 记录）、`TASKS.md`
  （P0-03/P0-05/P5-01/P6-06、P8-04 blocked）、`experiments/perf/CHART-ENTRY.md`。【强，仓内一手】

## 8. 未证项（下一步查证清单）

1. the reference chat product Intelligent UI 是否真用 streaming MDX（HN 单方说法，无官方确认）。
2. CopilotKit「Fortune 500 多数」与 400 万周下载的第三方核数。
3. Anthropic/Gemini 宿主对 A2UI 直渲的版本与目录支持细节（Gemini 仍是 0.9.1）。
4. MCP Apps 在 the reference chat product 审核上架的真实周期与驳回率（Alpic 系列文章可续挖）。
5. 本地未证：npm scope 归属、Day plan 步骤 3–6 hosted、DSH 自然第二轮合规率、
   三模型 benchmark——逐项进台账，不在报告里预支结论。
