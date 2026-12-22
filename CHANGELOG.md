# 更新日志

本项目的版本变更记录在此文件中，版本号遵循语义化版本。README 说明如何使用，本文件只记录每个版本的变化。

## [0.2.0] - 2026-12-22

### 新增

- **程序管理**：在 DSH 面板中新增安装、更新、卸载 OpenViking 的功能，底层通过 uv 执行真实操作，并在完成后读取实际安装版本。
- **安装**：使用 `uv tool install openviking` 安装最新版；已经安装时幂等返回，不重复安装。缺少 uv 时给出明确提示；检测到正在运行但不由 uv 管理的 OpenViking 时拒绝覆盖。
- **更新**：使用 `uv tool install --upgrade openviking` 升级并解除旧版 pin，版本未变化时明确报告“已是最新”。如果 OpenViking 正在运行且归属可确认，更新前暂时停止服务，更新后自动尝试恢复；升级成功但重启失败时不会误报成功，而是返回 `RESTART_FAILED` 和当前版本。
- **卸载**：先停止可识别的运行中服务，再执行 `uv tool uninstall openviking`。只移除 OpenViking 程序，保留配置与记忆数据；未安装时幂等返回。
- **操作反馈**：面板新增程序管理卡片、操作中的进度提示、确认弹窗和成功通知。更新或卸载失败时展示详细信息；部分生效的操作不会显示为“已完成”。
- **Agent 工具**：`openviking_service` 新增 `install`、`update`、`uninstall` 动作，与面板共用同一个控制器；`status` 新增 `installedVersion`、`installed`、`uvAvailable` 和 `paths.uv` 字段。
- **新增错误码**：`UV_MISSING`、`NOT_INSTALLED`、`SERVICE_RUNNING`、`INSTALL_FAILED`、`UPDATE_FAILED`、`UNINSTALL_FAILED`、`RESTART_FAILED`，用于区分前置条件不满足、服务状态冲突和操作失败。

### 变更

- 插件版本升级到 `0.2.0`，更新包描述、关键词和插件市场元数据，加入仓库主页、Issue 地址与更新日志。
- 更新 `npm test` 覆盖：安装/更新/卸载的参数和结果、幂等行为、uv 缺失、uv 失败、版本变化识别、运行中服务的停止与恢复、重启失败，以及包管理结果的渲染。
- 将宿主端路由和 Agent 工具注册统一交给 Cordis 的 `ctx.effect` 生命周期管理，补充重载回归测试，确保插件停用或热重载时释放资源。

### 文档

- 重写 [README](README.md)，补充面向新用户的安装步骤、首次初始化、程序管理行为与数据保留说明、Agent 工具参数、配置路径、安全边界和常见问题。
- 更新面板截图，展示已安装状态与程序管理入口；截图只保留通用管理界面。

### 安全与数据

- 程序管理仍不读取或修改 OpenViking 模型配置，不申请 API Key 等凭据，不删除记忆数据。
- 服务归属校验、仅本机回环地址与同源 CSRF 防护保持不变。

## [0.1.0] - 2026-12-22

### 新增

- 首个版本：OpenViking 本机服务状态检测、健康与就绪检查、启动、停止、重启、最近日志查看。
- DSH 左侧栏管理面板与 `openviking_service` Agent 工具。
- 进程归属校验、端口冲突保护、本机同源请求校验，以及主题自适应的界面样式。
