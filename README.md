# dsh-openviking-manager

在 DeepSeek Harness（DSH）里安装、更新、卸载 [OpenViking](https://github.com/volcengine/OpenViking) 程序，并管理本机长期记忆服务，不必在终端和面板之间来回切换。

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) ![Platform: Windows](https://img.shields.io/badge/platform-Windows-0078D4.svg)

![OpenViking 服务管理面板](docs/manager-panel.png)

## 能做什么

| 场景 | 能力 |
| --- | --- |
| **管理程序** | 通过 uv 安装最新版 OpenViking、更新到最新版、卸载程序。危险操作有确认提示，操作期间会显示进度。 |
| **管理服务** | 启动、停止、重启本机 OpenViking 服务；每 15 秒自动刷新状态，可手动刷新。 |
| **看清状态** | 区分健康、就绪检查失败、未运行、端口冲突等情况，并显示程序版本、服务地址和运行详情。 |
| **排查问题** | 查看最新日志的末尾，突出错误和警告，也可复制相关诊断信息。 |
| **两种入口** | 左侧栏「OpenViking 服务」提供可视化面板；Agent 可通过 `openviking_service` 工具执行管理操作。 |

## 环境要求

- Windows 10/11。
- DeepSeek Harness：`>=0.3.0-rc.4 <0.4.0-0`。
- 安装、更新或卸载程序时都需要 [uv](https://docs.astral.sh/uv/getting-started/installation/)。插件不会自动安装 uv，而是优先查找 `%USERPROFILE%\.local\bin\uv.exe` 和 `PATH` 中的 `uv`。
- 启动服务前，需要按 [OpenViking 官方文档](https://docs.openviking.ai/) 完成首次初始化（模型、Embedding 等配置）。

> 本插件管理的是程序和本机服务，不包含 OpenViking 本身，也不是 OpenViking 的托管服务。

## 安装插件

1. 克隆本仓库：

   ```powershell
   git clone https://github.com/wugeng20/dsh-openviking-manager.git
   ```

2. 在 DSH 的「插件」页选择添加本地插件，并选中克隆下来的仓库目录。
3. 启用插件。左侧栏出现 **OpenViking 服务** 即安装成功；若暂未出现，刷新页面或重启 DSH。

本仓库目前是本地插件，尚未发布到 npm 或 DSH 插件市场。

## 第一次使用

### 1. 准备 uv

如果还没安装 uv，请按其[官方安装文档](https://docs.astral.sh/uv/getting-started/installation/)操作。安装完成后若是新开的终端，可能需要刷新环境；若插件仍提示未找到 uv，请重启 DSH，或通过 `DSH_OPENVIKING_MANAGER_UV` 指定可执行文件路径（见[配置](#配置)）。

### 2. 安装并初始化 OpenViking

进入左侧栏 **OpenViking 服务 → 程序管理**，点击 **安装 OpenViking** 并确认。插件会调用 `uv tool install openviking` 安装最新版。

首次安装后，在终端执行一次：

```powershell
openviking-server init
```

按照 [OpenViking 官方快速开始](https://docs.openviking.ai/) 完成配置。模型服务、Embedding、API Key 都由 OpenViking 自己的配置命令管理，本插件不读取或保存这些凭据。

完成后回到面板，点击 **刷新状态** 和 **启动服务**。

### 3. 开始管理

服务运行后，面板会显示健康检查、地址、版本及最近日志。如果要在其他 DSH 会话中使用 OpenViking，请使用与 OpenViking 官方文档一致的配置方式。

## 程序管理

所有程序管理操作都会操作真实的 uv 工具安装，而不仅是修改面板上的状态。同一时间只执行一个操作；修改程序和停止服务前会弹出确认。

| 操作 | 实际行为 | 运行中的服务 | 配置与记忆数据 |
| --- | --- | --- | --- |
| **安装** | 执行 `uv tool install openviking`，随后读取已安装版本。已经安装时不会重复安装。 | 如果检测到正在运行但不是由 uv 管理的 OpenViking，会拒绝安装，避免误覆盖；请先自行停止它。 | 不修改 `%USERPROFILE%\.openviking` 中的配置与数据。 |
| **更新** | 执行 `uv tool install --upgrade openviking`。版本未变化时提示已是最新版本。 | 如果是插件可识别归属的运行中服务，会先停止，升级后尝试重新启动。 | 不删除配置与记忆。若升级成功但重启失败，会明确显示 `RESTART_FAILED`，程序可能已是新版本，但需要手动启动或查看日志。 |
| **卸载** | 执行 `uv tool uninstall openviking`。已经卸载时不会重复操作。 | 先停止插件可识别的运行中 OpenViking。 | **保留配置与记忆数据**。在重新安装前，依赖 OpenViking 的会话将不可用。 |

补充说明：

- 安装与更新需要能够访问你的 uv 包索引；插件不修改 uv 的镜像源配置。
- 更新或卸载若失败，插件会尽可能恢复此前停止的服务，并在结果中说明是否恢复成功。
- 卸载只移除 OpenViking 程序，不会卸载 uv，也不会删除 OpenViking 的配置、日志或记忆数据。
- **卸载或停用本 DSH 插件不会停止 OpenViking 服务。**

## Agent 工具

除了面板，Agent 也可以直接调用 `openviking_service`。面板和工具使用同一个服务控制器与安全校验。

| 参数 | 说明 |
| --- | --- |
| `action` | `status`、`start`、`stop`、`restart`、`logs`、`install`、`update` 或 `uninstall` |
| `lines` | 仅用于 `logs`，返回最近 1–80 行，默认 24 |

`status` 还会返回 `installedVersion`、`installed`、`uvAvailable` 和 `paths.uv`，便于 Agent 判断能否更新或卸载，以及是否缺少 uv。安装、更新、卸载的结果带有操作状态、版本变化和明确的错误码；失败不会显示为成功。

## 配置

插件默认使用 uv 在 Windows 上的标准安装布局：

| 用途 | 默认位置 |
| --- | --- |
| OpenViking 配置与工作目录 | `%USERPROFILE%\.openviking` |
| OpenViking 服务程序 | `%USERPROFILE%\.local\bin\openviking-server.exe` |
| uv 工具安装的 OpenViking | `%APPDATA%\uv\tools\openviking` |
| 默认 uv 可执行文件 | `%USERPROFILE%\.local\bin\uv.exe` |
| 服务日志 | `%USERPROFILE%\.openviking\logs` 下最新的 `server-*.out.log` 或 `manager-*.out.log` |

可在启动 DSH 前设置以下环境变量（修改后需重启 DSH）：

| 环境变量 | 作用 |
| --- | --- |
| `DSH_OPENVIKING_MANAGER_HOME` | 覆盖 OpenViking 配置、数据与日志所在的根目录。 |
| `DSH_OPENVIKING_MANAGER_BIN` | 覆盖 `openviking-server.exe` 的路径。 |
| `DSH_OPENVIKING_MANAGER_UV` | 覆盖 `uv.exe` 的路径；设置后不会回退到 `PATH` 查找。 |

如果你通过 `UV_TOOL_DIR` 把 uv 工具安装到了非默认目录，当前版本不会自动识别该目录，更新和卸载前的版本检测可能显示未安装。请使用 uv 的默认工具目录，或通过插件仓库提交 Issue。

## 安全与边界

- 状态检测同时访问服务端 `/health`、`/ready` 和端口，不会把“端口有响应”直接当成“OpenViking 运行正常”。
- 启动前检查端口归属；如果被无法确认身份的进程占用，会报告端口冲突，不会结束对方。
- 停止时通过可执行路径、命令行和进程链确认归属，只结束 OpenViking 的进程树；无法确认时拒绝操作，不会按端口盲目结束进程。
- 面板的 HTTP 接口只接受本机回环地址上的同源 JSON `POST`，并要求 `x-openviking-manager: 1` 自定义请求头以及正确的 `Host`、`Origin`、`Sec-Fetch-Site`。
- 插件不修改 OpenViking 的模型配置，不申请 API Key、Token 或恢复码，不迁移记忆数据，也不注册开机自启或后台定时更新。
- 停止、重启、更新或卸载 OpenViking 可能影响共用同一个服务的其他 DSH 会话。

## 常见问题

**侧栏没有「OpenViking 服务」入口？**

确认插件已经在 DSH 中启用、DSH 版本满足要求，然后刷新页面或重启 DSH。

**提示未找到 uv，但终端里能用？**

uv 可能装在自定义位置，或 DSH 没有继承终端的环境变量。把 `DSH_OPENVIKING_MANAGER_UV` 设置为 `uv.exe` 的绝对路径并重启 DSH。

**为什么面板显示“已安装”或能启动服务，但“更新”又显示未安装？**

版本检测面向 uv 托管的安装。使用 pip、独立压缩包或其他方式安装的程序可以运行，但不由本插件的安装/更新/卸载流程管理；可通过面板的安装功能改用 uv 安装（安装前需停止正在运行的服务）。

**更新后提示 `RESTART_FAILED`？**

升级本身已完成，但服务没能在更新后重新启动。先查看 **最近日志**，再手动点击 **启动服务**；如果仍失败，可运行 `openviking-server init` 检查配置，或参考官方文档。

**安装、更新失败怎么办？**

展开面板中的错误详情，检查网络、代理、uv 包源以及磁盘权限。若面板显示的是 uv 输出摘要，可在终端运行对应的 `uv tool` 命令复现。

**卸载程序会删除我的记忆吗？**

不会。卸载仅移除由 uv 安装的 OpenViking 程序，保留 `%USERPROFILE%\.openviking` 中的配置与数据。不过要恢复服务，仍需重新安装并确保配置完整。

## 开发

```powershell
npm test
npm run check
```

测试使用临时目录、模拟 uv 进程、模拟 HTTP 对象和假安装目录，不会启动、停止或卸载你本机真实的 OpenViking。`npm test` 覆盖状态识别、安全校验、日志读取，以及安装/更新/卸载的参数、幂等、缺少 uv、升级失败、运行中服务处理与状态渲染。

主要代码：

| 路径 | 作用 |
| --- | --- |
| [`index.js`](index.js) | DSH 宿主端路由与 `openviking_service` Agent 工具注册 |
| [`lib/service.js`](lib/service.js) | 状态探测、进程归属校验、服务启停、日志读取、uv 程序生命周期 |
| [`client.js`](client.js) | 侧栏入口、管理面板、确认弹窗和界面词典 |
| [`locale/`](locale/) | 插件市场的标题与描述 |
| [`test/`](test/) | 自动化测试 |

欢迎通过 [Issues](https://github.com/wugeng20/dsh-openviking-manager/issues) 反馈问题，或提交 Pull Request。

## 更新日志

各版本的变更见 [CHANGELOG.md](CHANGELOG.md)。

## 许可证

[MIT](LICENSE)
