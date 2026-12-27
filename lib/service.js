/**
 * OpenViking local service supervisor used by both the HTTP route and the
 * agent tool.  It intentionally only understands the local Windows install
 * layout created by `uv tool install openviking`.
 */
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

export const SERVICE_ACTIONS = Object.freeze([
  "status",
  "start",
  "stop",
  "restart",
  "logs",
  "install",
  "update",
  "uninstall",
]);

const PACKAGE_NAME = "openviking";
const UV_TIMEOUT_MS = 300000;
const RELEASE_INDEX_URL = "https://pypi.org/pypi/openviking/json";
const RELEASE_CHECK_TIMEOUT_MS = 5000;
const RELEASE_CHECK_TTL_MS = 6 * 60 * 60 * 1000;
const RELEASE_FAILURE_TTL_MS = 60 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Compare two PEP 440-style OpenViking release versions. Local version labels
 * are ignored, as in the packaging specification. Returns -1, 0, 1, or null
 * when a string cannot be interpreted safely.
 */
export function compareVersions(left, right) {
  function parse(value) {
    if (typeof value !== "string") return null;
    const text = value.trim();
    const match = text.match(
      /^v?(\d+(?:\.\d+)*)(?:[-._]?(a|alpha|b|beta|c|rc|pre|preview)[-._]?(\d*))?(?:[-._]?post[-._]?(\d*))?(?:[-._]?dev[-._]?(\d*))?(?:\+[0-9a-z]+(?:[.-][0-9a-z]+)*)?$/i,
    );
    if (!match) return null;
    const aliases = { a: "a", alpha: "a", b: "b", beta: "b", c: "rc", rc: "rc", pre: "rc", preview: "rc" };
    return {
      release: match[1].split(".").map(Number),
      preStage: match[2] ? aliases[match[2].toLowerCase()] : null,
      preNumber: match[2] ? Number(match[3] || 0) : null,
      post: match[4] === undefined ? null : Number(match[4] || 0),
      dev: match[5] === undefined ? null : Number(match[5] || 0),
    };
  }

  const a = parse(left);
  const b = parse(right);
  if (!a || !b) return null;
  const sign = (value) => (value < 0 ? -1 : value > 0 ? 1 : 0);
  const length = Math.max(a.release.length, b.release.length);
  for (let index = 0; index < length; index += 1) {
    const compared = sign((a.release[index] ?? 0) - (b.release[index] ?? 0));
    if (compared !== 0) return compared;
  }
  const stage = (version) =>
    version.preStage !== null
      ? { a: -3, b: -2, rc: -1 }[version.preStage]
      : version.post !== null
        ? 1
        : version.dev !== null
          ? -4
          : 0;
  const stageDifference = sign(stage(a) - stage(b));
  if (stageDifference !== 0) return stageDifference;
  if (a.preStage !== null) {
    const compared = sign(a.preNumber - b.preNumber);
    if (compared !== 0) return compared;
  }
  const postDifference = sign((a.post ?? -1) - (b.post ?? -1));
  if (postDifference !== 0) return postDifference;
  if ((a.dev === null) !== (b.dev === null)) return a.dev === null ? 1 : -1;
  if (a.dev !== null) {
    const compared = sign(a.dev - b.dev);
    if (compared !== 0) return compared;
  }
  return 0;
}

export function isNewerVersion(candidate, current) {
  const compared = compareVersions(candidate, current);
  return compared !== null && compared > 0;
}

function runFile(file, args, options = {}) {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      {
        windowsHide: true,
        encoding: "utf8",
        maxBuffer: 8 * 1024 * 1024,
        timeout: 8000,
        ...options,
      },
      (error, stdout, stderr) => {
        const timedOut = Boolean(error && error.killed);
        resolve({
          ok: error == null,
          code: error && typeof error.code === "number" ? error.code : error ? 1 : 0,
          stdout: String(stdout ?? ""),
          stderr: String(stderr ?? ""),
          timedOut,
        });
      },
    );
  });
}

function errorResult(action, code, message, extra = {}) {
  return {
    ok: false,
    action,
    changed: false,
    error: { code, message, ...extra },
  };
}

function safeMessage(error) {
  if (error instanceof Error) return error.message;
  return String(error);
}

function tailOutput(result, limit = 700) {
  const combined = [result?.stderr, result?.stdout]
    .map((value) => String(value ?? "").replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
  if (combined.length <= limit) return combined;
  return `…${combined.slice(-limit)}`;
}

function normalizeProbeHost(host) {
  const value = typeof host === "string" && host.trim() ? host.trim() : "127.0.0.1";
  if (value === "0.0.0.0") return "127.0.0.1";
  if (value === "::" || value === "[::]") return "::1";
  return value.replace(/^\[(.*)\]$/, "$1");
}

function makeEndpoint(host, port) {
  const shown = host.includes(":") ? `[${host}]` : host;
  return `http://${shown}:${port}`;
}

async function canConnect(host, port, timeoutMs = 550) {
  return await new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeoutMs, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

async function waitFor(predicate, timeoutMs, intervalMs = 300) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await predicate();
    if (value) return value;
    if (Date.now() >= deadline) return null;
    await sleep(intervalMs);
  }
}

async function fetchJson(url, timeoutMs = 1800) {
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { reachable: true, ok: response.ok, status: response.status, body };
  } catch (error) {
    return { reachable: false, ok: false, status: 0, body: null, error: safeMessage(error) };
  }
}

