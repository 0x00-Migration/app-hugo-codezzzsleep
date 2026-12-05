# 测试说明

使用 acdev 1.2.3、Bun 1.4.5 和 Python 3。完整系统实测使用从发布镜像启动的 Dopame 开发虚拟机；它与主办方的正式验收环境分别运行。

## 开发运行时

```sh
acdev doctor
acdev test tests/hugo.e2e.ts
```

通过工作台创建站点和文章，保存后检查实际 Hugo 预览刷新，再构建并打开静态结果。

## 后端恢复与磁盘故障

```sh
python3 tests/backend.py
python3 tests/backend.py --full-disk
```

覆盖两个随包主题、12 次并发创建文章、20 次真实预览刷新、并发构建、静态主页与文章、异常路径、预览子进程退出、六轮后端强杀重启，以及构建结果替换被中断后的恢复。`--full-disk` 需要能挂载独立的 8 MiB tmpfs，检查真实 ENOSPC 时旧文章和已发布结果保留、空间释放后保存和构建恢复。

## 同一文章的并发保存与发布读取

```sh
python3 tests/concurrency.py --evidence-dir /tmp/hugo-concurrency-results
```

使用六个线程同时保存同一文章的 24 个版本，核对每次响应返回的正文，再强杀并重启后端，检查最后读到的已确认版本。然后在十次真实 Hugo 构建期间持续读取已发布文章，检查 HTTP 状态和完整 HTML；再次强杀后核对最新正文与发布页面。结果和后端日志保存在指定目录。本轮补测使用 Bun 1.4.5，GitHub Actions 沿用配置检查和打包工作流。

## 完整 Dopame 桌面

在开发虚拟机中安装构建产物并登录测试账号，然后运行：

```sh
python3 tests/guest.py
```

`ACDEV_VM_DIR` 应指向对应虚拟机目录。脚本在保留已有站点数据的前提下创建一个 Journal 站点，保存两版 Markdown 并逐次核对预览，打开静态网站及文章，再验证完全退出后站点、文章选择和正文保留。最后留下未保存草稿，退出重开，检查恢复提示，并保存后通过真实 Hugo 预览核对正文。可再次运行检查已有数据上的使用过程。
