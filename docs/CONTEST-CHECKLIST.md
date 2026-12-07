# hugo：Star Hunter 验收清单

更新：2026-12-08，北京时间。文档加入前的主线基准为 `a2f79792a1da8ef1821416bf45f7a8ce3630534e`。后续文档提交不改变运行实现；最终包必须再绑定准确 main SHA。

## 完整资料与来源

用户要求将[完整参赛指南](Star-Hunter-Participation-Guide-2026-12-07.md)落实到仓库，供后续 Agent 读取。此文件逐字保存 2026-12-07 原文，SHA-256：`ceffee92af9d02ecda0abd3b7380f6b9ad8137c0cd9318d349b5bffb9829df6d`。其中“当前状态”和建议日程属于历史快照；不要将旧的待办或条件分数覆盖本清单。

官方当前来源：[选手指南](https://0x00.community/zh-CN/events/star-hunter/guide/)、[项目清单](https://0x00.community/zh-CN/events/star-hunter/projects/)、[赛事主页](https://0x00.community/zh-CN/events/star-hunter/)。截至本轮，指南指定 `acdev/SDK 1.2.3-ces.2`，提交只认 `main`，作品截止北京时间 2026-12-10 23:59:59；新一轮必须重新核对。

## 按实际使用顺序验收

- 使用随包 CLI 新建站点，选择本地 Journal / Paper 主题。
- 同一篇 Markdown 连续编辑保存两轮，第二轮沿用原数据。
- 每次保存后实际预览自动刷新，核对真实标题、正文与格式。
- 真实构建并从应用打开静态文章；完全退出后核对站点、文章、主题及未保存草稿恢复。

结构化动作映射：`create_site` → 核心 1；`create_article` → 核心 2；`build_site` → 核心 4。`list_sites` 是站点发现辅助。

## 当前证据

- 已通过：开发两组 E2E 覆盖真实 CLI 预览/构建、结果页动作、参数边界和人工草稿保护。公开镜像候选通过同文章两轮语义编辑、预览、真实静态 HTML、全部窗口退出重开后的站点/文章/Journal 主题及未保存草稿恢复。
- 可复核记录：[tests/VALIDATION.md](../tests/VALIDATION.md)。保留其环境、候选 SHA、标记和限制，不重复宣称旧版结果为新版。
- 三应用均已从固定源码进行冻结依赖安装和干净 check/build；公开镜像候选与发布代码的运行文件已比对。文档更新后最终 main 与包的绑定在最终重建记录中刷新。
- 托管 CI 仍用原有 `acdev 1.2.3` check/build；本地 CES2 / E2E 独立通过。GitHub 因当前 OAuth 缺少 `workflow` scope 拒绝 CES2 / E2E 工作流更新；该补丁独立保存，没有用托管基线成功冒充 CES2 / E2E。

## 尚未通过或未知

- 未保存草稿跨退出恢复只作为一项原创能力候选，不把提示、站点记忆和文章记忆拆分计分。早期只读自然语言 `list_sites` 请求返回总管系统错误，原失败保留；后续指定 FreeGG 后，实际 `list_sites` 与三核心调用已通过。
- 真实总管已通过自然语言选择并调用 create_site、create_article、build_site，覆盖三条不同核心，返回与磁盘/数据库逐项匹配；见 [CHIEF-ACCEPTANCE.json](../tests/CHIEF-ACCEPTANCE.json)。自主界面任务没有执行任何应用操作：首模型请求返回 HTTP 524，OS SDK 重试随后返回 FreeGG 上游 HTTP 401（订阅密钥或端点错误）。完整界面核心验收仍未完成。
- 公开 12/05 镜像与官方 12/04 冻结环境等价关系未知；TCG 启动等待不能直接判为源码 Bug，也不能声称目标机冷唤起稳定通过。
- 官方优秀等级、+10 语义操作、+15 调用、原创功能分和排名均待官方判断。B 档基础 20 分同样以优秀为前提，当前没有已确认得分。

## 下一轮必要检查

1. 读取上述三份资料，核对当前 main / PR / CI；复用有准确提交和环境的证据，不盲目重跑。
2. 确认依赖或运行代码是否变化。若变化，再跑相关核心、动作、同数据两轮及全退出持久化；只改文档无需重复整轮 E2E。
3. 从准确 main 干净重建、保存文件树/执行位/包 SHA；逐项核对 README 与实际。
4. 目标环境可用时补齐 Chief 自然语言及冷唤起验收，保存失败和成功；官方公告未确认前保持待验。
5. 代码截止前收口；攻略投稿、申诉和领奖表属于独立后续事项，按完整指南检查日期和授权。

本地回归入口（工具版本先核对）：

```sh
bun install --frozen-lockfile
acdev check --platform linux
acdev build
acdev test tests/hugo.e2e.ts
acdev test tests/actions.e2e.ts
```

## 2026-12-08 真实总管验收更新

真实总管已通过自然语言选择并调用 create_site、create_article、build_site，覆盖三条不同核心，返回与磁盘/数据库逐项匹配；见 [CHIEF-ACCEPTANCE.json](../tests/CHIEF-ACCEPTANCE.json)。自主界面任务没有执行任何应用操作：首模型请求返回 HTTP 524，OS SDK 重试随后返回 FreeGG 上游 HTTP 401（订阅密钥或端点错误）。完整界面核心验收仍未完成。

使用公开 12/05 镜像、TCG、acdev/SDK 1.2.3-ces.2、客机 Bun 1.4.4；指定 FreeGG 的 gpt-6.1-sol，经本地 Responses 协议转换实际请求。图片是模型发起功能后，用户经正常文件选择器提供，未注入文件。Bridge 本身不重试 POST；OS SDK 的独立重试有单独记录。模型请求成功、应用调用成功、界面核心全通过和官方计分分别记录。官方优秀、分数及排名仍未知。
