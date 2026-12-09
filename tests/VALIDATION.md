# 验证记录

## 构建前保存名称（2026-12-09，CES.7）

真实 DeepSeek 总管在草稿全退出恢复后，为查看既有静态页误点“构建网站”。该按钮通过 `switchTo` 先保存再构建，DRAFT 因而进入 Markdown 和 HTML；本次只读任务失败，未将文本仍在误称为未保存状态保留。原89个隔离保护文件逐一SHA一致。

未保存态的按钮现显示“保存并构建网站”，已保存态仍为“构建网站”，同预览名称一起随编辑与保存状态更新。行为仍为正常保存后构建，独立的“打开构建结果”链接保持只读。README 对两个写入入口作同样说明。

同一开发回归在旧版因缺少保存构建名称失败；修复后全部3项 E2E、CES.7 check/build通过。回归同时核对真实保存正文、构建HTML与已保存态名称恢复，并保留静态结果链接不改变保存正文的检查。参见[基线](evidence/build-save-label-before-ces7.log)、[修复回归](evidence/build-save-label-after-ces7.log)。后续真实DeepSeek总管以34次工具调用、35次模型响应完成：观察两个保存名称，只点击打开构建结果核对R2且不含新草稿，返回和全退出重开后草稿仍未保存。独立Markdown/HTML/本地草稿和89个原文件哈希读回相符，保留2次失效窗口ref错误及此前误保存失败。[当前证据](evidence/build-save-label-native-ces7.json)。当前模型服务为 TokenRhythm/deepseek-v4.1-flash-1017；本地结果不代替主办方优秀、原创功能或加分判断。

## 2026-12-07 赛事版候选包

本轮已使用 acdev 1.2.3-ces.2、同版本 SDK/runtime 和 Bun 1.4.5 完成以下本地验证。结果复用本轮已保存日志；文档整理未重复执行测试。

| 检查 | 结果与证据 |
| --- | --- |
| 更新赛事版 SDK | 通过。[日志](evidence/ces2-sdk.log) |
| Linux 配置及能力检查 | 通过。[日志](evidence/ces2-check.log) |
| 从候选源码构建应用包 | 通过。[日志](evidence/ces2-build.log) |
| 核心工作台 E2E | 通过：创建站点与文章、两次保存后自动预览、构建并打开静态结果。[日志](evidence/ces2-tests.log) |
| 四个结构化动作 E2E | 通过：真实预览及输出 HTML、人工草稿保留、无效正文未留下文章、进入构建结果页后仍能调用动作。[同次日志](evidence/ces2-tests.log) |
| 固定源码独立重建 | `git archive 4374167` 到无 `node_modules`/`.acde` 的新目录，重新安装锁定依赖、CES2 check/build 均通过；后续发布分支仅调整工作流与文档，重建包全部文件内容相同。 |
| 完整系统动作及重开 | 通过：创建/列举站点、保存完整文章、构建并读回真实 HTML；人工草稿在动作后及所有窗口退出重开后保留，恢复提示和保存后的真实预览通过。[脱敏摘要](evidence/os-recovery-summary.json) |
| 完整系统语义核心两轮 | 通过：按名称和角色建 Journal 站点、建文章；同一文章保存两版，每轮核对自动预览、构建结果和静态文章，并通过返回工作台继续第二轮。[操作记录](evidence/os-semantic-hugo-ef79287b.jsonl) |
| 完整退出后的草稿及选择 | 通过：关闭全部 Hugo 窗口，从系统应用列表重开，未保存草稿、所选文章、站点和 Journal 主题均保留。[重开记录](evidence/os-semantic-hugo-ef79287b-reopen.jsonl) |

`create_site → create_article → build_site` 对应建站选主题、保存 Markdown、构建网站三条核心功能。开发 E2E 直接调用运行时动作；它不证明系统总管已通过自然语言选择控件、审批并完成这些流程。

GitHub CI 当前保留原有 acdev 1.2.3 配置检查和构建，尚未运行上述 E2E。GitHub 拒绝了同批工作流更新的发布，原因为当前 OAuth 凭据缺少 workflow scope；拟升级 CES2、固定 Bun 并执行 E2E 的改动已独立保存为 `hugo-ces2-ci.patch`，待具备工作流发布权限后应用并单独提交。以上日志证明本地 CES2 检查，不代表已通过托管 CES2/E2E 检查。

本轮完整系统复验使用官方公开的 `20261205T020004Z` 开发镜像派生虚拟机，采用 QEMU TCG 软件模拟；实际后端由镜像内置 Bun 1.4.4 运行，本地构建机使用上述 CES2/Bun 1.4.5 工具链。安装后后端文件 SHA-256 为 `cc61c5bdd21066c258d2fff689134f8dd42392f207cfe295048fdcfee01ebd73`。这证明上述候选包在该公开镜像上的结果，未证明它与主办方按 12 月 4 日冻结的正式验收环境相同。

语义脚本用可读角色和名称驱动写操作，只读 DOM 查询核对渲染与持久结果。首段在应用退出后因桌面启动器未展开而停止，已保留 `FAIL` 事件；后续通过具名 **应用** 按钮展开列表，重新打开 Hugo 并完成恢复检查。该驱动中断不写成应用恢复失败，也未从记录中删除。

仍未完成：系统总管独立根据自然语言选择控件并完成全清单，以及自然语言选择动作与审批的完整证据；正式冻结环境验收、优秀等级和加分由主办方判定，尚无官方结果。下方 2026-12-05 记录属于旧版历史验证。草稿恢复脚本为 `tests/guest.py`；开发测试夹具 `app.reload()` 会清除本地存储，不能用它验证退出重开。

## 2026-12-05 历史验证

