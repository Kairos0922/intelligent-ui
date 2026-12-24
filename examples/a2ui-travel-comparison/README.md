# 杭州旅行规划协议对照

本示例使用同一套杭州三日行程算法，对照现有 IUI-2 和 A2UI v1.0。A2UI 消息分别在 DSH Web 的 React 入口、独立 Lit 页面和 MCP Apps 资源中运行。所有地点时段、价格和预约均为模拟数据。

## 本地运行

从仓库根目录执行

```sh
npm ci
npm run build
npm run demo:a2ui-travel
```

打开 Vite 输出的本地地址。选择情景、节奏、预算和兴趣，点击「重新规划」。可尝试第一天已完成后遇雨、预约地点关闭，以及复制行程。

在 DSH Web 中安装示例

```sh
dsh plugin --profile web add link:/absolute/path/to/intelligent-ui/examples/a2ui-travel-comparison
dsh --profile web
```

重启 Web 配置后，在新会话中要求调用 `plan_trip_a2ui`，例如「用 plan_trip_a2ui 规划两个人的杭州三日行程，偏好历史文化」。展开工具活动即可查看卡片。卸载使用 `dsh plugin --profile web remove @intelligent-ui/a2ui-travel-comparison`。

MCP Apps 宿主可将以下文件作为 stdio 工具服务启动。先完成构建，再将绝对路径加入宿主配置。

```sh
node /absolute/path/to/intelligent-ui/examples/a2ui-travel-comparison/mcp-server.mjs
```

工具名称为 `plan_trip_a2ui_mcp`。支持 MCP Apps 的宿主可读取 HTML 资源并展示界面，普通 MCP 工具宿主可读取行程文本。实际宿主的资源显示和剪贴板权限由其决定。

## 自验证

```sh
npm run check
npm run typecheck
npm test
npm run test:a2ui-travel
npm run test:a2ui-mcp
npm run bench:a2ui-travel
```

完整浏览器测试需要 DSH CLI、Chrome 或 Chromium，以及 DSH 所需的 pnpm。单独运行 MCP 浏览器测试只需要 Chrome 或 Chromium。可用 `DSH_BIN` 和 `CHROME_BIN` 指定路径。测试在临时 DSH 配置和浏览器目录中启动本地进程，使用确定性模型适配器，不调用付费模型。浏览器测试覆盖 DSH、独立 Lit、MCP Apps 本地桥接和 DSH 的现有 IUI-2 卡片，检查选项、重新规划、复制内容、预约冲突和 DSH A2UI 重载。MCP 测试通过官方客户端调用工具并读取资源，另用本地 AppBridge 在浏览器中加载该资源。复制测试拦截浏览器剪贴板调用。

单元测试通过官方消息处理器核对 108 种选项组合的行程文本、摘要和冲突状态。现有规划器的约束测试仍由仓库原有测试负责。

## 实现范围

- `src/wire.ts` 将旅行领域结果编码为 A2UI v1.0 基础目录消息，并生成重新规划更新。
- `src/host.ts` 处理选项、重新规划和复制。重新规划在客户端调用共享算法。
- `src/index.ts` 和 `src/client.tsx` 分别提供 DSH 工具和 React 工具视图。
- `src/lit-host.ts` 提供独立 Lit 宿主。
- `mcp-server.mjs` 与 `src/mcp-host.ts` 提供 MCP Apps 工具、资源和浏览器入口。
- `scripts/test-hosts.mjs` 在同一 DSH 会话对照两种方案，并验证 Lit 页面。
- `scripts/test-mcp.mjs` 使用真实 MCP SDK 工具结果和本地 AppBridge 验证资源。
- `scripts/benchmark.mjs` 测量工具展示数据的生成耗时和 JSON 字节数。

三个 A2UI 入口使用相同的基础目录和 SDK 的通用 Web Components。测试覆盖 DSH 产品和 MCP Apps 本地桥接，尚未验证独立实现的组件目录或第三方 MCP Apps 产品。示例按领域数据直接生成 A2UI，尚无通用 IUI-2 转换器。SDK 版本固定为 React 和 Lit 0.17.1、web_core 0.18.0、markdown-it 0.2.6。最初测试的 0.17.2 和 web_core 0.19.0 组合未能正确绑定按钮，故选用通过浏览器测试的配套版本。

## 如何解读测量

浏览器脚本记录单次本地运行。DSH 从发送消息计时到可见控件，包含测试模型、宿主和展开工具活动的时间。Lit 从页面导航开始计时，两者起点不同。DSH 中 IUI-2 在 A2UI 之后运行，轮询和本机负载也会影响结果。A2UI 需要点击一次「重新规划」，IUI-2 在选择后更新，交互耗时对应不同操作。

基准脚本比较工具展示数据的 JSON。现有 IUI-2 示例预计算 108 种组合，A2UI 示例发送当前结果并在客户端重新规划。字节数和生成耗时反映这两个具体实现的取舍。测试没有测量真实模型的输入输出 token、费用、用户任务完成率或大规模部署成本。要评估这些指标，需要同题真实模型试验和用户研究。MCP HTML 内嵌完整运行时，当前构建约 1.1 MB。外部宿主兼容性和加载体验仍需实测。

方向选择见 [架构决策记录](../../docs/architecture-direction.md)。

依赖和构建产物的许可说明见 [第三方声明](THIRD_PARTY_NOTICES.md)。
