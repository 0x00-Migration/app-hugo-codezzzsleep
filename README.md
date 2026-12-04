# Hugo for Dopame OS

在 Dopame OS 里创建 Hugo 站点、写 Markdown、预览并构建静态页面。

## 原项目与许可证

- [Hugo v0.171.0](https://github.com/gohugoio/hugo/releases/tag/v0.171.0)，Apache-2.0。[许可文件](vendor/hugo/LICENSE)
- 随包交付 Hugo 官方 Linux x86_64 发布版。发布压缩包 SHA-256 为 `1529ee0f88812ade2f8b3dbea82f5947e39af2e95e1d68b2c184deb066180150`，解包后的程序 SHA-256 为 `1694133dfe01d7ad95aceec0d86d6da77b14725692097bdcf48c2a6579a085a8`。
- 工作台及随包 Paper 和 Journal 主题使用仓库根目录的 Apache-2.0 许可证。

## 安装

将解包后的构建产物放到 `~/.local/share/acde/packages/hugo/`，让 `package.json`、`web/` 和 `backend/` 直接位于该目录下。设置了 `XDG_DATA_HOME` 的系统使用其中的 `acde/packages/hugo/`。从 Dopame 应用列表打开 **Hugo**。首次打开即可创建站点，无需下载主题或安装额外服务。[Dopame 包目录](https://docs.dopame.ai/zh/guide/install/)

在 Linux x86_64 上，可以使用赛事版 acdev 1.2.3 和 Bun 1.4.5 重新打包。

```sh
bun install --frozen-lockfile
acdev check --platform linux
acdev build
```

## 迁移改动

- 工作台提供站点切换、主题选择、文章编辑、实时预览和静态构建。创建站点和文章时调用随包 CLI，预览来自实际的 `hugo server`，发布使用 `hugo build`。
- 后端将 Hugo 预览服务绑定到该应用的本地回环地址及临时端口，通过同源路径提供页面。工作台显示 Hugo 渲染后的正文，也可以打开主题完整的预览页。
- 项目数据保存在 `ACDE_APP_DATA` 下。若系统把该目录挂为临时文件系统，且已挂载持久的应用私有存储，就在那里保存站点、Markdown 文件和构建结果。无现场安装的服务。
- 两个主题都随包交付。工作台侧栏选择的站点和文章会在下一次打开时恢复。编辑完毕可点 **保存** 或按 `Ctrl+S`。

## 验收步骤

1. 点 **新建站点**，填写站点名称，选择 Paper 或 Journal，再点 **创建站点**。预览应显示该主题的站点首页。
2. 点 **新建文章**，输入标题并创建。在 **Markdown 正文** 中写 `# 第一版` 和 `**正文**`，点 **保存**。
3. 右侧预览应显示第一版标题和粗体正文。将标题改成 `# 第二版` 并保存。预览会显示新标题，可以用 **打开预览** 查看完整主题页面。
4. 点 **构建网站**，再点 **打开构建结果**。在站点首页打开该文章，应看到第二版。关闭应用再打开，可读回站点和文章。

## AI 工具

使用 OpenAI Codex 实现适配层、工作台和验证脚本。
