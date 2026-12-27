/**
 * OpenViking service manager — client half.
 *
 * Loaded by the DSH Web module loader.  This module deliberately imports only
 * React (through the loader's `require`) and uses the shared DSH theme tokens
 * instead of shipping a second visual design system.
 */
window.__ModuleLoader__.load({
  id: "@local/dsh-openviking-manager",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    const NS = "dsh-openviking-manager";
    const KEY = "openviking-manager";
    const ROUTE = "/api/openviking-manager/action";
    const CSRF_HEADER = "x-openviking-manager";
    const LOG_LIMIT = 40;
    const PACKAGE_ACTIONS = ["install", "update", "uninstall"];

    const zh = {
      "nav.label": "OpenViking 服务",
      "header.title": "OpenViking 服务管理",
      "header.subtitle": "在 DSH 内检查、启动、停止、重启，安装、更新或卸载本机 OpenViking 长期记忆服务，并提醒可用新版本。",
      "hero.eyebrow": "本地长期记忆服务",
      "hero.endpointLabel": "服务地址",
      "hero.copy": "复制",
      "hero.copyAria": "复制 OpenViking 服务地址",
      "hero.copied": "已复制",
      "actions.label": "服务操作",
      "actions.start": "启动服务",
      "actions.stop": "停止服务",
      "actions.restart": "重启服务",
      "actions.refresh": "刷新状态",
      "actions.note": "停止或重启不会删除记忆数据。",
      "state.running": "运行正常",
      "state.stopped": "已停止",
      "state.degraded": "运行异常",
      "state.conflict": "端口被占用",
      "state.checking": "正在检测…",
      "state.unavailable": "无法读取状态",
      "desc.running": "OpenViking 正在本机运行，健康检查与就绪检查均已通过。",
      "desc.stopped": "OpenViking 当前未运行。点击“启动服务”恢复本地记忆服务。",
      "desc.degraded": "服务有响应，但健康或就绪检查未通过。可以尝试“重启服务”。",
      "desc.conflict": "OpenViking 的端口被另一个程序占用。为避免误操作，插件不会停止它。",
      "desc.checking": "正在向 DSH 后台读取 OpenViking 的服务状态。",
      "desc.unavailable": "DSH 后台没有返回有效的服务状态，请重试。",
      "pending.start": "正在启动服务…",
      "pending.stop": "正在停止服务…",
      "pending.restart": "正在重启服务…",
      "pending.refresh": "正在刷新…",
      "pending.install": "正在安装 OpenViking…",
      "pending.update": "正在更新 OpenViking…",
      "pending.uninstall": "正在卸载 OpenViking…",
      "pendingDesc.start": "正在等待 OpenViking 启动并完成健康检查，请稍候。",
      "pendingDesc.stop": "正在停止本机 OpenViking 服务并等待端口释放。",
      "pendingDesc.restart": "正在先停止、再启动 OpenViking，请稍候。",
      "packages.title": "程序管理",
      "packages.subtitle": "使用 uv 管理本机 OpenViking 程序并检查 PyPI 新版本；配置与记忆数据单独保存。",
      "packages.installed": "已安装",
      "packages.notInstalled": "未安装",
      "packages.version": "程序版本",
      "packages.uv": "uv 程序管理器",
      "packages.uvReady": "可用",
      "packages.uvMissing": "未找到",
      "packages.uvHelp": "未找到 uv。请先安装 uv，或设置 DSH_OPENVIKING_MANAGER_UV 指向 uv 可执行文件。",
      "packages.install": "安装 OpenViking",
      "packages.update": "更新到最新版",
      "packages.updateTo": "更新到 v{version}",
      "packages.uninstall": "卸载 OpenViking",
      "packages.note": "安装与更新从包源下载最新版；卸载只移除程序，不删除配置与记忆数据。",
      "packages.runningBlock": "服务正在运行，请先停止服务再安装。",
      "packages.updateFound": "发现新版本",
      "packages.updateFoundDesc": "当前安装 {current}。建议查看发布说明后，使用下方按钮更新。",
      "packages.latest": "最新版本",
      "packages.upToDate": "已是最新版本",
      "packages.checkFailed": "暂时无法检查最新版本；服务管理不受影响。",
      "packages.checkedAt": "最新版本检查于 {time}；点击“刷新状态”可立即重新检查。",
      "confirm.install.title": "安装 OpenViking？",
      "confirm.install.desc": "将通过 uv 安装最新版 OpenViking 程序。现有配置与记忆数据不会被修改。",
      "confirm.update.title": "更新 OpenViking？",
      "confirm.update.titleTarget": "将 OpenViking 更新到 v{version}？",
      "confirm.update.desc": "将通过 uv 升级 OpenViking。若服务正在运行，更新期间会暂时停止，完成后自动恢复。",
      "confirm.uninstall.title": "卸载 OpenViking 程序？",
      "confirm.uninstall.desc": "OpenViking 服务会停止，uv 安装的程序会被移除。配置与记忆数据不会删除，但依赖该服务的记忆功能会在重新安装前不可用。",
      "confirm.confirm": "确认",
      "confirm.cancel": "取消",
      "confirm.label": "确认程序操作",
      "notice.title": "操作已完成",
      "notice.dismiss": "关闭通知",
      "notice.install": "OpenViking 已安装。",
      "notice.installAlready": "OpenViking 已经安装，无需重复安装。",
      "notice.update": "OpenViking 已更新。",
      "notice.updateLatest": "OpenViking 已是最新版本。",
      "notice.uninstall": "OpenViking 程序已卸载，配置与记忆数据已保留。",
      "checks.title": "健康检查",
      "checks.subtitle": "来自服务 /health 与 /ready 的实时结果",
      "checks.api": "API 与健康检查",
      "checks.filesystem": "文件系统（AGFS）",
      "checks.database": "向量数据库",
      "checks.embedding": "嵌入模型",
      "checks.passed": "通过",
      "checks.failed": "异常",
      "checks.idle": "未检测",
      "details.title": "运行详情",
      "details.version": "版本",
      "details.auth": "认证模式",
      "details.pid": "服务进程 PID",
      "details.checked": "上次检查",
      "details.none": "—",
      "details.nonePid": "未运行",
      "logs.title": "最近日志",
      "logs.subtitle": "最新服务日志的末尾片段",
      "logs.updated": "更新于",
      "logs.empty": "暂无日志内容。启动 OpenViking 后，这里会显示最近的服务输出。",
      "logs.noFile": "未找到日志文件",
      "error.title": "操作未完成",
      "error.generic": "请求失败，请稍后重试。",
      "error.dismiss": "关闭提示",
      "error.code.NETWORK": "无法连接 DSH 后台，请确认桌面端仍在运行。",
      "error.code.INVALID_ACTION": "不支持的服务操作。",
      "error.code.STATUS_FAILED": "读取 OpenViking 状态失败。",
      "error.code.LOGS_FAILED": "读取 OpenViking 日志失败。",
      "error.code.PORT_CONFLICT": "端口被其他程序占用，插件没有执行停止操作。",
      "error.code.START_DEGRADED": "OpenViking 有响应，但尚未通过健康检查，请尝试重启服务。",
      "error.code.CONFIG_UNAVAILABLE": "未找到可用的 OpenViking 配置，无法启动服务。",
      "error.code.BINARY_MISSING": "未找到 openviking-server 可执行文件。",
      "error.code.START_FAILED": "OpenViking 未能正常启动，请查看最近日志。",
      "error.code.STOP_FAILED": "未能识别正在监听端口的 OpenViking 进程，服务没有停止。",
      "error.code.STOP_UNVERIFIED": "服务有响应，但无法确认进程归属，因此没有停止任何进程。",
      "error.code.STOP_TIMEOUT": "OpenViking 没有在预期时间内释放端口。",
      "error.code.SERVICE_RUNNING": "OpenViking 正在从非 uv 托管的位置运行。请先停止服务，再安装由 uv 管理的版本。",
      "error.code.UV_MISSING": "未找到 uv 程序管理器。请先安装 uv，或设置 DSH_OPENVIKING_MANAGER_UV。",
      "error.code.NOT_INSTALLED": "未检测到 uv 安装的 OpenViking，无法更新。",
      "error.code.INSTALL_FAILED": "安装 OpenViking 失败，请检查网络、uv 输出或下方详情。",
      "error.code.UPDATE_FAILED": "更新 OpenViking 失败，请检查网络、uv 输出或下方详情。",
      "error.code.UNINSTALL_FAILED": "卸载 OpenViking 失败，请检查下方详情。",
      "error.code.RESTART_FAILED": "OpenViking 已更新，但服务未能重新启动。请检查最近日志并手动启动服务。",
      "error.code.INVALID_REQUEST": "管理请求格式不正确，请刷新页面后重试。",
      "error.code.FORBIDDEN": "DSH 后台拒绝了这次管理请求。",
      "error.code.INTERNAL_ERROR": "管理服务时发生了意外错误。",
      "error.code.COPY_FAILED": "复制服务地址失败，可以手动选中地址复制。",
      "error.code.HTTP_ERROR": "DSH 后台拒绝了这次请求。",
      "error.code.UNKNOWN": "请求失败，请稍后重试。",
      "footer.note": "启停只作用于本机 OpenViking 服务。安装、更新与卸载通过 uv 修改程序；版本提醒只读取 PyPI，不会自动升级，也不会删除配置与记忆数据。",
    };

    const en = {
      "nav.label": "OpenViking service",
      "header.title": "OpenViking Service Manager",
      "header.subtitle": "Inspect, start, stop, restart, install, update, or uninstall the local OpenViking memory service from DSH, and get reminded about newer releases.",
      "hero.eyebrow": "Local memory service",
      "hero.endpointLabel": "Service endpoint",
      "hero.copy": "Copy",
      "hero.copyAria": "Copy OpenViking service endpoint",
      "hero.copied": "Copied",
      "actions.label": "Service actions",
      "actions.start": "Start service",
      "actions.stop": "Stop service",
      "actions.restart": "Restart service",
      "actions.refresh": "Refresh status",
      "actions.note": "Stopping or restarting never deletes memory data.",
      "state.running": "Running normally",
      "state.stopped": "Stopped",
      "state.degraded": "Needs attention",
      "state.conflict": "Port occupied",
      "state.checking": "Checking…",
      "state.unavailable": "Status unavailable",
      "desc.running": "OpenViking is running on this computer. Both health and readiness checks pass.",
      "desc.stopped": "OpenViking is not running. Choose Start service to bring the local memory service back.",
      "desc.degraded": "The service responds, but its health or readiness check failed. Try Restart service.",
      "desc.conflict": "OpenViking's port is occupied by another program. This plugin will not stop it.",
      "desc.checking": "Reading OpenViking's service state from the DSH host.",
      "desc.unavailable": "The DSH host did not return a valid service state. Please try again.",
      "pending.start": "Starting service…",
      "pending.stop": "Stopping service…",
      "pending.restart": "Restarting service…",
      "pending.refresh": "Refreshing…",
      "pending.install": "Installing OpenViking…",
      "pending.update": "Updating OpenViking…",
      "pending.uninstall": "Uninstalling OpenViking…",
      "pendingDesc.start": "Waiting for OpenViking to start and pass its health checks.",
      "pendingDesc.stop": "Stopping the local OpenViking service and waiting for its port to be released.",
      "pendingDesc.restart": "Stopping OpenViking first, then starting it again.",
      "packages.title": "Program management",
      "packages.subtitle": "Manage the local OpenViking program with uv and check PyPI for newer releases. Configuration and memory data are stored separately.",
      "packages.installed": "Installed",
      "packages.notInstalled": "Not installed",
      "packages.version": "Program version",
      "packages.uv": "uv package manager",
      "packages.uvReady": "Available",
      "packages.uvMissing": "Not found",
      "packages.uvHelp": "uv was not found. Install uv first, or set DSH_OPENVIKING_MANAGER_UV to the uv executable.",
      "packages.install": "Install OpenViking",
      "packages.update": "Update to latest",
      "packages.updateTo": "Update to v{version}",
      "packages.uninstall": "Uninstall OpenViking",
      "packages.note": "Install and update fetch the latest release. Uninstall removes only the program, not your configuration or memory data.",
      "packages.runningBlock": "The service is running. Stop it before installing.",
      "packages.updateFound": "New version available",
      "packages.updateFoundDesc": "You have {current} installed. Review the release notes, then update with the button below.",
      "packages.latest": "Latest version",
      "packages.upToDate": "Up to date",
      "packages.checkFailed": "Could not check for the latest version right now. Service management still works.",
      "packages.checkedAt": "Latest version checked at {time}. Choose Refresh status to check again now.",
      "confirm.install.title": "Install OpenViking?",
      "confirm.install.desc": "The latest OpenViking release will be installed through uv. Your existing configuration and memory data will not be changed.",
      "confirm.update.title": "Update OpenViking?",
      "confirm.update.titleTarget": "Update OpenViking to v{version}?",
      "confirm.update.desc": "OpenViking will be upgraded through uv. If the service is running, it will be stopped for the update and restarted afterward.",
      "confirm.uninstall.title": "Uninstall the OpenViking program?",
      "confirm.uninstall.desc": "The OpenViking service will be stopped and the uv-managed program will be removed. Configuration and memory data are kept, but memory features that rely on the service will be unavailable until you reinstall it.",
      "confirm.confirm": "Confirm",
      "confirm.cancel": "Cancel",
      "confirm.label": "Confirm program action",
      "notice.title": "Action completed",
      "notice.dismiss": "Dismiss notification",
      "notice.install": "OpenViking was installed.",
      "notice.installAlready": "OpenViking is already installed; nothing changed.",
      "notice.update": "OpenViking was updated.",
      "notice.updateLatest": "OpenViking is already up to date.",
      "notice.uninstall": "The OpenViking program was uninstalled. Configuration and memory data were kept.",
      "checks.title": "Health checks",
      "checks.subtitle": "Live results from the service's /health and /ready endpoints",
      "checks.api": "API & health",
      "checks.filesystem": "Filesystem (AGFS)",
      "checks.database": "Vector database",
      "checks.embedding": "Embedding model",
      "checks.passed": "Passed",
      "checks.failed": "Failed",
      "checks.idle": "Not checked",
      "details.title": "Runtime details",
      "details.version": "Version",
      "details.auth": "Auth mode",
      "details.pid": "Service PIDs",
      "details.checked": "Last checked",
      "details.none": "—",
      "details.nonePid": "Not running",
      "logs.title": "Recent logs",
      "logs.subtitle": "The tail of the newest service log",
      "logs.updated": "Updated",
      "logs.empty": "No log output yet. Once OpenViking starts, its latest output will appear here.",
      "logs.noFile": "No log file found",
      "error.title": "Action not completed",
      "error.generic": "The request failed. Please try again.",
      "error.dismiss": "Dismiss message",
      "error.code.NETWORK": "Could not reach the DSH host. Make sure the desktop app is still running.",
      "error.code.INVALID_ACTION": "That service action is not supported.",
      "error.code.STATUS_FAILED": "Could not read the OpenViking status.",
      "error.code.LOGS_FAILED": "Could not read the OpenViking logs.",
      "error.code.PORT_CONFLICT": "The port is occupied by another program. The plugin did not stop it.",
      "error.code.START_DEGRADED": "OpenViking responds but has not passed its health checks. Try restarting it.",
      "error.code.CONFIG_UNAVAILABLE": "No usable OpenViking configuration was found, so the service cannot start.",
      "error.code.BINARY_MISSING": "The openviking-server executable could not be found.",
      "error.code.START_FAILED": "OpenViking did not start successfully. Check the recent logs.",
      "error.code.STOP_FAILED": "The process listening on the port could not be identified as OpenViking, so nothing was stopped.",
      "error.code.STOP_UNVERIFIED": "OpenViking answered, but its process could not be confirmed, so nothing was stopped.",
      "error.code.STOP_TIMEOUT": "OpenViking did not release its port in time.",
      "error.code.SERVICE_RUNNING": "OpenViking is running from an unmanaged location. Stop it before installing the uv-managed version.",
      "error.code.UV_MISSING": "uv was not found. Install uv first, or set DSH_OPENVIKING_MANAGER_UV to the uv executable.",
      "error.code.NOT_INSTALLED": "No uv-managed OpenViking installation was found, so there is nothing to update.",
      "error.code.INSTALL_FAILED": "OpenViking could not be installed. Check your network, the uv output, or the details below.",
      "error.code.UPDATE_FAILED": "OpenViking could not be updated. Check your network, the uv output, or the details below.",
      "error.code.UNINSTALL_FAILED": "OpenViking could not be uninstalled. Check the details below.",
      "error.code.RESTART_FAILED": "OpenViking was updated, but the service could not be restarted. Check the recent logs and start it manually.",
      "error.code.INVALID_REQUEST": "The management request was malformed. Refresh the page and try again.",
      "error.code.FORBIDDEN": "The DSH host refused this management request.",
      "error.code.INTERNAL_ERROR": "An unexpected error occurred while managing the service.",
      "error.code.COPY_FAILED": "Could not copy the endpoint. You can select and copy it manually.",
      "error.code.HTTP_ERROR": "The DSH host refused the request.",
      "error.code.UNKNOWN": "The request failed. Please try again.",
      "footer.note": "Service controls only affect this computer's OpenViking service. Install, update, and uninstall change the program through uv. Version reminders only read PyPI; they never upgrade automatically or delete configuration or memory data.",
    };

    const CSS = `
.ovm-page{box-sizing:border-box;height:100%;overflow-y:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:inherit}
.ovm-page *{box-sizing:border-box}
.ovm-container{width:100%;max-width:1060px;margin:0 auto;padding:32px clamp(18px,4vw,48px) 56px;display:flex;flex-direction:column;gap:18px}
.ovm-header{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;flex-wrap:wrap}
.ovm-brand{display:flex;align-items:center;gap:14px;min-width:0}
.ovm-brand-icon{width:54px;height:54px;border-radius:16px;display:grid;place-items:center;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,var(--dsw-alias-bg-layer-1));border:1px solid var(--dsw-alias-border-l1);flex:none}
.ovm-brand h1{margin:0;font-size:24px;font-weight:650;letter-spacing:-.02em;line-height:1.25}
.ovm-brand p{margin:5px 0 0;color:var(--dsw-alias-label-secondary);font-size:13.5px;line-height:1.55;max-width:650px}
.ovm-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:36px;padding:0 14px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1);font:inherit;font-size:13px;font-weight:600;line-height:1;cursor:pointer;white-space:nowrap;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);transition:background-color .16s ease,border-color .16s ease,box-shadow .16s ease,opacity .16s ease}
.ovm-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2)}
.ovm-btn:active:not(:disabled){transform:translateY(1px)}
.ovm-btn:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,transparent)}
.ovm-btn:disabled{cursor:not-allowed;opacity:.48}
.ovm-btn-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.ovm-btn-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);box-shadow:0 6px 18px color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent);filter:brightness(1.04)}
.ovm-btn-ghost{background:transparent}
.ovm-btn-small{min-height:30px;padding:0 10px;font-size:12.5px;border-radius:8px;gap:6px}
.ovm-btn-stop:not(:disabled){color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-border-l1))}
.ovm-hero{position:relative;overflow:hidden;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(240px,.7fr);gap:24px;align-items:center;padding:25px 28px;border-radius:18px;border:1px solid var(--dsw-alias-border-l1);background:radial-gradient(120% 170% at 100% 0%,color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent),transparent 58%),var(--dsw-alias-bg-layer-1)}
.ovm-eyebrow{margin:0 0 10px;color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase}
.ovm-hero h2{margin:0;font-size:26px;line-height:1.25;letter-spacing:-.02em;font-weight:650}
.ovm-hero p{margin:10px 0 0;color:var(--dsw-alias-label-secondary);font-size:13.5px;line-height:1.65;max-width:560px}
.ovm-badge{display:inline-flex;align-items:center;gap:8px;margin-bottom:13px;padding:5px 11px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font-size:12.5px;font-weight:650;line-height:1.3}
.ovm-badge.running{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 30%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,var(--dsw-alias-bg-layer-1))}
.ovm-badge.stopped,.ovm-badge.checking{color:var(--dsw-alias-label-secondary)}
.ovm-badge.degraded{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 32%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,var(--dsw-alias-bg-layer-1))}
.ovm-badge.conflict,.ovm-badge.unavailable{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 32%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-layer-1))}
.ovm-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:currentColor;box-shadow:0 0 0 3px color-mix(in srgb,currentColor 15%,transparent);flex:none}
.ovm-badge.running .ovm-dot{animation:ovm-pulse 2.2s ease-in-out infinite}
.ovm-spin{animation:ovm-spin .95s linear infinite}
@keyframes ovm-pulse{0%,100%{box-shadow:0 0 0 3px color-mix(in srgb,currentColor 15%,transparent)}50%{box-shadow:0 0 0 6px color-mix(in srgb,currentColor 5%,transparent)}}
@keyframes ovm-spin{to{transform:rotate(360deg)}}
.ovm-endpoint-label{display:block;margin:0 0 7px;color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:650;letter-spacing:.04em;text-transform:uppercase}
.ovm-endpoint-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ovm-endpoint{display:inline-block;min-width:0;padding:8px 10px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.4;color:var(--dsw-alias-label-primary);word-break:break-all;user-select:all}
.ovm-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:2px 2px 0}
.ovm-actions-note{margin-left:auto;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.5}
.ovm-package-card{padding:18px 22px}
.ovm-package-card .ovm-card-head{align-items:center;margin-bottom:12px}
.ovm-package-status{display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap}
.ovm-pill{display:inline-flex;align-items:center;gap:6px;min-height:25px;padding:3px 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:600;line-height:1.4;white-space:nowrap}
.ovm-pill.ok{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 28%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 9%,var(--dsw-alias-bg-layer-1))}
.ovm-pill.warn{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 28%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,var(--dsw-alias-bg-layer-1))}
.ovm-pill.update{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,var(--dsw-alias-bg-layer-1))}
.ovm-update-banner{display:flex;align-items:flex-start;gap:10px;margin:0 0 12px;padding:11px 12px;border-radius:11px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 32%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-layer-1))}
.ovm-update-icon{flex:none;display:grid;place-items:center;width:27px;height:27px;border-radius:8px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent)}
.ovm-update-copy{min-width:0}
.ovm-update-copy strong{display:block;font-size:13px;font-weight:650;line-height:1.45}
.ovm-update-copy p{margin:3px 0 0;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.55}
.ovm-package-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.ovm-package-note{margin:10px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}
.ovm-package-note.warn{color:var(--dsw-alias-state-warn-primary)}
.ovm-release-meta{margin:6px 0 0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.6}
.ovm-release-meta.warn{color:var(--dsw-alias-state-warn-primary)}
.ovm-btn-danger:not(:disabled){background:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-bg-base)}
.ovm-btn-danger:hover:not(:disabled){background:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);filter:brightness(1.06)}
.ovm-confirm{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;flex-wrap:wrap;margin-top:14px;padding:14px 15px;border-radius:12px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 34%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,var(--dsw-alias-bg-base))}
.ovm-confirm.danger{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 34%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,var(--dsw-alias-bg-base))}
.ovm-confirm-copy{flex:1 1 320px;min-width:0}
.ovm-confirm-copy strong{display:block;font-size:13px;font-weight:650;line-height:1.45}
.ovm-confirm-copy p{margin:5px 0 0;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.65}
.ovm-confirm-actions{display:flex;align-items:center;gap:8px;flex:none}
.ovm-error{display:flex;align-items:flex-start;gap:11px;padding:14px 15px;border-radius:13px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 36%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,var(--dsw-alias-bg-layer-1))}
.ovm-error-icon{flex:none;margin-top:1px;color:var(--dsw-alias-state-error-primary)}
.ovm-error-body{min-width:0;flex:1}
.ovm-error-title{font-size:13px;font-weight:650;line-height:1.45}
.ovm-error-message{margin-top:3px;font-size:13px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.ovm-error-detail{display:block;margin-top:5px;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.5;overflow-wrap:anywhere}
.ovm-error-close{flex:none;display:grid;place-items:center;width:26px;height:26px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.ovm-error-close:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.ovm-error-close:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-alias-brand-primary)}
.ovm-notice{display:flex;align-items:flex-start;gap:11px;padding:14px 15px;border-radius:13px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 36%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 8%,var(--dsw-alias-bg-layer-1))}
.ovm-notice-icon{flex:none;margin-top:1px;color:var(--dsw-alias-state-success-primary)}
.ovm-notice-body{min-width:0;flex:1}
.ovm-notice-title{font-size:13px;font-weight:650;line-height:1.45}
.ovm-notice-message{margin-top:3px;font-size:13px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.ovm-grid{display:grid;grid-template-columns:minmax(0,1.06fr) minmax(0,.94fr);gap:18px;align-items:start}
.ovm-stack{display:flex;flex-direction:column;gap:18px;min-width:0}
.ovm-card{min-width:0;padding:21px 22px;border-radius:16px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}
.ovm-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:15px}
.ovm-card h3{margin:0;font-size:15px;line-height:1.35;font-weight:650;letter-spacing:-.01em}
.ovm-card-sub{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.55}
.ovm-checks{display:grid;gap:8px}
.ovm-check{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 11px;border-radius:11px;background:var(--dsw-alias-bg-layer-2);border:1px solid transparent}
.ovm-check-left{display:flex;align-items:center;gap:10px;min-width:0}
.ovm-check-name{font-size:13.5px;line-height:1.45;font-weight:520}
.ovm-check-icon{flex:none;width:23px;height:23px;display:grid;place-items:center;border-radius:50%;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-secondary) 10%,transparent)}
.ovm-check-state{flex:none;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-secondary)}
.ovm-check.passed .ovm-check-icon{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 13%,transparent)}
.ovm-check.passed .ovm-check-state{color:var(--dsw-alias-state-success-primary)}
.ovm-check.failed .ovm-check-icon{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 13%,transparent)}
.ovm-check.failed .ovm-check-state{color:var(--dsw-alias-state-error-primary)}
.ovm-detail-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;margin:0;border-radius:12px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-border-l1);overflow:hidden}
.ovm-detail{min-width:0;padding:12px 13px;background:var(--dsw-alias-bg-layer-2)}
.ovm-detail dt{margin:0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.45}
.ovm-detail dd{margin:5px 0 0;font-size:13px;line-height:1.45;font-weight:600;overflow-wrap:anywhere}
.ovm-logs-card{min-width:0}
.ovm-log-meta{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:9px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.45}
.ovm-log-file{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-wrap:anywhere}
.ovm-logbox{outline:none;margin:0;padding:12px 13px;min-height:235px;max-height:378px;overflow:auto;border-radius:11px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.72;white-space:pre-wrap;overflow-wrap:anywhere}
.ovm-logbox:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-brand-primary)}
.ovm-logline{display:block;min-height:1.72em}
.ovm-logline.info{color:var(--dsw-alias-label-secondary)}
.ovm-logline.warn{color:var(--dsw-alias-state-warn-primary)}
.ovm-logline.err{color:var(--dsw-alias-state-error-primary)}
.ovm-logempty{display:grid;place-items:center;min-height:235px;padding:26px 18px;border-radius:11px;border:1px dashed var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.65;text-align:center}
.ovm-logbox::-webkit-scrollbar{width:9px;height:9px}
.ovm-logbox::-webkit-scrollbar-thumb{border-radius:999px;background:var(--dsw-alias-border-l2)}
.ovm-logbox::-webkit-scrollbar-track{background:transparent}
.ovm-footer{margin:0;padding:2px 2px 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}
@media (max-width:880px){.ovm-grid{grid-template-columns:minmax(0,1fr)}.ovm-hero{grid-template-columns:minmax(0,1fr);gap:18px}.ovm-actions-note{margin-left:0;flex-basis:100%}}
@media (max-width:540px){.ovm-container{padding-top:23px}.ovm-brand h1{font-size:21px}.ovm-brand-icon{width:46px;height:46px;border-radius:14px}.ovm-hero{padding:21px 18px}.ovm-hero h2{font-size:23px}.ovm-card{padding:18px 16px}.ovm-package-card .ovm-card-head{align-items:flex-start;flex-direction:column}.ovm-package-status{justify-content:flex-start}.ovm-btn{flex:1 1 auto}.ovm-header>.ovm-btn{flex:none}.ovm-confirm-actions{flex:1 1 100%}.ovm-confirm-actions .ovm-btn{flex:1 1 0}.ovm-detail-grid{grid-template-columns:minmax(0,1fr)}}
@media (prefers-reduced-motion:reduce){.ovm-spin,.ovm-badge.running .ovm-dot{animation:none}.ovm-btn,.ovm-btn:active:not(:disabled){transition:none;transform:none}}
`;

    function Mark({ size = 36 }) {
      return h(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 36 36",
          fill: "none",
          "aria-hidden": true,
          focusable: false,
          style: { display: "block", flex: "none" },
        },
        h(
          "defs",
          null,
          h(
            "linearGradient",
            {
              id: "ovm-mark-gradient",
              x1: "5",
              y1: "3",
              x2: "31",
              y2: "33",
              gradientUnits: "userSpaceOnUse",
            },
            h("stop", { offset: "0", stopColor: "#22D3EE" }),
            h("stop", { offset: ".52", stopColor: "#3B82F6" }),
            h("stop", { offset: "1", stopColor: "#6366F1" }),
          ),
        ),
        h("path", {
          d: "M17.25 4v20.15",
          stroke: "url(#ovm-mark-gradient)",
          strokeWidth: "2.3",
          strokeLinecap: "round",
        }),
        h("path", {
          d: "M15.4 5.7C10.9 8.2 7.1 13.2 5.5 20.5h9.9V5.7Z",
          fill: "url(#ovm-mark-gradient)",
        }),
        h("path", {
          d: "M18.4 5.7c5.4 2.3 10 7.4 12 14.8H18.4V5.7Z",
          fill: "url(#ovm-mark-gradient)",
          fillOpacity: ".68",
        }),
        h("path", {
          d: "M4.6 22.9h26.8c-1.4 5.6-6.4 8.8-13.4 8.8S6 28.5 4.6 22.9Z",
          fill: "url(#ovm-mark-gradient)",
        }),
        h("path", {
          d: "M9.4 25.6h17.2",
          stroke: "#E0F2FE",
          strokeOpacity: ".8",
          strokeWidth: "1.3",
          strokeLinecap: "round",
        }),
      );
    }

    function Svg({ children, size = 15, viewBox = "0 0 24 24", ...rest }) {
      return h(
        "svg",
        {
          width: size,
          height: size,
          viewBox,
          fill: "none",
          "aria-hidden": true,
          focusable: false,
          className: "ovm-icon",
          ...rest,
        },
        children,
      );
    }

    function PlayIcon({ size = 15 }) {
      return h(Svg, { size }, h("path", { d: "M8 5.2v13.6L19 12 8 5.2Z", fill: "currentColor" }));
    }
    function StopIcon({ size = 15 }) {
      return h(Svg, { size }, h("rect", { x: 6, y: 6, width: 12, height: 12, rx: 2, fill: "currentColor" }));
    }
    function RestartIcon({ size = 15 }) {
      return h(
        Svg,
        { size },
        h("path", {
          d: "M19.2 8.1V4.5l-2.5 2.5M19.2 8.1h-3.6M18.7 7.6A8 8 0 1 0 20 13.5",
          stroke: "currentColor",
          strokeWidth: "1.9",
          strokeLinecap: "round",
          strokeLinejoin: "round",
        }),
      );
    }
    function InstallIcon({ size = 15 }) {
      return h(
        Svg,
        { size },
        h("path", {
          d: "M12 4v10.5m0 0 3.8-3.8M12 14.5l-3.8-3.8M4.5 19.5h15",
          stroke: "currentColor",
          strokeWidth: "1.9",
          strokeLinecap: "round",
          strokeLinejoin: "round",
        }),
      );
    }
    function UpdateIcon({ size = 15 }) {
      return h(
        Svg,
        { size },
        h("path", {
          d: "M12 19V8.5m0 0-3.8 3.8M12 8.5l3.8 3.8M4.5 4.5h15",
          stroke: "currentColor",
          strokeWidth: "1.9",
          strokeLinecap: "round",
          strokeLinejoin: "round",
        }),
      );
    }
    function UninstallIcon({ size = 15 }) {
      return h(
        Svg,
        { size },
        h("path", {
          d: "M4.5 7.3h15M9.2 7.3V4.8h5.6v2.5M6.7 7.3l.9 11.3h8.8l.9-11.3M10 10.8v4.8M14 10.8v4.8",
          stroke: "currentColor",
          strokeWidth: "1.8",
          strokeLinecap: "round",
          strokeLinejoin: "round",
        }),
      );
    }
    function RefreshIcon({ size = 15, spin = false }) {
      return h(
        Svg,
        { size, className: spin ? "ovm-icon ovm-spin" : "ovm-icon" },
        h("path", {
          d: "M19.6 8.5V4.6M19.6 8.5h-3.9M18.9 8.1A8 8 0 1 0 20 13.4",
          stroke: "currentColor",
          strokeWidth: "1.9",
          strokeLinecap: "round",
          strokeLinejoin: "round",
        }),
      );
    }
    function CopyIcon({ size = 14 }) {
      return h(
        Svg,
        { size },
        h("rect", { x: 8, y: 8, width: 11, height: 12, rx: 2, stroke: "currentColor", strokeWidth: "1.8" }),
        h("path", {
          d: "M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2",
          stroke: "currentColor",
          strokeWidth: "1.8",
          strokeLinecap: "round",
        }),
      );
    }
    function CheckIcon({ size = 13 }) {
      return h(
        Svg,
        { size },
        h("path", {
          d: "m5.2 12.4 4.4 4.3L18.8 7.4",
          stroke: "currentColor",
          strokeWidth: "2.1",
          strokeLinecap: "round",
          strokeLinejoin: "round",
        }),
      );
    }
    function FailIcon({ size = 13 }) {
      return h(
        Svg,
        { size },
        h("path", {
          d: "M12 7.1v6.1M12 16.8v.1",
          stroke: "currentColor",
          strokeWidth: "2.1",
          strokeLinecap: "round",
        }),
      );
    }
    function IdleIcon({ size = 13 }) {
      return h(Svg, { size }, h("circle", { cx: 12, cy: 12, r: 3.7, fill: "currentColor" }));
    }
    function AlertIcon({ size = 18 }) {
      return h(
        Svg,
        { size },
        h("path", {
          d: "m12 3.4 9.1 16H2.9L12 3.4Z",
          stroke: "currentColor",
          strokeWidth: "1.8",
          strokeLinejoin: "round",
        }),
        h("path", { d: "M12 9.1v4.8M12 16.8v.1", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round" }),
      );
    }
    function CloseIcon({ size = 15 }) {
      return h(
        Svg,
        { size },
        h("path", {
          d: "m6.5 6.5 11 11m0-11-11 11",
          stroke: "currentColor",
          strokeWidth: "1.9",
          strokeLinecap: "round",
        }),
      );
    }
    function Spinner({ size = 14 }) {
      return h(
        "span",
        {
          "aria-hidden": true,
          className: "ovm-spin",
          style: {
            display: "inline-block",
            width: size,
            height: size,
            border: "2px solid currentColor",
            borderRightColor: "transparent",
            borderRadius: "50%",
            flex: "none",
          },
        },
      );
    }

    function codeBlockError(code, message) {
      const error = new Error(message || "");
      error.code = code || "UNKNOWN";
      return error;
    }

    async function request(action, extra = {}) {
      let response;
      try {
        response = await fetch(ROUTE, {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "content-type": "application/json",
            accept: "application/json",
            [CSRF_HEADER]: "1",
          },
          body: JSON.stringify({ action, ...extra }),
        });
      } catch (caught) {
        throw codeBlockError("NETWORK", caught && caught.message ? caught.message : "");
      }
      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (!response.ok || payload === null || typeof payload !== "object") {
        throw codeBlockError(
          payload && payload.error && payload.error.code ? payload.error.code : `HTTP_${response.status}`,
          payload && payload.error && payload.error.message ? payload.error.message : `HTTP ${response.status}`,
        );
      }
      return payload;
    }

    async function fetchSnapshot(refreshRelease = false) {
      const statusResult = await request("status", refreshRelease ? { refresh: true } : {});
      let logs = null;
      try {
        logs = await request("logs", { lines: LOG_LIMIT });
      } catch {
        logs = null;
      }
      return { status: statusResult.status || null, logs };
    }

    function errorObject(caught) {
      return {
        code: caught && typeof caught.code === "string" ? caught.code : "UNKNOWN",
        message: caught && caught.message ? String(caught.message) : String(caught || ""),
      };
    }

    function errorFromPayload(payload) {
      const source = payload && payload.error && typeof payload.error === "object" ? payload.error : {};
      return {
        code: typeof source.code === "string" ? source.code : "UNKNOWN",
        message: typeof source.message === "string" ? source.message : "",
      };
    }

    function localizedError(t, error) {
      if (!error) return "";
      const code = typeof error.code === "string" ? error.code : "UNKNOWN";
      const translationKey = code.startsWith("HTTP_") ? "error.code.HTTP_ERROR" : `error.code.${code}`;
      const translated = t(translationKey);
      if (translated !== translationKey) return translated;
      return error.message || t("error.code.UNKNOWN");
    }

    function formatTime(value) {
      if (!value) return "";
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) return "";
      try {
        return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      } catch {
        return value;
      }
    }

    function lineTone(line) {
      if (/\b(ERROR|CRITICAL|Traceback)\b/.test(line)) return "err";
      if (/\b(WARNING|WARN)\b/.test(line)) return "warn";
      return "info";
    }

    function fileName(value) {
      if (!value) return "";
      return String(value).split(/[\\/]/).pop() || String(value);
    }

    function legacyCopy(text) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      let copied = false;
      try {
        copied = document.execCommand("copy");
      } finally {
        area.remove();
      }
      if (!copied) throw new Error("Copy command was rejected");
    }

    async function copyText(text) {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        try {
          await navigator.clipboard.writeText(text);
          return;
        } catch {
          // Permission can be denied for an embedded view; fall through.
        }
      }
      legacyCopy(text);
    }

    const returnObject = {
      inject: ["slots", "locale"],
      apply(ctx) {
        const disposers = [];
        disposers.push(ctx.locale.register(NS, "zh", zh));
        disposers.push(ctx.locale.register(NS, "en", en));

        function useLocaleUpdates() {
          const [, bump] = React.useReducer((value) => value + 1, 0);
          React.useEffect(() => ctx.locale.subscribe(bump), []);
        }

        function SidebarIcon({ size = 18 }) {
          return h(Mark, { size });
        }

        function MainView() {
          useLocaleUpdates();
          const t = ctx.locale.bind(NS);
          const [status, setStatus] = React.useState(null);
          const [logs, setLogs] = React.useState(null);
          const [loading, setLoading] = React.useState(true);
          const [pending, setPending] = React.useState(null);
          const [error, setError] = React.useState(null);
          const [notice, setNotice] = React.useState(null);
          const [confirming, setConfirming] = React.useState(null);
          const [copied, setCopied] = React.useState(false);
          const aliveRef = React.useRef(true);
          const pendingRef = React.useRef(null);
          const copyTimerRef = React.useRef(null);
          const logBoxRef = React.useRef(null);

          React.useEffect(() => {
            aliveRef.current = true;
            let cancelled = false;
            const load = async () => {
              try {
                const snapshot = await fetchSnapshot();
                if (cancelled) return;
                if (snapshot.status) setStatus(snapshot.status);
                if (snapshot.logs) setLogs(snapshot.logs);
              } catch (caught) {
                if (!cancelled) setError(errorObject(caught));
              } finally {
                if (!cancelled) setLoading(false);
              }
            };
            void load();
            const timer = window.setInterval(async () => {
              if (!aliveRef.current || pendingRef.current || document.visibilityState !== "visible") return;
              try {
                const snapshot = await fetchSnapshot();
                if (!aliveRef.current || pendingRef.current) return;
                if (snapshot.status) setStatus(snapshot.status);
                if (snapshot.logs) setLogs(snapshot.logs);
              } catch {
                // A transient poll failure does not hide known-good state; manual refresh reports errors.
              }
            }, 15000);
            return () => {
              cancelled = true;
              aliveRef.current = false;
              window.clearInterval(timer);
              if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
            };
          }, []);

          React.useEffect(() => {
            const box = logBoxRef.current;
            if (box) box.scrollTop = box.scrollHeight;
          }, [logs]);

          async function refreshAll() {
            if (pendingRef.current !== null) return;
            pendingRef.current = "refresh";
            setPending("refresh");
            setError(null);
            try {
              const snapshot = await fetchSnapshot(true);
              if (!aliveRef.current) return;
              if (snapshot.status) setStatus(snapshot.status);
              if (snapshot.logs) setLogs(snapshot.logs);
            } catch (caught) {
              if (aliveRef.current) setError(errorObject(caught));
            } finally {
              pendingRef.current = null;
              if (aliveRef.current) setPending(null);
            }
          }

          async function mutate(action) {
            if (pendingRef.current !== null) return;
            pendingRef.current = action;
            setPending(action);
            setError(null);
            setNotice(null);
            setConfirming(null);
            try {
              const result = await request(action);
              if (!aliveRef.current) return;
              if (result && result.status) setStatus(result.status);
              if (result && result.ok === false) {
                setError(errorFromPayload(result));
              } else {
                setError(null);
                if (PACKAGE_ACTIONS.includes(action)) {
                  let noticeKey;
                  if (action === "install") {
                    noticeKey = result && result.alreadyInstalled ? "notice.installAlready" : "notice.install";
                  } else if (action === "update") {
                    noticeKey = result && result.alreadyUpToDate ? "notice.updateLatest" : "notice.update";
                  } else {
                    noticeKey = "notice.uninstall";
                  }
                  setNotice(noticeKey);
                }
              }
              try {
                const snapshot = await fetchSnapshot();
                if (!aliveRef.current) return;
                if (snapshot.status) setStatus(snapshot.status);
                if (snapshot.logs) setLogs(snapshot.logs);
              } catch {
                // The mutation result already contains the authoritative status when available.
              }
            } catch (caught) {
              if (aliveRef.current) setError(errorObject(caught));
            } finally {
              pendingRef.current = null;
              if (aliveRef.current) setPending(null);
            }
          }

          async function copyEndpoint() {
            const endpoint = status && status.endpoint;
            if (!endpoint) return;
            try {
              await copyText(endpoint);
              if (!aliveRef.current) return;
              setCopied(true);
              if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
              copyTimerRef.current = window.setTimeout(() => {
                if (aliveRef.current) {
                  setCopied(false);
                  copyTimerRef.current = null;
                }
              }, 1800);
            } catch (caught) {
              if (aliveRef.current) setError({ code: "COPY_FAILED", message: errorObject(caught).message });
            }
          }

          const currentState = status && status.state ? status.state : loading ? "checking" : error ? "unavailable" : "checking";
          const operation = pending === "start" || pending === "stop" || pending === "restart" ? pending : null;
          const badgeState = operation || currentState;
          const titleKey = operation ? `pending.${operation}` : `state.${currentState}`;
          const descriptionKey = operation ? `pendingDesc.${operation}` : `desc.${currentState}`;
          const busy = loading || pending !== null || Boolean(status && status.busy);
          const canStart = !busy && currentState === "stopped";
          const canStop = !busy && (currentState === "running" || currentState === "degraded");
          const canRestart = !busy && (currentState === "running" || currentState === "degraded");
          const stateKnownEnoughForChecks = currentState === "running" || currentState === "degraded";
          const checks =
            status && status.checks && typeof status.checks === "object"
              ? status.checks
              : { api: false, filesystem: false, database: false, embedding: false };
          const checkRows = [
            ["api", "checks.api"],
            ["filesystem", "checks.filesystem"],
            ["database", "checks.database"],
            ["embedding", "checks.embedding"],
          ].map(([field, labelKey]) => {
            let tone = "idle";
            if (stateKnownEnoughForChecks) tone = checks[field] ? "passed" : "failed";
            return { field, label: t(labelKey), tone, state: t(`checks.${tone}`) };
          });

          const versionValue =
            (status && (status.version || status.installedVersion)) || t("details.none");
          const authValue = status && status.authMode ? status.authMode : t("details.none");
          const pidValue =
            status && Array.isArray(status.listenerPids) && status.listenerPids.length > 0
              ? status.listenerPids.join(", ")
              : status && status.pid
                ? String(status.pid)
                : t("details.nonePid");
          const checkedValue = status && status.checkedAt ? formatTime(status.checkedAt) || t("details.none") : t("details.none");
          const logLines = logs && Array.isArray(logs.lines) ? logs.lines : [];
          const logName = logs && logs.logFile ? fileName(logs.logFile) : t("logs.noFile");
          const logUpdated = logs && logs.updatedAt ? formatTime(logs.updatedAt) : "";
          const errorMessage = error ? localizedError(t, error) : "";
          const errorDetail = error && error.message && error.message !== errorMessage ? error.message : "";

          const badgeIcon =
            pending !== null ? h(Spinner, { size: 11 }) : h("span", { className: "ovm-dot", "aria-hidden": true });

          const header = h(
            "header",
            { className: "ovm-header" },
            h(
              "div",
              { className: "ovm-brand" },
              h("span", { className: "ovm-brand-icon" }, h(Mark, { size: 38 })),
              h(
                "div",
                null,
                h("h1", null, t("header.title")),
                h("p", null, t("header.subtitle")),
              ),
            ),
            h(
              "button",
              {
                type: "button",
                className: "ovm-btn ovm-btn-ghost",
                disabled: busy,
                "aria-busy": pending === "refresh" ? "true" : undefined,
                onClick: refreshAll,
              },
              h(RefreshIcon, { spin: pending === "refresh" }),
              h("span", null, pending === "refresh" ? t("pending.refresh") : t("actions.refresh")),
            ),
          );

          const errorBanner = error
            ? h(
                "div",
                { className: "ovm-error", role: "alert" },
                h("span", { className: "ovm-error-icon" }, h(AlertIcon, { size: 18 })),
                h(
                  "div",
                  { className: "ovm-error-body" },
                  h("div", { className: "ovm-error-title" }, t("error.title")),
                  h("div", { className: "ovm-error-message" }, errorMessage),
                  errorDetail ? h("code", { className: "ovm-error-detail" }, errorDetail) : null,
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "ovm-error-close",
                    "aria-label": t("error.dismiss"),
                    title: t("error.dismiss"),
                    onClick: () => setError(null),
                  },
                  h(CloseIcon),
                ),
              )
            : null;

          const noticeBanner = notice
            ? h(
                "div",
                { className: "ovm-notice", role: "status", "aria-live": "polite" },
                h("span", { className: "ovm-notice-icon" }, h(CheckIcon, { size: 18 })),
                h(
                  "div",
                  { className: "ovm-notice-body" },
                  h("div", { className: "ovm-notice-title" }, t("notice.title")),
                  h("div", { className: "ovm-notice-message" }, t(notice)),
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "ovm-error-close",
                    "aria-label": t("notice.dismiss"),
                    title: t("notice.dismiss"),
                    onClick: () => setNotice(null),
                  },
                  h(CloseIcon),
                ),
              )
            : null;

          const endpointValue = status && status.endpoint ? status.endpoint : t("details.none");
          const hero = h(
            "section",
            { className: "ovm-hero", "aria-labelledby": "ovm-service-title" },
            h(
              "div",
              null,
              h(
                "div",
                { className: `ovm-badge ${badgeState}`, role: "status", "aria-live": "polite" },
                badgeIcon,
                h("span", null, t(titleKey)),
              ),
              h("p", { className: "ovm-eyebrow" }, t("hero.eyebrow")),
              h("h2", { id: "ovm-service-title" }, t(titleKey)),
              h("p", null, t(descriptionKey)),
            ),
            h(
              "div",
              null,
              h("span", { className: "ovm-endpoint-label" }, t("hero.endpointLabel")),
              h(
                "div",
                { className: "ovm-endpoint-row" },
                h("code", { className: "ovm-endpoint" }, endpointValue),
                h(
                  "button",
                  {
                    type: "button",
                    className: "ovm-btn ovm-btn-small",
                    disabled: !status || !status.endpoint,
                    "aria-label": t("hero.copyAria"),
                    onClick: copyEndpoint,
                  },
                  copied ? h(CheckIcon, { size: 13 }) : h(CopyIcon, { size: 13 }),
                  h("span", null, copied ? t("hero.copied") : t("hero.copy")),
                ),
              ),
            ),
          );

          function actionButton(action, Icon, extraClass = "") {
            const isPending = pending === action;
            const labels = {
              start: "actions.start",
              stop: "actions.stop",
              restart: "actions.restart",
            };
            return h(
              "button",
              {
                type: "button",
                className: `ovm-btn ${extraClass}${action === "start" ? " ovm-btn-primary" : ""}`,
                disabled: action === "start" ? !canStart : action === "stop" ? !canStop : !canRestart,
                "aria-busy": isPending ? "true" : undefined,
                onClick: () => {
                  void mutate(action);
                },
              },
              isPending ? h(Spinner, { size: 12 }) : h(Icon, { size: 14 }),
              h("span", null, isPending ? t(`pending.${action}`) : t(labels[action])),
            );
          }

          const actions = h(
            "div",
            { className: "ovm-actions", role: "group", "aria-label": t("actions.label") },
            actionButton("start", PlayIcon, "ovm-btn-primary"),
            actionButton("stop", StopIcon, "ovm-btn-stop"),
            actionButton("restart", RestartIcon),
            h("span", { className: "ovm-actions-note" }, t("actions.note")),
          );

          const installed = Boolean(status && status.installed);
          const uvReady = Boolean(status && status.uvAvailable);
          const latestVersion =
            status && typeof status.latestVersion === "string" && status.latestVersion
              ? status.latestVersion
              : null;
          const updateAvailable = Boolean(status && status.updateAvailable === true && latestVersion);
          const releaseCheckedAt = status && status.updateCheckedAt ? formatTime(status.updateCheckedAt) : "";
          const installedLabel = !status
            ? t("state.checking")
            : installed
              ? `${t("packages.installed")}${status.installedVersion ? ` · v${status.installedVersion}` : ""}`
              : t("packages.notInstalled");
          const latestLabel = latestVersion
            ? `${t(updateAvailable ? "packages.updateFound" : installed ? "packages.upToDate" : "packages.latest")} · v${latestVersion}`
            : null;
          const uvLabel = `${t("packages.uv")} · ${status ? t(uvReady ? "packages.uvReady" : "packages.uvMissing") : t("state.checking")}`;
          const canInstall =
            !busy &&
            Boolean(status) &&
            !installed &&
            uvReady &&
            currentState !== "running" &&
            currentState !== "degraded";
          const canUpdate = !busy && Boolean(status) && installed && uvReady;
          const canUninstall = canUpdate;
          const installBlockedByService = !installed && (currentState === "running" || currentState === "degraded");
          const packageHint = status && !uvReady ? t("packages.uvHelp") : installBlockedByService ? t("packages.runningBlock") : t("packages.note");
          const packageHintWarn = Boolean(status && (!uvReady || installBlockedByService));

          function packageButton(action, Icon, extraClass, enabled) {
            const isPending = pending === action;
            return h(
              "button",
              {
                type: "button",
                className: `ovm-btn ${extraClass}`,
                disabled: !enabled,
                "aria-busy": isPending ? "true" : undefined,
                onClick: () => {
                  if (pendingRef.current === null) setConfirming(action);
                },
              },
              isPending ? h(Spinner, { size: 12 }) : h(Icon, { size: 14 }),
              h(
                "span",
                null,
                isPending
                  ? t(`pending.${action}`)
                  : action === "update" && latestVersion
                    ? t("packages.updateTo").replace("{version}", latestVersion)
                    : t(`packages.${action}`),
              ),
            );
          }

          const confirmingTitleId = confirming ? `ovm-confirm-title-${confirming}` : undefined;
          const confirmingTitle = confirming
            ? confirming === "update" && latestVersion
              ? t("confirm.update.titleTarget").replace("{version}", latestVersion)
              : t(`confirm.${confirming}.title`)
            : "";
          const confirmation =
            confirming && PACKAGE_ACTIONS.includes(confirming)
              ? h(
                  "div",
                  {
                    className: `ovm-confirm${confirming === "uninstall" ? " danger" : ""}`,
                    role: "alertdialog",
                    "aria-labelledby": confirmingTitleId,
                    "aria-describedby": confirming ? `ovm-confirm-desc-${confirming}` : undefined,
                  },
                  h(
                    "div",
                    { className: "ovm-confirm-copy" },
                    h("strong", { id: confirmingTitleId }, confirmingTitle),
                    h("p", { id: confirming ? `ovm-confirm-desc-${confirming}` : undefined }, t(`confirm.${confirming}.desc`)),
                  ),
                  h(
                    "div",
                    { className: "ovm-confirm-actions", role: "group", "aria-label": t("confirm.label") },
                    h(
                      "button",
                      {
                        type: "button",
                        className: "ovm-btn ovm-btn-small ovm-btn-ghost",
                        disabled: busy,
                        onClick: () => setConfirming(null),
                      },
                      t("confirm.cancel"),
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        className: `ovm-btn ovm-btn-small ${confirming === "uninstall" ? "ovm-btn-danger" : "ovm-btn-primary"}`,
                        disabled: busy,
                        onClick: () => {
                          void mutate(confirming);
                        },
                      },
                      t("confirm.confirm"),
                    ),
                  ),
                )
              : null;

          const packageCard = h(
            "section",
            { className: "ovm-card ovm-package-card", "aria-labelledby": "ovm-package-title" },
            h(
              "div",
              { className: "ovm-card-head" },
              h(
                "div",
                null,
                h("h3", { id: "ovm-package-title" }, t("packages.title")),
                h("p", { className: "ovm-card-sub" }, t("packages.subtitle")),
              ),
              h(
                "div",
                { className: "ovm-package-status" },
                h(
                  "span",
                  { className: `ovm-pill${installed ? " ok" : ""}` },
                  installed ? h("span", { className: "ovm-dot", "aria-hidden": true }) : null,
                  h("span", null, installedLabel),
                ),
                latestLabel
                  ? h(
                      "span",
                      { className: `ovm-pill${updateAvailable ? " update" : installed ? " ok" : ""}` },
                      updateAvailable ? h("span", { className: "ovm-dot", "aria-hidden": true }) : null,
                      h("span", null, latestLabel),
                    )
                  : null,
                h("span", { className: `ovm-pill${status && uvReady ? " ok" : status ? " warn" : ""}` }, uvLabel),
              ),
            ),
            updateAvailable
              ? h(
                  "div",
                  { className: "ovm-update-banner", role: "status", "aria-live": "polite" },
                  h("span", { className: "ovm-update-icon", "aria-hidden": true }, h(UpdateIcon, { size: 16 })),
                  h(
                    "div",
                    { className: "ovm-update-copy" },
                    h("strong", null, `${t("packages.updateFound")} · v${latestVersion}`),
                    h(
                      "p",
                      null,
                      t("packages.updateFoundDesc").replace(
                        "{current}",
                        `v${status.installedVersion ?? t("details.none")}`,
                      ),
                    ),
                  ),
                )
              : null,
            h(
              "div",
              { className: "ovm-package-actions", role: "group", "aria-label": t("packages.title") },
              packageButton("install", InstallIcon, "ovm-btn-primary", canInstall),
              packageButton("update", UpdateIcon, updateAvailable ? "ovm-btn-primary" : "", canUpdate),
              packageButton("uninstall", UninstallIcon, "ovm-btn-stop", canUninstall),
            ),
            h("p", { className: `ovm-package-note${packageHintWarn ? " warn" : ""}` }, packageHint),
            status && status.updateCheckError
              ? h(
                  "p",
                  { className: "ovm-release-meta warn", title: String(status.updateCheckError) },
                  t("packages.checkFailed"),
                )
              : releaseCheckedAt
                ? h(
                    "p",
                    { className: "ovm-release-meta" },
                    t("packages.checkedAt").replace("{time}", releaseCheckedAt),
                  )
                : null,
            confirmation,
          );

          const healthCard = h(
            "section",
            { className: "ovm-card", "aria-labelledby": "ovm-checks-title" },
            h(
              "div",
              { className: "ovm-card-head" },
              h(
                "div",
                null,
                h("h3", { id: "ovm-checks-title" }, t("checks.title")),
                h("p", { className: "ovm-card-sub" }, t("checks.subtitle")),
              ),
            ),
            h(
              "div",
              { className: "ovm-checks" },
              checkRows.map((row) =>
                h(
                  "div",
                  { className: `ovm-check ${row.tone}`, key: row.field },
                  h(
                    "div",
                    { className: "ovm-check-left" },
                    h(
                      "span",
                      { className: "ovm-check-icon", "aria-hidden": true },
                      row.tone === "passed"
                        ? h(CheckIcon, { size: 13 })
                        : row.tone === "failed"
                          ? h(FailIcon, { size: 13 })
                          : h(IdleIcon, { size: 11 }),
                    ),
                    h("span", { className: "ovm-check-name" }, row.label),
                  ),
                  h("span", { className: "ovm-check-state" }, row.state),
                ),
              ),
            ),
          );

          const detailsCard = h(
            "section",
            { className: "ovm-card", "aria-labelledby": "ovm-details-title" },
            h(
              "div",
              { className: "ovm-card-head" },
              h("div", null, h("h3", { id: "ovm-details-title" }, t("details.title"))),
            ),
            h(
              "dl",
              { className: "ovm-detail-grid" },
              [
                ["details.version", versionValue],
                ["details.auth", authValue],
                ["details.pid", pidValue],
                ["details.checked", checkedValue],
              ].map(([labelKey, value]) =>
                h(
                  "div",
                  { className: "ovm-detail", key: labelKey },
                  h("dt", null, t(labelKey)),
                  h("dd", null, value),
                ),
              ),
            ),
          );

          const logsCard = h(
            "section",
            { className: "ovm-card ovm-logs-card", "aria-labelledby": "ovm-logs-title" },
            h(
              "div",
              { className: "ovm-card-head" },
              h(
                "div",
                null,
                h("h3", { id: "ovm-logs-title" }, t("logs.title")),
                h("p", { className: "ovm-card-sub" }, t("logs.subtitle")),
              ),
            ),
            h(
              "div",
              { className: "ovm-log-meta" },
              h("span", { className: "ovm-log-file" }, logName),
              h("span", null, logUpdated ? `${t("logs.updated")} ${logUpdated}` : ""),
            ),
            logLines.length > 0
              ? h(
                  "pre",
                  { className: "ovm-logbox", ref: logBoxRef, tabIndex: 0, "aria-label": t("logs.title") },
                  logLines.map((line, index) =>
                    h("span", { key: index, className: `ovm-logline ${lineTone(String(line))}` }, String(line)),
                  ),
                )
              : h("div", { className: "ovm-logempty" }, t("logs.empty")),
          );

          const content = h(
            "main",
            { className: "ovm-container" },
            header,
            errorBanner,
            noticeBanner,
            hero,
            actions,
            packageCard,
            h(
              "div",
              { className: "ovm-grid" },
              h("div", { className: "ovm-stack" }, healthCard, detailsCard),
              logsCard,
            ),
            h("p", { className: "ovm-footer" }, t("footer.note")),
          );

          return h(
            "div",
            { className: "ovm-page" },
            h("style", null, CSS),
            content,
          );
        }

        disposers.push(
          ctx.slots.inject("main", () =>
            ctx.slots.register({ name: "main", key: KEY, locale: NS }, MainView),
          ),
        );
        disposers.push(
          ctx.slots.inject("sidebar.panellist", () =>
            ctx.slots.register(
              {
                name: "sidebar.panellist",
                id: KEY,
                order: 8,
                label: () => ctx.locale.bind(NS)("nav.label"),
                locale: NS,
              },
              SidebarIcon,
            ),
          ),
        );

        return () => {
          for (let index = disposers.length - 1; index >= 0; index -= 1) {
            try {
              disposers[index]();
            } catch {
              // Disposal must continue even if one optional registration is already gone.
            }
          }
        };
      },
    };

    return returnObject;
  },
});