2026-12-05（北京时间）。使用 acdev 1.2.3、Bun 1.4.5 和发布镜像派生的 Dopame 开发虚拟机。虚拟机采用 QEMU TCG 软件模拟；此记录是本地实测，正式验收由主办方另行执行。

## 本轮并发补测

使用六个线程同时保存同一文章的 24 个版本，每次成功响应返回对应正文。强杀并重启后端后，最后读到的已确认版本保留。随后在十次真实 Hugo 构建期间读取已发布文章 1,770 次，全部返回 200 和完整 HTML；再次强杀重启后，最新正文及第十次构建的页面仍保留。[结果 JSON](evidence/deep-concurrency-results.json)、[运行日志](evidence/deep-concurrency.log)。

本轮增加可重复执行的并发测试和证据，应用代码沿用 `f5282b1`。本地补测使用 Bun 1.4.5，GitHub Actions 沿用配置检查和打包工作流。

## 应用代码的原始验收（f5282b1）

| 检查 | 结果与证据 |
| --- | --- |
| 仅用待提交源码重新安装依赖、检查配置并构建 | 通过。[构建日志](evidence/clean-build.log) |
| 开发运行时创建站点、文章、保存后预览刷新、构建与打开结果 | 通过。[日志](evidence/development-ui.log) |
| 两个主题、12 次并发创建文章、20 次真实预览刷新、并发构建与静态文章、异常路径 | 通过。[后端日志](evidence/backend.log) |
| 预览子进程退出、六轮后端强杀重启、发布结果替换中断、真实 ENOSPC 与恢复 | 通过。[后端日志](evidence/backend.log) |
| 完整桌面连续两轮核心功能检查 | 均通过。[第一轮](evidence/desktop-round1.log)、[第二轮](evidence/desktop-round2.log) |
| 完全退出重开后的站点、文章选择及已保存正文 | 均保留。[桌面日志](evidence/desktop-round2.log) |
| 未保存草稿在重开后恢复，显示恢复提示，保存后真实 Hugo 预览更新 | 通过。[桌面日志](evidence/desktop-round2.log)、[截图](evidence/desktop.png) |

桌面安装包从待提交源码单独重新构建，安装时替换完整包目录。安装后的后端文件 SHA-256 为 `c24e8a426993973f5e1f94e29e196c9fb29bafe4137e070d1ad1badd9f6a175f`，与构建产物一致。测试脚本等待界面控件可用，并通过单窗口应用标识访问页面，以适应启动期间变化的调试页面编号。

以上日志覆盖所列场景，未将进程强杀测试表述为整机突然断电测试。

## Real system Chief acceptance (2026-12-08)

Current results supersede the earlier unverified natural-language items above. 真实总管已通过自然语言选择并调用 create_site、create_article、build_site，覆盖三条不同核心，返回与磁盘/数据库逐项匹配；见 [CURRENT-ACCEPTANCE-20261208.json](CURRENT-ACCEPTANCE-20261208.json)。自主界面任务没有执行任何应用操作：首模型请求返回 HTTP 524，OS SDK 重试随后返回 已退役服务 上游 HTTP 401（订阅密钥或端点错误）。完整界面核心验收仍未完成。

The runtime source SHA, exact actual model calls and outputs, persistence evidence and remaining limits are in [CURRENT-ACCEPTANCE-20261208.json](CURRENT-ACCEPTANCE-20261208.json). This was the public 2026-12-05 OS under TCG with SDK 1.2.3-ces.2, guest Bun 1.4.4 and the user-selected 已退役服务 已退役的历史模型 via a local Responses adapter. User file selection is recorded separately. No official grade or score is claimed.

## Preview save label regression (2026-12-08, CES.7)

A real Chief reopening task recovered an unsaved draft, then used the link labelled “打开预览”; that existing operation saved the draft. The link now says “保存并打开预览” while edits are pending and returns to “打开预览” after saving. This clarifies its existing write behavior. The independent “打开构建结果” link keeps the saved source unchanged.

On main `af0082a`, with this small label change, CES.7 check/build and all three developer E2E cases passed. The regression checks both the accessible link names and actual persisted Markdown before/after static-output and preview navigation. Earlier fixture navigation failures remain in local logs; complete-exit draft recovery was verified separately through 27 real Chief GUI operations on the public 12/05 OS under TCG. These results do not claim an official score.

## Current main and real Chief continuation (2026-12-08)

CURRENT-ACCEPTANCE-20261208.json records actual semantic site/theme selection, article first/second rounds, automatic preview, static build/open and 27 GUI calls for a complete-exit draft recovery. Journal was selected through the real combobox; the reopened workbench does not show its name, so disk theme verification is recorded separately. The preview-save label fix has CES.7 check/build and three passing developer E2E cases. Earlier Chief 524/401 and incomplete reopening tasks remain historical failures.

A read-only audit found that the earlier GUI site switch autosaved a preexisting synthetic draft in another test site; that one file differs from the original hash and its current bytes are retained privately. The other 23 protected source files match. Full original-byte preservation is not claimed. The unsaved draft-recovery feature is one novelty candidate, with no official score awarded here.

## Current model service cleanup (2026-12-08)

Current real Chief tests use TokenRhythm / deepseek-v4.1-flash-1017. The retired service and local transport have been removed. Original provider-specific records are retained privately; historical descriptions here use neutral names and are not relabelled as current-model tests.

## Automated developer E2E in CES.7 CI (2026-12-09)

The workflow now pins Bun1.4.5 and runs the existing headless developer E2E before rebuilding the package. Failure diagnostics are uploaded separately and excluded from the installable artifact. Each result is bound to the GitHub run for its exact commit. This does not substitute for real Chief operations or complete-OS persistence/stability checks.