export function createOpenVikingService(options = {}) {
  const userHome = options.userHome ?? os.homedir();
  const openVikingHome = path.resolve(
    options.homeDir ?? process.env.DSH_OPENVIKING_MANAGER_HOME ?? path.join(userHome, ".openviking"),
  );
  const serverExecutable = path.resolve(
    options.serverExecutable ??
      process.env.DSH_OPENVIKING_MANAGER_BIN ??
      path.join(userHome, ".local", "bin", "openviking-server.exe"),
  );
  const configPath = path.join(openVikingHome, "ov.conf");
  const logsDir = path.join(openVikingHome, "logs");
  const appData = process.env.APPDATA || path.join(userHome, "AppData", "Roaming");
  const installedPackageRoot =
    options.installedPackageRoot ?? path.join(appData, "uv", "tools", "openviking", "Lib", "site-packages");
  const requestedUvExecutable = options.uvExecutable ?? process.env.DSH_OPENVIKING_MANAGER_UV;
  const explicitUvExecutable =
    typeof requestedUvExecutable === "string" && requestedUvExecutable.trim()
      ? requestedUvExecutable.trim()
      : undefined;
  const uvExecutable = path.resolve(
    explicitUvExecutable ?? path.join(userHome, ".local", "bin", process.platform === "win32" ? "uv.exe" : "uv"),
  );
  const uvTimeoutMs = Number.isFinite(options.uvTimeoutMs) ? options.uvTimeoutMs : UV_TIMEOUT_MS;
  const systemRoot = process.env.SystemRoot || process.env.WINDIR || "C:\\Windows";
  const powershell = path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const taskkill = path.join(systemRoot, "System32", "taskkill.exe");
  const netstat = path.join(systemRoot, "System32", "netstat.exe");
  const releaseCheckTtlMs =
    Number.isFinite(options.releaseCheckTtlMs) && options.releaseCheckTtlMs >= 0
      ? options.releaseCheckTtlMs
      : RELEASE_CHECK_TTL_MS;
  const releaseFailureTtlMs =
    Number.isFinite(options.releaseFailureTtlMs) && options.releaseFailureTtlMs >= 0
      ? options.releaseFailureTtlMs
      : RELEASE_FAILURE_TTL_MS;
  const releaseCheckTimeoutMs =
    Number.isFinite(options.releaseCheckTimeoutMs) && options.releaseCheckTimeoutMs > 0
      ? options.releaseCheckTimeoutMs
      : RELEASE_CHECK_TIMEOUT_MS;

  let acting = null;
  let serialTail = Promise.resolve();
  let releaseCache = null;
  let releaseFailure = null;
  let releasePending = null;
  // Optional seams used by the unit tests to exercise package maintenance
  // against a live test server without stopping an unrelated process.
  const stopServiceForPackage = options.stopServiceForPackage ?? stopLocked;
  const restoreServiceForPackage = options.restoreServiceForPackage ?? restoreService;

  function nowMs() {
    try {
      const value = typeof options.now === "function" ? options.now() : Date.now();
      const number = value instanceof Date ? value.getTime() : Number(value);
      return Number.isFinite(number) ? number : Date.now();
    } catch {
      return Date.now();
    }
  }

  function releaseErrorSummary(error) {
    const message = safeMessage(error).replace(/\s+/g, " ").trim();
    return message ? message.slice(0, 240) : "The latest OpenViking version could not be checked.";
  }

  async function fetchLatestRelease() {
    if (typeof options.fetchLatestVersion === "function") {
      const value = await options.fetchLatestVersion();
      if (typeof value !== "string") throw new Error("The version source did not return a version string.");
      return value.trim();
    }
    const response = await fetchJson(
      typeof options.releaseIndexUrl === "string" && options.releaseIndexUrl.trim()
        ? options.releaseIndexUrl.trim()
        : RELEASE_INDEX_URL,
      releaseCheckTimeoutMs,
    );
    if (!response.reachable) {
      throw new Error(/timeout|timed out|abort/i.test(response.error ?? "")
        ? "PyPI did not respond in time."
        : "Could not reach PyPI to check for a newer OpenViking version.");
    }
    if (!response.ok) throw new Error(`PyPI returned HTTP ${response.status}.`);
    const version = response.body?.info?.version;
    if (typeof version !== "string" || !version.trim()) {
      throw new Error("PyPI did not return a latest OpenViking version.");
    }
    return version.trim();
  }

  /**
   * Read-only latest-release lookup. Successful results are cached for six
   * hours per service instance; failures use a short retry window so the
   * 15-second UI poll never becomes a request storm. Explicit refreshes bypass
   * the cache. A previous successful result is kept for display if a later
   * refresh fails.
   */
  async function checkLatestRelease(force = false) {
    if (releasePending) return await releasePending;
    const now = nowMs();
    if (!force) {
      if (releaseCache && now < releaseCache.expiresAt) return;
      if (releaseFailure && now < releaseFailure.expiresAt) return;
    }
    const pending = (async () => {
      try {
        const version = await fetchLatestRelease();
        if (!version) throw new Error("PyPI returned an empty OpenViking version.");
        if (compareVersions(version, version) === null) {
          throw new Error("PyPI returned an OpenViking version that could not be compared safely.");
        }
        const checkedAtMs = nowMs();
        releaseCache = { version, checkedAtMs, expiresAt: checkedAtMs + releaseCheckTtlMs };
        releaseFailure = null;
      } catch (error) {
        releaseFailure = {
          message: releaseErrorSummary(error),
          expiresAt: nowMs() + releaseFailureTtlMs,
        };
      }
    })();
    releasePending = pending;
    try {
      await pending;
    } finally {
      if (releasePending === pending) releasePending = null;
    }
  }

  function releaseFields(installedVersion) {
    const latestVersion = releaseCache?.version ?? null;
    return {
      latestVersion,
      updateAvailable: Boolean(
        latestVersion && installedVersion && isNewerVersion(latestVersion, installedVersion),
      ),
      updateCheckedAt: releaseCache ? new Date(releaseCache.checkedAtMs).toISOString() : null,
      updateCheckError: releaseFailure?.message ?? null,
    };
  }

  function findUvExecutable() {
    const isFile = (candidate) => {
      try {
        return fs.statSync(candidate).isFile();
      } catch {
        return false;
      }
    };
    if (isFile(uvExecutable)) return uvExecutable;
    // An explicitly configured path is authoritative. Otherwise, as a
    // convenience, accept uv from PATH (the plugin otherwise assumes uv's
    // default per-user install location).
    if (explicitUvExecutable !== undefined) return null;
    // Only real executables are returned: execFile cannot launch .cmd/.bat
    // wrappers on Windows without a shell, and no shell is needed here.
    const names = process.platform === "win32" ? ["uv.exe"] : ["uv"];
    for (const directory of String(process.env.PATH ?? "").split(path.delimiter)) {
      if (!directory) continue;
      for (const name of names) {
        const candidate = path.join(directory, name);
        if (isFile(candidate)) return candidate;
      }
    }
    return null;
  }

  function serialize(task) {
    const run = serialTail.then(task, task);
    serialTail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function readConfig() {
    let present = false;
    let valid = false;
    let host = "127.0.0.1";
    let port = 1933;
    let error = null;
    try {
      const raw = fs.readFileSync(configPath, "utf8").replace(/^\uFEFF/, "");
      present = true;
      const parsed = JSON.parse(raw);
      valid = true;
      const server = parsed && typeof parsed === "object" ? parsed.server : undefined;
      if (server && typeof server === "object") {
        if (typeof server.host === "string" && server.host.trim()) host = server.host.trim();
        const candidate = typeof server.port === "string" ? Number(server.port) : server.port;
        if (Number.isInteger(candidate) && candidate > 0 && candidate < 65536) port = candidate;
      }
    } catch (caught) {
      if (caught && caught.code !== "ENOENT") error = safeMessage(caught);
    }
    return { present, valid, host, port, error };
  }

  function readInstalledVersion() {
    try {
      const match = fs
        .readdirSync(installedPackageRoot)
        .find((name) => /^openviking-.*\.dist-info$/i.test(name));
      if (!match) return null;
      const metadata = fs.readFileSync(path.join(installedPackageRoot, match, "METADATA"), "utf8");
      const line = metadata.split(/\r?\n/).find((entry) => /^Version:\s*/i.test(entry));
      if (line) return line.replace(/^Version:\s*/i, "").trim();
      const versionMatch = match.match(/^openviking-(.+?)\.dist-info$/i);
      return versionMatch ? versionMatch[1] : null;
    } catch {
      return null;
    }
  }

  async function readListenersFromNetstat(port) {
    const result = await runFile(netstat, ["-ano"], { timeout: 4000 });
    if (!result.ok) return [];
    const pids = new Set();
    for (const line of result.stdout.split(/\r?\n/)) {
      const fields = line.trim().split(/\s+/);
      if (fields.length < 5 || fields[0].toUpperCase() !== "TCP") continue;
      if (fields[3].toUpperCase() !== "LISTENING") continue;
      const cut = fields[1].lastIndexOf(":");
      if (cut < 0) continue;
      const localPort = Number(fields[1].slice(cut + 1));
      const owner = Number(fields[4]);
      if (localPort === port && Number.isInteger(owner) && owner > 0) pids.add(owner);
    }
    return [...pids];
  }

  async function readListenersFromPowershell(port) {
    const script = [
      "$ProgressPreference='SilentlyContinue'",
      `$p=@(Get-NetTCPConnection -LocalPort ${Number(port)} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess)`,
      "($p | Sort-Object -Unique) -join ','",
    ].join("; ");
    const result = await runFile(
      powershell,
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script],
      { timeout: 5000 },
    );
    if (!result.ok) return [];
    return [
      ...new Set(
        result.stdout
          .split(/[\s,]+/)
          .map((value) => Number(value))
          .filter((value) => Number.isInteger(value) && value > 0),
      ),
    ];
  }

  async function getListenerPids(port, fallbackToPowerShell = true) {
    const viaNetstat = await readListenersFromNetstat(port);
    if (viaNetstat.length > 0 || !fallbackToPowerShell) return viaNetstat;
    return await readListenersFromPowershell(port);
  }

  async function readProcessTable() {
    const script = [
      "$ProgressPreference='SilentlyContinue'",
      "$items=@(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,ExecutablePath,CommandLine)",
      "ConvertTo-Json -InputObject $items -Compress -Depth 3",
    ].join("; ");
    const result = await runFile(
      powershell,
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script],
      { timeout: 7000 },
    );
    if (!result.ok || !result.stdout.trim()) return [];
    try {
      const parsed = JSON.parse(result.stdout);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      return items.map((item) => ({
        pid: Number(item.ProcessId),
        parentPid: Number(item.ParentProcessId),
        name: typeof item.Name === "string" ? item.Name : "",
        executablePath: typeof item.ExecutablePath === "string" ? item.ExecutablePath : "",
        commandLine: typeof item.CommandLine === "string" ? item.CommandLine : "",
      }));
    } catch {
      return [];
    }
  }

  function isOpenVikingProcess(processInfo) {
    if (!processInfo) return false;
    const name = processInfo.name.toLowerCase();
    const lower = `${processInfo.executablePath} ${processInfo.commandLine}`.toLowerCase().replaceAll("/", "\\");
    return (
      name === "openviking-server.exe" ||
      lower.includes("openviking-server") ||
      lower.includes("\\uv\\tools\\openviking\\") ||
      lower.includes("\\appdata\\roaming\\uv\\tools\\openviking\\")
    );
  }

  function resolveStopRoots(listenerPids, processTable) {
    const map = new Map(processTable.map((item) => [item.pid, item]));
    const roots = [];
    let verified = false;
    for (const listenerPid of listenerPids) {
      let current = map.get(listenerPid) ?? null;
      let root = listenerPid;
      let chainVerified = isOpenVikingProcess(current);
      for (let depth = 0; current && depth < 8; depth += 1) {
        const parent = map.get(current.parentPid);
        if (!parent) break;
        const parentName = parent.name.toLowerCase();
        const allowedName = parentName === "python.exe" || parentName === "conhost.exe" || parentName === "openviking-server.exe";
        if (!allowedName && !isOpenVikingProcess(parent)) break;
        if (isOpenVikingProcess(parent)) chainVerified = true;
        current = parent;
        root = parent.pid;
      }
      if (chainVerified) {
        verified = true;
        roots.push(root);
      }
    }
    return { roots: [...new Set(roots)], verified };
  }

  async function probeOnce() {
    const config = readConfig();
    const host = normalizeProbeHost(config.host);
    const port = config.port;
    const endpoint = makeEndpoint(host, port);
    const tcpOpen = await canConnect(host, port, 550);
    let health = { reachable: false, ok: false, status: 0, body: null };
    let ready = { reachable: false, ok: false, status: 0, body: null };
    if (tcpOpen) {
      [health, ready] = await Promise.all([
        fetchJson(`${endpoint}/health`, 1800),
        fetchJson(`${endpoint}/ready`, 2200),
      ]);
    }
    const healthBody = health.body && typeof health.body === "object" ? health.body : null;
    const readyBody = ready.body && typeof ready.body === "object" ? ready.body : null;
    const recognized =
      tcpOpen &&
      health.ok &&
      healthBody !== null &&
      typeof healthBody.version === "string" &&
      typeof healthBody.healthy === "boolean" &&
      typeof healthBody.status === "string";
    const healthOk = recognized && healthBody.healthy === true && healthBody.status === "ok";
    const readyOk = recognized && ready.ok && readyBody !== null && readyBody.status === "ready";
    let state = "stopped";
    if (tcpOpen) state = !recognized ? "conflict" : healthOk && readyOk ? "running" : "degraded";
    const rawChecks = readyBody && readyBody.checks && typeof readyBody.checks === "object" ? readyBody.checks : {};
    const checks = {
      api: healthOk,
      filesystem: Boolean(recognized && rawChecks.agfs && rawChecks.agfs.status === "ok"),
      database: recognized && rawChecks.vectordb === "ok",
      embedding: recognized && rawChecks.embedding === "ok",
    };
    return {
      config,
      host,
      port,
      endpoint,
      tcpOpen,
      recognized,
      healthOk,
      readyOk,
      state,
      version: recognized && typeof healthBody.version === "string" ? healthBody.version : null,
      authMode: recognized && typeof healthBody.auth_mode === "string" ? healthBody.auth_mode : null,
      readyStatus: recognized && readyBody && typeof readyBody.status === "string" ? readyBody.status : null,
      checks,
    };
  }

  async function buildStatus(probe = null) {
    const current = probe ?? (await probeOnce());
    let listenerPids = [];
    if (current.tcpOpen) listenerPids = await getListenerPids(current.port, true);
    const installedVersion = readInstalledVersion();
    return {
      checkedAt: new Date().toISOString(),
      state: current.state,
      busy: acting,
      endpoint: current.endpoint,
      host: current.host,
      port: current.port,
      running: current.state === "running",
      portOpen: current.tcpOpen,
      healthy: current.healthOk,
      ready: current.readyOk,
      version: current.version,
      installedVersion,
      ...releaseFields(installedVersion),
      installed: installedVersion !== null,
      uvAvailable: findUvExecutable() !== null,
      authMode: current.authMode,
      readyStatus: current.readyStatus,
      pid: listenerPids.length > 0 ? listenerPids[0] : null,
      listenerPids,
      checks: current.checks,
      configuration: {
        present: current.config.present,
        valid: current.config.valid,
        error: current.config.error,
      },
      paths: {
        home: openVikingHome,
        config: configPath,
        serverExecutable,
        uv: findUvExecutable() ?? uvExecutable,
      },
      binaryPresent: fs.existsSync(serverExecutable),
    };
  }

  function readRecentLogs(limit = 24) {
    let wanted = Number(limit);
    if (!Number.isFinite(wanted)) wanted = 24;
    wanted = Math.max(1, Math.min(80, Math.trunc(wanted)));
    try {
      if (!fs.existsSync(logsDir)) return { lines: [], logFile: null, updatedAt: null };
      const files = fs
        .readdirSync(logsDir)
        .filter((name) => /\.log$/i.test(name))
        .map((name) => {
          const fullPath = path.join(logsDir, name);
          try {
            const stat = fs.statSync(fullPath);
            return stat.isFile() ? { fullPath, name, size: stat.size, mtimeMs: stat.mtimeMs } : null;
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
      if (files.length === 0) return { lines: [], logFile: null, updatedAt: null };
      const chosen = files.find((file) => file.size > 0) ?? files[0];
      const bytesToRead = Math.min(chosen.size, 96 * 1024);
      if (bytesToRead <= 0) {
        return { lines: [], logFile: chosen.fullPath, updatedAt: new Date(chosen.mtimeMs).toISOString() };
      }
      const fd = fs.openSync(chosen.fullPath, "r");
      let text = "";
      try {
        const buffer = Buffer.alloc(bytesToRead);
        const bytesRead = fs.readSync(fd, buffer, 0, bytesToRead, chosen.size - bytesToRead);
        text = buffer.subarray(0, bytesRead).toString("utf8");
      } finally {
        fs.closeSync(fd);
      }
      if (chosen.size > bytesToRead) {
        const firstBreak = text.search(/\r?\n/);
        if (firstBreak >= 0) text = text.slice(firstBreak + 1);
      }
      const ansiPattern = /\u001b\[[0-?]*[ -/]*[@-~]/g;
      const allLines = text
        .replace(ansiPattern, "")
        .replace(/\u0000/g, "")
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0)
        .map((line) => (line.length > 700 ? `${line.slice(0, 700)}…` : line));
      return {
        lines: allLines.slice(-wanted),
        logFile: chosen.fullPath,
        updatedAt: new Date(chosen.mtimeMs).toISOString(),
      };
    } catch (error) {
      return { lines: [], logFile: null, updatedAt: null, error: safeMessage(error) };
    }
  }

  async function invokeUv(args, execOptions = {}) {
    const executable = findUvExecutable();
    if (!executable) {
      return { ok: false, code: 1, stdout: "", stderr: "uv executable was not found" };
    }
    const runner =
      options.runUv ??
      ((commandArgs, commandOptions) => runFile(executable, commandArgs, { ...commandOptions, ...execOptions }));
    try {
      const result = await runner(args, { timeout: uvTimeoutMs });
      return {
        ok: Boolean(result && result.ok),
        code: Number.isInteger(result?.code) ? result.code : result?.ok ? 0 : 1,
        stdout: String(result?.stdout ?? ""),
        stderr: String(result?.stderr ?? ""),
        timedOut: Boolean(result?.timedOut),
      };
    } catch (error) {
      return { ok: false, code: 1, stdout: "", stderr: safeMessage(error), timedOut: false };
    }
  }

  function uvFailure(code, verb, result) {
    const details = tailOutput(result);
    const reason = result.timedOut
      ? `uv ${verb} timed out after ${Math.round(uvTimeoutMs / 1000)} seconds.`
      : details || `uv ${verb} exited with code ${result.code}.`;
    return errorResult(code, code, `OpenViking ${verb} failed: ${reason}`);
  }

  async function restoreService(wasActive) {
    if (!wasActive) return null;
    try {
      return await startLocked();
    } catch (error) {
      return errorResult("start", "START_FAILED", safeMessage(error));
    }
  }

  async function installLocked() {
    const installedVersion = readInstalledVersion();
    if (installedVersion) {
      return {
        ok: true,
        action: "install",
        changed: false,
        alreadyInstalled: true,
        installedVersion,
        status: await buildStatus(),
      };
    }
    const before = await probeOnce();
    if (before.recognized && (before.state === "running" || before.state === "degraded")) {
      return {
        ...errorResult(
          "install",
          "SERVICE_RUNNING",
          "OpenViking is running from an unmanaged installation. Stop it before installing the uv-managed copy.",
        ),
        status: await buildStatus(before),
      };
    }
    if (!findUvExecutable()) {
      return {
        ...errorResult(
          "install",
          "UV_MISSING",
          "uv was not found. Install uv or set DSH_OPENVIKING_MANAGER_UV to the uv executable.",
        ),
        status: await buildStatus(before),
      };
    }
    const result = await invokeUv(["tool", "install", PACKAGE_NAME]);
    if (!result.ok) {
      return { ...uvFailure("INSTALL_FAILED", "installation", result), action: "install", status: await buildStatus() };
    }
    const version = readInstalledVersion();
    if (!version) {
      return {
        ...errorResult(
          "install",
          "INSTALL_FAILED",
          "uv reported success, but the installed OpenViking version could not be found in the expected Windows tool layout.",
        ),
        status: await buildStatus(),
      };
    }
    return {
      ok: true,
      action: "install",
      changed: true,
      installedVersion: version,
      output: tailOutput(result),
      status: await buildStatus(),
    };
  }

  async function updateLocked() {
    const previousVersion = readInstalledVersion();
    if (!previousVersion) {
      return {
        ...errorResult("update", "NOT_INSTALLED", "OpenViking is not installed as a uv tool, so there is nothing to update."),
        status: await buildStatus(),
      };
    }
    if (!findUvExecutable()) {
      return {
        ...errorResult(
          "update",
          "UV_MISSING",
          "uv was not found. Install uv or set DSH_OPENVIKING_MANAGER_UV to the uv executable.",
        ),
        status: await buildStatus(),
      };
    }
    const before = await probeOnce();
    const wasActive = before.recognized && (before.state === "running" || before.state === "degraded");
    if (wasActive) {
      const stopped = await stopServiceForPackage();
      if (!stopped.ok) return { ...stopped, action: "update" };
    }
    // `uv tool upgrade` refuses to move a tool whose receipt has an exact pin
    // (for example `openviking==0.5.10`); `tool install --upgrade` replaces that
    // requirement with an unconstrained one and upgrades it in place.
    const result = await invokeUv(["tool", "install", "--upgrade", PACKAGE_NAME]);
    if (!result.ok) {
      const restored = await restoreServiceForPackage(wasActive);
      let message = uvFailure("UPDATE_FAILED", "update", result).error.message;
      if (restored && !restored.ok) {
        message += ` The previous service could not be restarted: ${restored.error?.message ?? "unknown error"}`;
      }
      return {
        ...errorResult("update", "UPDATE_FAILED", message),
        previousVersion,
        serviceRestored: restored ? Boolean(restored.ok) : undefined,
        status: await buildStatus(),
      };
    }
    const installedVersion = readInstalledVersion();
    if (!installedVersion) {
      const restored = await restoreServiceForPackage(wasActive);
      return {
        ...errorResult(
          "update",
          "UPDATE_FAILED",
          `uv reported success, but the installed version changed from ${previousVersion} to an unknown state.${restored && !restored.ok ? " The service could not be restarted." : ""}`,
        ),
        changed: true,
        previousVersion,
        serviceRestored: restored ? Boolean(restored.ok) : undefined,
        status: await buildStatus(),
      };
    }
    if (wasActive) {
      const restarted = await restoreServiceForPackage(true);
      if (!restarted.ok) {
        return {
          ...errorResult(
            "update",
            "RESTART_FAILED",
            `OpenViking was updated, but the service could not be restarted: ${restarted.error?.message ?? "unknown error"}`,
            { causeCode: restarted.error?.code ?? null },
          ),
          changed: previousVersion !== installedVersion,
          previousVersion,
          installedVersion,
          status: restarted.status ?? (await buildStatus()),
        };
      }
    }
    const changed = previousVersion !== installedVersion;
    return {
      ok: true,
      action: "update",
      changed,
      alreadyUpToDate: !changed,
      previousVersion,
      installedVersion,
      output: tailOutput(result),
      status: await buildStatus(),
    };
  }

  async function uninstallLocked() {
    const previousVersion = readInstalledVersion();
    if (!previousVersion) {
      return {
        ok: true,
        action: "uninstall",
        changed: false,
        alreadyUninstalled: true,
        status: await buildStatus(),
      };
    }
    if (!findUvExecutable()) {
      return {
        ...errorResult(
          "uninstall",
          "UV_MISSING",
          "uv was not found. Install uv or set DSH_OPENVIKING_MANAGER_UV to the uv executable.",
        ),
        status: await buildStatus(),
      };
    }
    const before = await probeOnce();
    const wasActive = before.recognized && (before.state === "running" || before.state === "degraded");
    if (wasActive) {
      const stopped = await stopServiceForPackage();
      if (!stopped.ok) return { ...stopped, action: "uninstall" };
    }
    const result = await invokeUv(["tool", "uninstall", PACKAGE_NAME]);
    if (!result.ok) {
      const restored = await restoreServiceForPackage(wasActive);
      let message = uvFailure("UNINSTALL_FAILED", "uninstallation", result).error.message;
      if (restored && !restored.ok) {
        message += ` The service could not be restarted: ${restored.error?.message ?? "unknown error"}`;
      }
      return {
        ...errorResult("uninstall", "UNINSTALL_FAILED", message),
        previousVersion,
        serviceRestored: restored ? Boolean(restored.ok) : undefined,
        status: await buildStatus(),
      };
    }
    const stillInstalled = readInstalledVersion();
    if (stillInstalled) {
      const restored = await restoreServiceForPackage(wasActive);
      return {
        ...errorResult(
          "uninstall",
          "UNINSTALL_FAILED",
          `uv reported success, but OpenViking ${stillInstalled} is still present in the uv tool directory.`,
        ),
        previousVersion,
        serviceRestored: restored ? Boolean(restored.ok) : undefined,
        status: await buildStatus(),
      };
    }
    return {
      ok: true,
      action: "uninstall",
      changed: true,
      previousVersion,
      output: tailOutput(result),
      status: await buildStatus(),
    };
  }

  async function startLocked() {
    const before = await probeOnce();
    if (before.tcpOpen) {
      if (!before.recognized) {
        return errorResult("start", "PORT_CONFLICT", `Port ${before.port} is in use by another service.`);
      }
      const current = await buildStatus(before);
      if (before.state === "running") {
        return { ok: true, changed: false, alreadyRunning: true, status: current };
      }
      return {
        ...errorResult("start", "START_DEGRADED", "OpenViking is listening but is not healthy and ready. Try Restart."),
        status: current,
      };
    }
    if (!before.config.present || !before.config.valid) {
      return errorResult(
        "start",
        "CONFIG_UNAVAILABLE",
        before.config.error
          ? `OpenViking configuration is invalid: ${before.config.error}`
          : "OpenViking configuration was not found.",
      );
    }
    let hasBinary = false;
    try {
      hasBinary = fs.statSync(serverExecutable).isFile();
    } catch {
      hasBinary = false;
    }
    if (!hasBinary) {
      return errorResult("start", "BINARY_MISSING", "The OpenViking server executable was not found.");
    }

    fs.mkdirSync(logsDir, { recursive: true });
    const stamp = new Date()
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d+Z$/, "")
      .replace("T", "-");
    const outPath = path.join(logsDir, `manager-${stamp}.out.log`);
    const errPath = path.join(logsDir, `manager-${stamp}.err.log`);
    let outFd;
    let errFd;
    try {
      outFd = fs.openSync(outPath, "a");
      errFd = fs.openSync(errPath, "a");
    } catch (error) {
      try {
        if (outFd !== undefined) fs.closeSync(outFd);
        if (errFd !== undefined) fs.closeSync(errFd);
      } catch {}
      return errorResult("start", "LOG_OPEN_FAILED", `Cannot open the service log: ${safeMessage(error)}`);
    }

    let child;
    try {
      child = spawn(serverExecutable, [], {
        cwd: openVikingHome,
        env: process.env,
        detached: true,
        windowsHide: true,
        stdio: ["ignore", outFd, errFd],
      });
    } catch (error) {
      return errorResult("start", "START_FAILED", `Could not start OpenViking: ${safeMessage(error)}`);
    } finally {
      try {
        fs.closeSync(outFd);
        fs.closeSync(errFd);
      } catch {}
    }

    let spawnError = null;
    let exitInfo = null;
    child.once("error", (error) => {
      spawnError = error;
    });
    child.once("exit", (code, signal) => {
      exitInfo = { code, signal };
    });
    const startedAt = Date.now();
    child.unref();

    let launched = null;
    const deadline = startedAt + 45000;
    while (Date.now() < deadline) {
      if (spawnError) break;
      const probe = await probeOnce();
      if (probe.state === "running") {
        launched = probe;
        break;
      }
      if (exitInfo && Date.now() - startedAt > 700) break;
      await sleep(380);
    }
    if (!launched) {
      const probe = await probeOnce();
      const status = await buildStatus(probe);
      const details = spawnError
        ? safeMessage(spawnError)
        : exitInfo
          ? `launcher exited with code ${exitInfo.code ?? "unknown"}${exitInfo.signal ? ` (${exitInfo.signal})` : ""}`
          : `the server did not become healthy and ready within 45 seconds`;
      return {
        ...errorResult("start", "START_FAILED", `OpenViking could not be started: ${details}.`, {
          logFile: outPath,
        }),
        status,
      };
    }
    return { ok: true, changed: true, status: await buildStatus(launched), logFile: outPath };
  }

  async function stopLocked() {
    const before = await probeOnce();
    if (!before.tcpOpen) {
      return { ok: true, changed: false, alreadyStopped: true, status: await buildStatus(before) };
    }
    if (!before.recognized) {
      return {
        ...errorResult("stop", "PORT_CONFLICT", `Port ${before.port} is held by another process; refusing to stop it.`),
        status: await buildStatus(before),
      };
    }
    const listenerPids = await getListenerPids(before.port, true);
    if (listenerPids.length === 0) {
      return {
        ...errorResult("stop", "STOP_FAILED", "OpenViking responded but its listening process could not be identified."),
        status: await buildStatus(before),
      };
    }
    const processTable = await readProcessTable();
    const resolved = resolveStopRoots(listenerPids, processTable);
    if (!resolved.verified || resolved.roots.length === 0) {
      return {
        ...errorResult(
          "stop",
          "STOP_UNVERIFIED",
          "OpenViking answered, but its process ancestry could not be verified, so nothing was stopped.",
        ),
        status: await buildStatus(before),
      };
    }
    const roots = resolved.roots;
    let lastKillCode = 0;
    for (const rootPid of roots) {
      if (rootPid === process.pid) continue;
      const killed = await runFile(taskkill, ["/PID", String(rootPid), "/T", "/F"], { timeout: 10000 });
      if (!killed.ok) lastKillCode = killed.code;
    }
    const closed = await waitFor(async () => {
      const stillOpen = await canConnect(before.host, before.port, 350);
      return !stillOpen;
    }, 9000, 300);
    if (!closed) {
      return {
        ...errorResult("stop", "STOP_TIMEOUT", "OpenViking did not release its port in time.", {
          taskkillExitCode: lastKillCode,
        }),
        status: await buildStatus(),
      };
    }
    return { ok: true, changed: true, status: await buildStatus() };
  }

  async function getStatus(refresh = false) {
    await checkLatestRelease(refresh === true);
    return await buildStatus();
  }

  async function execute(action, parameters = {}) {
    const chosen = typeof action === "string" ? action : "";
    if (!SERVICE_ACTIONS.includes(chosen)) {
      return errorResult(chosen || "unknown", "INVALID_ACTION", "Unknown OpenViking service action.");
    }
    if (chosen === "status") {
      try {
        return {
          ok: true,
          action: chosen,
          changed: false,
          status: await getStatus(parameters.refresh === true),
        };
      } catch (error) {
        return errorResult(chosen, "STATUS_FAILED", safeMessage(error));
      }
    }
    if (chosen === "logs") {
      try {
        return { ok: true, action: chosen, changed: false, ...readRecentLogs(parameters.lines) };
      } catch (error) {
        return errorResult(chosen, "LOGS_FAILED", safeMessage(error));
      }
    }
    return await serialize(async () => {
      acting = chosen;
      try {
        if (chosen === "start") {
          const result = await startLocked();
          return { ...result, action: chosen };
        }
        if (chosen === "stop") {
          const result = await stopLocked();
          return { ...result, action: chosen };
        }
        if (chosen === "install") {
          const result = await installLocked();
          return { ...result, action: chosen };
        }
        if (chosen === "update") {
          const result = await updateLocked();
          return { ...result, action: chosen };
        }
        if (chosen === "uninstall") {
          const result = await uninstallLocked();
          return { ...result, action: chosen };
        }
        const stopped = await stopLocked();
        if (!stopped.ok) return { ...stopped, action: chosen, status: stopped.status ?? (await getStatus()) };
        const started = await startLocked();
        const combined = {
          ...started,
          action: chosen,
          changed: Boolean(stopped.changed || started.changed),
        };
        if (!combined.status) combined.status = await getStatus();
        return combined;
      } catch (error) {
        return {
          ...errorResult(chosen, "INTERNAL_ERROR", safeMessage(error)),
          status: await getStatus().catch(() => undefined),
        };
      } finally {
        acting = null;
      }
    });
  }

  return {
    execute,
    getStatus,
    readRecentLogs,
    getPaths() {
      return {
        home: openVikingHome,
        config: configPath,
        logs: logsDir,
        serverExecutable,
        uv: findUvExecutable() ?? uvExecutable,
      };
    },
  };
}

export function renderServiceResult(value) {
  if (!value || typeof value !== "object") return "OpenViking Manager returned no result.";
  if (value.action === "logs") {
    const lines = Array.isArray(value.lines) ? value.lines : [];
    return lines.length > 0
      ? `OpenViking recent logs (${value.logFile ?? "log"}):\n${lines.join("\n")}`
      : "OpenViking has no recent log output.";
  }
  const status = value.status;
  if (!status || typeof status !== "object") {
    if (value.ok === false && value.error && typeof value.error === "object") {
      return `OpenViking ${value.action ?? "operation"} failed (${value.error.code ?? "UNKNOWN"}): ${value.error.message ?? "unknown error"}`;
    }
    return JSON.stringify(value);
  }
  const labels = {
    running: "running normally",
    stopped: "stopped",
    degraded: "running but unhealthy",
    conflict: "port occupied by another process",
  };
  const state = labels[status.state] ?? status.state ?? "unknown";
  const lines = [`OpenViking service: ${state}`];
  lines.push(`Endpoint: ${status.endpoint ?? "unknown"}`);
  lines.push(
    `Version: ${status.version ?? status.installedVersion ?? "unknown"} | Auth mode: ${status.authMode ?? "unknown"} | PID: ${Array.isArray(status.listenerPids) && status.listenerPids.length ? status.listenerPids.join(", ") : "none"}`,
  );
  lines.push(
    `Installed package: ${status.installedVersion ?? "not detected"} | Latest PyPI release: ${status.latestVersion ?? "unknown"}`,
  );
  if (status.updateAvailable === true) {
    lines.push(
      `Update available: ${status.installedVersion} -> ${status.latestVersion}. Review the release notes before updating.`,
    );
  } else if (status.latestVersion && status.installedVersion) {
    lines.push("Up to date: no newer OpenViking release was found.");
  }
  if (status.updateCheckError) {
    lines.push(`Latest-release check: ${status.updateCheckError}`);
  }
  if (status.state !== "stopped" && status.checks && typeof status.checks === "object") {
    lines.push(
      `Checks: API=${status.checks.api ? "ok" : "failed"}, filesystem=${status.checks.filesystem ? "ok" : "failed"}, vector database=${status.checks.database ? "ok" : "failed"}, embeddings=${status.checks.embedding ? "ok" : "failed"}`,
    );
  }
  if (value.changed) {
    lines.push(
      value.ok === false
        ? `Applied action: ${value.action} (the installation state changed, but the operation did not fully complete).`
        : `Completed action: ${value.action}.`,
    );
  }
  if (value.action === "start" && value.alreadyRunning) lines.push("The service was already running; nothing changed.");
  if (value.action === "stop" && value.alreadyStopped) lines.push("The service was already stopped; nothing changed.");
  if (value.action === "install" && value.ok !== false) {
    lines.push(
      value.alreadyInstalled
        ? `OpenViking ${value.installedVersion ?? ""} is already installed; nothing changed.`.replace("  ", " ")
        : `Installed OpenViking ${value.installedVersion ?? status.installedVersion ?? "with uv"}.`,
    );
  }
  if (value.action === "update" && value.ok !== false) {
    lines.push(
      value.alreadyUpToDate
        ? `OpenViking ${value.installedVersion ?? ""} is already up to date; nothing changed.`.replace("  ", " ")
        : `Updated OpenViking: ${value.previousVersion ?? "previous version"} -> ${value.installedVersion ?? status.installedVersion ?? "new version"}.`,
    );
  }
  if (value.action === "uninstall" && value.ok !== false) {
    if (value.alreadyUninstalled) lines.push("OpenViking is not installed as a uv tool; nothing changed.");
    else lines.push(`Uninstalled OpenViking ${value.previousVersion ?? ""} with uv. Configuration and memory data were not removed.`.replace("  ", " "));
  }
  if (value.ok === false && value.error && typeof value.error === "object") {
    lines.push(`Result: failed (${value.error.code ?? "UNKNOWN"}): ${value.error.message ?? "unknown error"}`);
  }
  if (value.serviceRestored === true) lines.push("The previously running service was restored.");
  if (value.serviceRestored === false) lines.push("The previously running service could not be restored.");
  return lines.join("\n");
}
