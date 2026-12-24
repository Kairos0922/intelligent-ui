# 第三方依赖声明

示例源码使用以下第三方 SDK。精确版本和传递依赖见仓库的 `package-lock.json`。

| 依赖 | 包元数据中的许可 |
| --- | --- |
| [A2UI React、Lit、web_core、markdown-it](https://github.com/a2ui-project/a2ui) | Apache-2.0 |
| [MCP Apps SDK](https://github.com/modelcontextprotocol/ext-apps) | MIT |
| [MCP client、server](https://github.com/modelcontextprotocol/typescript-sdk) | Apache-2.0，包内 LICENSE 说明了历史贡献的许可转换 |
| [React](https://github.com/facebook/react) | MIT |
| [Zod](https://github.com/colinhacks/zod) | MIT |

本示例构建时会将 SDK 和其他依赖打入浏览器产物。各安装包附带其许可文件。对外分发打包产物前，应根据实际打包内容保留相应许可和声明。
