import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  SERVICE_ACTIONS,
  compareVersions,
  createOpenVikingService,
  isNewerVersion,
  renderServiceResult,
} from "../lib/service.js";

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return server.address().port;
}

async function closeServer(server) {
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
}

async function unusedPort() {
  const probe = net.createServer();
  const port = await listen(probe);
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

function makeHome(config) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "ovm-service-test-"));
  if (config !== undefined) {
    fs.writeFileSync(path.join(home, "ov.conf"), JSON.stringify(config), "utf8");
  }
  return home;
}

function makeService(home, options = {}) {
  return createOpenVikingService({
    homeDir: home,
    userHome: home,
    serverExecutable: path.join(home, "openviking-server.exe"),
    installedPackageRoot: path.join(home, "uv-tool-site-packages"),
    uvExecutable: path.join(home, "uv.exe"),
    fetchLatestVersion: async () => "0.5.10",
    ...options,
  });
}

function mockOpenViking(mode = "running") {
  return http.createServer((request, response) => {
    if (mode === "conflict") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ service: "not-openviking" }));
      return;
    }
    if (request.url === "/health") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          status: mode === "health-failed" ? "error" : "ok",
          healthy: mode !== "health-failed",
          version: "0.5.10",
          auth_mode: "dev",
        }),
      );
      return;
    }
    if (request.url === "/ready") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          status: mode === "degraded" ? "not_ready" : "ready",
          checks: {
            agfs: { status: "ok" },
            vectordb: "ok",
            embedding: mode === "degraded" ? "error" : "ok",
            api_key_manager: "not_configured",
          },
        }),
      );
      return;
    }
    response.writeHead(404).end();
  });
}

function writeFakePackage(root, version) {
  fs.mkdirSync(root, { recursive: true });
  for (const entry of fs.readdirSync(root)) {
    if (/^openviking-.*\.dist-info$/i.test(entry)) {
      fs.rmSync(path.join(root, entry), { recursive: true, force: true });
    }
  }
  if (!version) return;
  const distInfo = path.join(root, `openviking-${version}.dist-info`);
  fs.mkdirSync(distInfo, { recursive: true });
  fs.writeFileSync(
    path.join(distInfo, "METADATA"),
    `Metadata-Version: 2.1\nName: openviking\nVersion: ${version}\n`,
    "utf8",
  );
}

function makePackageService(home, options = {}) {
  const installedPackageRoot = path.join(home, "uv-tool-site-packages");
  fs.mkdirSync(installedPackageRoot, { recursive: true });
  const uvExecutable = options.uvExecutable ?? path.join(home, "uv.exe");
  if (options.withUv !== false) fs.writeFileSync(uvExecutable, "fake uv executable for unit tests", "utf8");
  const calls = [];
  const service = createOpenVikingService({
    homeDir: home,
    userHome: home,
    serverExecutable: path.join(home, "openviking-server.exe"),
    installedPackageRoot,
    uvExecutable,
    fetchLatestVersion: async () => "0.5.10",
    runUv: async (args, runOptions) => {
      calls.push({ args, runOptions });
      if (options.runUv) return options.runUv(args, runOptions);
      return { ok: false, code: 1, stderr: "unexpected uv invocation in this test" };
    },
    ...options.serviceOptions,
  });
  return { service, installedPackageRoot, uvExecutable, calls };
}

test("actions are the documented finite set", () => {
  assert.deepEqual([...SERVICE_ACTIONS], [
    "status",
    "start",
    "stop",
    "restart",
    "logs",
    "install",
    "update",
    "uninstall",
  ]);
});

test("status recognizes a healthy, ready OpenViking without changing it", async () => {
  const server = mockOpenViking("running");
  const port = await listen(server);
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  try {
    const result = await makeService(home).execute("status");
    assert.equal(result.ok, true);
    assert.equal(result.changed, false);
    assert.equal(result.status.state, "running");
    assert.equal(result.status.version, "0.5.10");
    assert.deepEqual(result.status.checks, {
      api: true,
      filesystem: true,
      database: true,
      embedding: true,
    });
    assert.equal(result.status.endpoint, `http://127.0.0.1:${port}`);
  } finally {
    await closeServer(server);
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("a reachable OpenViking with a failed embedding check is degraded", async () => {
  const server = mockOpenViking("degraded");
  const port = await listen(server);
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  try {
    const result = await makeService(home).execute("status");
    assert.equal(result.ok, true);
    assert.equal(result.status.state, "degraded");
    assert.equal(result.status.healthy, true);
    assert.equal(result.status.ready, false);
    assert.equal(result.status.checks.api, true);
    assert.equal(result.status.checks.embedding, false);
  } finally {
    await closeServer(server);
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("an unrelated service on the configured port is reported as a conflict and never stopped", async () => {
  const server = mockOpenViking("conflict");
  const port = await listen(server);
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  try {
    const service = makeService(home);
    const status = await service.execute("status");
    assert.equal(status.status.state, "conflict");
    assert.equal(status.status.version, null);
    assert.deepEqual(status.status.checks, {
      api: false,
      filesystem: false,
      database: false,
      embedding: false,
    });

    const stopped = await service.execute("stop");
    assert.equal(stopped.ok, false);
    assert.equal(stopped.changed, false);
    assert.equal(stopped.error.code, "PORT_CONFLICT");
    assert.equal(stopped.status.state, "conflict");
    const still = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(still.status, 200);
    await still.text();
  } finally {
    await closeServer(server);
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("stop refuses a look-alike HTTP service when process ownership cannot be verified", async () => {
  // The mock answers /health and /ready exactly like OpenViking, but it is this
  // Node test process. The controller must not kill the process merely because
  // the port looks right.
  const server = mockOpenViking("running");
  const port = await listen(server);
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  try {
    const stopped = await makeService(home).execute("stop");
    assert.equal(stopped.ok, false);
    assert.equal(stopped.changed, false);
    assert.equal(stopped.error.code, "STOP_UNVERIFIED");
    assert.equal(stopped.status.state, "running");
    const still = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(still.status, 200);
    await still.text();
  } finally {
    await closeServer(server);
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("start and stop are idempotent in their obvious final states", async () => {
  const server = mockOpenViking("running");
  const port = await listen(server);
  const runningHome = makeHome({ server: { host: "127.0.0.1", port } });
  const freePort = await unusedPort();
  const stoppedHome = makeHome({ server: { host: "127.0.0.1", port: freePort } });
  try {
    const alreadyRunning = await makeService(runningHome).execute("start");
    assert.equal(alreadyRunning.ok, true);
    assert.equal(alreadyRunning.changed, false);
    assert.equal(alreadyRunning.alreadyRunning, true);

    const alreadyStopped = await makeService(stoppedHome).execute("stop");
    assert.equal(alreadyStopped.ok, true);
    assert.equal(alreadyStopped.changed, false);
    assert.equal(alreadyStopped.alreadyStopped, true);
    assert.equal(alreadyStopped.status.state, "stopped");
  } finally {
    await closeServer(server);
    fs.rmSync(runningHome, { recursive: true, force: true });
    fs.rmSync(stoppedHome, { recursive: true, force: true });
  }
});

test("start reports a missing executable without touching the network service", async () => {
  const port = await unusedPort();
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  try {
    const result = await makeService(home).execute("start");
    assert.equal(result.ok, false);
    assert.equal(result.changed, false);
    assert.equal(result.error.code, "BINARY_MISSING");
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("logs reads the newest non-empty log, clamps the tail, removes ANSI and summarizes", async () => {
  const home = makeHome();
  const logs = path.join(home, "logs");
  fs.mkdirSync(logs, { recursive: true });
  const older = path.join(logs, "server-old.log");
  const newer = path.join(logs, "server-new.log");
  const empty = path.join(logs, "manager-newest.err.log");
  fs.writeFileSync(older, "OLD LINE\n", "utf8");
  fs.writeFileSync(newer, "first\n\u001b[31mERROR real failure\u001b[0m\nWARNING careful\nLAST LINE\n", "utf8");
  fs.writeFileSync(empty, "", "utf8");
  const now = Date.now() / 1000;
  fs.utimesSync(older, now - 50, now - 50);
  fs.utimesSync(newer, now - 5, now - 5);
  fs.utimesSync(empty, now, now);
  try {
    const service = makeService(home);
    const tail = await service.execute("logs", { lines: 3 });
    assert.equal(tail.ok, true);
    assert.equal(tail.changed, false);
    assert.equal(tail.logFile, newer);
    assert.deepEqual(tail.lines, ["first", "ERROR real failure", "WARNING careful", "LAST LINE"].slice(-3));
    assert.equal((await service.execute("logs", { lines: 0 })).lines.length, 1);
    assert.ok((await service.execute("logs", { lines: 10000 })).lines.length <= 80);
    const text = renderServiceResult(tail);
    assert.match(text, /OpenViking recent logs/);
    assert.match(text, /ERROR real failure/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("unknown actions and unavailable logs have stable, non-throwing results", async () => {
  const home = makeHome();
  try {
    const service = makeService(home);
    const invalid = await service.execute("launch-missiles");
    assert.equal(invalid.ok, false);
    assert.equal(invalid.error.code, "INVALID_ACTION");
    const missingLogs = await service.execute("logs", { lines: 12 });
    assert.equal(missingLogs.ok, true);
    assert.deepEqual(missingLogs.lines, []);
    assert.equal(missingLogs.logFile, null);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("tool-style rendering gives an operator a concise status summary", () => {
  const text = renderServiceResult({
    action: "restart",
    changed: true,
    status: {
      state: "running",
      endpoint: "http://127.0.0.1:1933",
      version: "0.5.10",
      authMode: "dev",
      listenerPids: [29928],
      checks: { api: true, filesystem: true, database: true, embedding: true },
    },
  });
  assert.match(text, /running normally/);
  assert.match(text, /Endpoint: http:\/\/127\.0\.0\.1:1933/);
  assert.match(text, /Completed action: restart/);
  assert.match(text, /embeddings=ok/);
});

test("install runs uv tool install, reports the detected version and is then idempotent", async () => {
  const port = await unusedPort();
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  let root;
  const { service, uvExecutable, calls } = makePackageService(home, {
    runUv: async () => {
      writeFakePackage(root, "0.5.10");
      return { ok: true, stdout: "Installed 1 package\n" };
    },
  });
  root = path.join(home, "uv-tool-site-packages");
  try {
    const result = await service.execute("install");
    assert.equal(result.ok, true);
    assert.equal(result.action, "install");
    assert.equal(result.changed, true);
    assert.equal(result.installedVersion, "0.5.10");
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].args, ["tool", "install", "openviking"]);
    assert.deepEqual(calls[0].runOptions, { timeout: 300000 });

    const status = await service.execute("status");
    assert.equal(status.status.state, "stopped");
    assert.equal(status.status.installed, true);
    assert.equal(status.status.installedVersion, "0.5.10");
    assert.equal(status.status.uvAvailable, true);
    assert.equal(status.status.paths.uv, uvExecutable);

    const again = await service.execute("install");
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
    assert.equal(again.alreadyInstalled, true);
    assert.equal(again.installedVersion, "0.5.10");
    assert.equal(calls.length, 1);
    assert.match(renderServiceResult(result), /Installed OpenViking 0\.5\.10\./);
    assert.match(renderServiceResult(again), /already installed; nothing changed/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("install never replaces a running, unmanaged OpenViking", async () => {
  const server = mockOpenViking("running");
  const port = await listen(server);
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  const { service, calls } = makePackageService(home);
  try {
    const result = await service.execute("install");
    assert.equal(result.ok, false);
    assert.equal(result.code, undefined);
    assert.equal(result.error.code, "SERVICE_RUNNING");
    assert.equal(result.changed, false);
    assert.equal(result.status.state, "running");
    assert.equal(calls.length, 0);
    const still = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(still.status, 200);
    await still.text();
  } finally {
    await closeServer(server);
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("install reports missing uv, uv failures and a missing installed version without false success", async () => {
  const port = await unusedPort();
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  try {
    const missingUv = makePackageService(home, {
      withUv: false,
      uvExecutable: path.join(home, "missing-uv.exe"),
    });
    const unavailable = await missingUv.service.execute("install");
    assert.equal(unavailable.ok, false);
    assert.equal(unavailable.error.code, "UV_MISSING");
    assert.equal(unavailable.changed, false);
    assert.equal(unavailable.status.installed, false);
    assert.equal(unavailable.status.uvAvailable, false);
    assert.equal(missingUv.calls.length, 0);

    const failedWorld = makePackageService(home, {
      runUv: async () => ({ ok: false, code: 2, stderr: "resolver error: no matching distribution" }),
    });
    const failed = await failedWorld.service.execute("install");
    assert.equal(failed.ok, false);
    assert.equal(failed.action, "install");
    assert.equal(failed.changed, false);
    assert.equal(failed.error.code, "INSTALL_FAILED");
    assert.match(failed.error.message, /no matching distribution/);
    assert.equal(failed.status.installed, false);
    assert.equal(failedWorld.calls.length, 1);

    const emptyWorld = makePackageService(home, { runUv: async () => ({ ok: true, stdout: "Installed 1 package" }) });
    const empty = await emptyWorld.service.execute("install");
    assert.equal(empty.ok, false);
    assert.equal(empty.changed, false);
    assert.equal(empty.error.code, "INSTALL_FAILED");
    assert.match(empty.error.message, /could not be found/);
    assert.equal(empty.status.installed, false);
    assert.doesNotMatch(renderServiceResult(empty), /Installed OpenViking/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("update unpins and upgrades through uv tool install --upgrade, then reports latest cleanly", async () => {
  const port = await unusedPort();
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  const world = makePackageService(home, {
    runUv: async () => {
      writeFakePackage(world.installedPackageRoot, "0.6.0");
      return { ok: true, stdout: "Upgraded openviking v0.5.10 -> v0.6.0\n" };
    },
  });
  writeFakePackage(world.installedPackageRoot, "0.5.10");
  try {
    const result = await world.service.execute("update");
    assert.equal(result.ok, true);
    assert.equal(result.action, "update");
    assert.equal(result.changed, true);
    assert.equal(result.alreadyUpToDate, false);
    assert.equal(result.previousVersion, "0.5.10");
    assert.equal(result.installedVersion, "0.6.0");
    assert.equal(result.status.installedVersion, "0.6.0");
    assert.equal(world.calls.length, 1);
    assert.deepEqual(world.calls[0].args, ["tool", "install", "--upgrade", "openviking"]);
    assert.deepEqual(world.calls[0].runOptions, { timeout: 300000 });
    assert.match(renderServiceResult(result), /Updated OpenViking: 0\.5\.10 -> 0\.6\.0\./);

    const again = await world.service.execute("update");
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
    assert.equal(again.alreadyUpToDate, true);
    assert.equal(again.installedVersion, "0.6.0");
    assert.equal(world.calls.length, 2);
    assert.match(renderServiceResult(again), /already up to date; nothing changed/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("update requires uv and a managed install, and a failed upgrade keeps reporting the old version", async () => {
  const port = await unusedPort();
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  let world = makePackageService(home);
  try {
    const notInstalled = await world.service.execute("update");
    assert.equal(notInstalled.ok, false);
    assert.equal(notInstalled.error.code, "NOT_INSTALLED");
    assert.equal(notInstalled.changed, false);
    assert.equal(world.calls.length, 0);

    writeFakePackage(world.installedPackageRoot, "0.5.10");
    const missingUv = makePackageService(home, {
      withUv: false,
      uvExecutable: path.join(home, "missing-uv.exe"),
    });
    const noUv = await missingUv.service.execute("update");
    assert.equal(noUv.ok, false);
    assert.equal(noUv.error.code, "UV_MISSING");
    assert.equal(noUv.status.installedVersion, "0.5.10");
    assert.equal(missingUv.calls.length, 0);

    world = makePackageService(home, {
      runUv: async () => ({ ok: false, code: 2, stderr: "network unavailable" }),
    });
    const failed = await world.service.execute("update");
    assert.equal(failed.ok, false);
    assert.equal(failed.action, "update");
    assert.equal(failed.changed, false);
    assert.equal(failed.error.code, "UPDATE_FAILED");
    assert.equal(failed.previousVersion, "0.5.10");
    assert.match(failed.error.message, /network unavailable/);
    assert.equal(failed.status.installedVersion, "0.5.10");
    const text = renderServiceResult(failed);
    assert.match(text, /Result: failed \(UPDATE_FAILED\)/);
    assert.doesNotMatch(text, /Completed action|Updated OpenViking/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("update stops a recognized running service, upgrades and restores it; restore failures are explicit", async () => {
  const server = mockOpenViking("running");
  const port = await listen(server);
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  const order = [];
  let restoreOk = true;
  const world = makePackageService(home, {
    runUv: async () => {
      order.push("uv");
      writeFakePackage(world.installedPackageRoot, "0.6.0");
      return { ok: true, stdout: "Upgraded" };
    },
    serviceOptions: {
      stopServiceForPackage: async () => {
        order.push("stop");
        return { ok: true, action: "stop", changed: true, status: { state: "stopped" } };
      },
      restoreServiceForPackage: async (wasActive) => {
        order.push(`restore:${wasActive}`);
        return restoreOk
          ? { ok: true, changed: true, status: { state: "running" } }
          : { ok: false, error: { code: "START_FAILED", message: "mock restore failure" } };
      },
    },
  });
  writeFakePackage(world.installedPackageRoot, "0.5.10");
  try {
    const result = await world.service.execute("update");
    assert.equal(result.ok, true);
    assert.equal(result.changed, true);
    assert.equal(result.installedVersion, "0.6.0");
    assert.deepEqual(order, ["stop", "uv", "restore:true"]);

    writeFakePackage(world.installedPackageRoot, "0.5.10");
    order.length = 0;
    restoreOk = false;
    const restartFailed = await world.service.execute("update");
    assert.equal(restartFailed.ok, false);
    assert.equal(restartFailed.changed, true);
    assert.equal(restartFailed.action, "update");
    assert.equal(restartFailed.error.code, "RESTART_FAILED");
    assert.equal(restartFailed.error.causeCode, "START_FAILED");
    assert.equal(restartFailed.previousVersion, "0.5.10");
    assert.equal(restartFailed.installedVersion, "0.6.0");
    assert.match(restartFailed.error.message, /updated.*could not be restarted/);
    assert.deepEqual(order, ["stop", "uv", "restore:true"]);
    const text = renderServiceResult(restartFailed);
    assert.match(text, /Applied action: update/);
    assert.match(text, /Result: failed \(RESTART_FAILED\)/);
    assert.doesNotMatch(text, /Completed action|Updated OpenViking:/);

    writeFakePackage(world.installedPackageRoot, "0.5.10");
    order.length = 0;
    restoreOk = true;
    world.service = makePackageService(home, {
      runUv: async () => {
        order.push("uv");
        return { ok: false, code: 1, stderr: "mock upgrade failure" };
      },
      serviceOptions: {
        stopServiceForPackage: async () => {
          order.push("stop");
          return { ok: true, action: "stop", changed: true, status: { state: "stopped" } };
        },
        restoreServiceForPackage: async (wasActive) => {
          order.push(`restore:${wasActive}`);
          return { ok: true, changed: true, status: { state: "running" } };
        },
      },
    }).service;
    const failedAfterStop = await world.service.execute("update");
    assert.equal(failedAfterStop.ok, false);
    assert.equal(failedAfterStop.error.code, "UPDATE_FAILED");
    assert.equal(failedAfterStop.serviceRestored, true);
    assert.equal(failedAfterStop.status.installedVersion, "0.5.10");
    assert.deepEqual(order, ["stop", "uv", "restore:true"]);
  } finally {
    await closeServer(server);
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("uninstall removes only the uv tool, preserves config and memory, and is then idempotent", async () => {
  const port = await unusedPort();
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  const configText = '{ "server": { "port": ' + port + ' }, "marker": "keep-this-setting" }\n';
  fs.writeFileSync(path.join(home, "ov.conf"), configText, "utf8");
  fs.mkdirSync(path.join(home, "memories"), { recursive: true });
  fs.writeFileSync(path.join(home, "memories", "note.md"), "keep-this-memory\n", "utf8");
  const world = makePackageService(home, {
    runUv: async () => {
      writeFakePackage(world.installedPackageRoot, undefined);
      return { ok: true, stdout: "Uninstalled openviking\n" };
    },
  });
  writeFakePackage(world.installedPackageRoot, "0.5.10");
  try {
    const result = await world.service.execute("uninstall");
    assert.equal(result.ok, true);
    assert.equal(result.action, "uninstall");
    assert.equal(result.changed, true);
    assert.equal(result.previousVersion, "0.5.10");
    assert.equal(result.status.installed, false);
    assert.equal(result.status.installedVersion, null);
    assert.equal(world.calls.length, 1);
    assert.deepEqual(world.calls[0].args, ["tool", "uninstall", "openviking"]);
    assert.deepEqual(world.calls[0].runOptions, { timeout: 300000 });
    assert.equal(fs.readFileSync(path.join(home, "ov.conf"), "utf8"), configText);
    assert.equal(fs.readFileSync(path.join(home, "memories", "note.md"), "utf8"), "keep-this-memory\n");
    const text = renderServiceResult(result);
    assert.match(text, /Uninstalled OpenViking 0\.5\.10 with uv\./);
    assert.match(text, /Configuration and memory data were not removed/);

    const again = await world.service.execute("uninstall");
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
    assert.equal(again.alreadyUninstalled, true);
    assert.equal(world.calls.length, 1);
    assert.match(renderServiceResult(again), /not installed as a uv tool; nothing changed/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("uninstall reports missing uv and uninstall failures without claiming success", async () => {
  const port = await unusedPort();
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  const root = path.join(home, "uv-tool-site-packages");
  writeFakePackage(root, "0.5.10");
  try {
    const missingUv = makePackageService(home, {
      withUv: false,
      uvExecutable: path.join(home, "missing-uv.exe"),
    });
    const noUv = await missingUv.service.execute("uninstall");
    assert.equal(noUv.ok, false);
    assert.equal(noUv.error.code, "UV_MISSING");
    assert.equal(noUv.status.installedVersion, "0.5.10");
    assert.equal(missingUv.calls.length, 0);

    const failedWorld = makePackageService(home, {
      runUv: async () => ({ ok: false, code: 2, stderr: "uninstall backend failure" }),
    });
    const failed = await failedWorld.service.execute("uninstall");
    assert.equal(failed.ok, false);
    assert.equal(failed.changed, false);
    assert.equal(failed.error.code, "UNINSTALL_FAILED");
    assert.equal(failed.previousVersion, "0.5.10");
    assert.match(failed.error.message, /uninstall backend failure/);
    assert.equal(failed.status.installedVersion, "0.5.10");
    assert.doesNotMatch(renderServiceResult(failed), /Uninstalled OpenViking/);
    assert.match(renderServiceResult(failed), /Result: failed \(UNINSTALL_FAILED\)/);

    const stubbornWorld = makePackageService(home, { runUv: async () => ({ ok: true, stdout: "Uninstalled" }) });
    const stubborn = await stubbornWorld.service.execute("uninstall");
    assert.equal(stubborn.ok, false);
    assert.equal(stubborn.changed, false);
    assert.equal(stubborn.error.code, "UNINSTALL_FAILED");
    assert.match(stubborn.error.message, /still present/);
    assert.equal(stubborn.status.installedVersion, "0.5.10");
    assert.doesNotMatch(renderServiceResult(stubborn), /Uninstalled OpenViking/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("uninstall stops a recognized running service first and does not try to restore a removed install", async () => {
  const server = mockOpenViking("running");
  const port = await listen(server);
  const home = makeHome({ server: { host: "127.0.0.1", port } });
  const order = [];
  const world = makePackageService(home, {
    runUv: async () => {
      order.push("uv");
      writeFakePackage(world.installedPackageRoot, undefined);
      return { ok: true, stdout: "Uninstalled" };
    },
    serviceOptions: {
      stopServiceForPackage: async () => {
        order.push("stop");
        return { ok: true, action: "stop", changed: true, status: { state: "stopped" } };
      },
      restoreServiceForPackage: async () => {
        order.push("restore");
        return { ok: true, changed: true, status: { state: "running" } };
      },
    },
  });
  writeFakePackage(world.installedPackageRoot, "0.5.10");
  try {
    const result = await world.service.execute("uninstall");
    assert.equal(result.ok, true);
    assert.equal(result.changed, true);
    assert.equal(result.previousVersion, "0.5.10");
    assert.deepEqual(order, ["stop", "uv"]);
  } finally {
    await closeServer(server);
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("package rendering never labels a changed-but-failed operation as completed", () => {
  const text = renderServiceResult({
    action: "update",
    ok: false,
    changed: true,
    previousVersion: "0.5.10",
    installedVersion: "0.6.0",
    error: { code: "RESTART_FAILED", message: "mock restart failure" },
    status: { state: "stopped", installedVersion: "0.6.0" },
  });
  assert.match(text, /Applied action: update/);
  assert.match(text, /Result: failed \(RESTART_FAILED\): mock restart failure/);
  assert.doesNotMatch(text, /Completed action|Updated OpenViking:/);
});

test("release versions compare numerically, including prerelease and postrelease ordering", () => {
  assert.equal(compareVersions("0.6.0", "0.5.10"), 1);
  assert.equal(compareVersions("0.5.10", "0.5.10"), 0);
  assert.equal(isNewerVersion("0.5.10", "0.5.9"), true);
  assert.equal(isNewerVersion("0.5.9", "0.5.10"), false);
  assert.equal(compareVersions("1.0.0rc1", "1.0.0"), -1);
  assert.equal(compareVersions("1.0.0a1.dev1", "1.0.0a1"), -1);
  assert.equal(compareVersions("1.0.0a2", "1.0.0a1.post1"), 1);
  assert.equal(compareVersions("1.0.0.post1", "1.0.0"), 1);
  assert.equal(compareVersions("not-a-version", "1.0.0"), null);
  assert.equal(isNewerVersion("not-a-version", "1.0.0"), false);
});

test("status reports a newer PyPI release without modifying the installed package", async () => {
  const home = makeHome();
  const world = makePackageService(home, {
    serviceOptions: { fetchLatestVersion: async () => "0.6.0" },
  });
  writeFakePackage(world.installedPackageRoot, "0.5.10");
  try {
    const result = await world.service.execute("status");
    assert.equal(result.ok, true);
    assert.equal(result.status.installedVersion, "0.5.10");
    assert.equal(result.status.latestVersion, "0.6.0");
    assert.equal(result.status.updateAvailable, true);
    assert.equal(result.status.updateCheckedAt, result.status.checkedAt === "" ? "" : result.status.updateCheckedAt);
    assert.ok(Number.isFinite(Date.parse(result.status.updateCheckedAt)));
    assert.equal(result.status.updateCheckError, null);
    assert.ok(fs.existsSync(path.join(world.installedPackageRoot, "openviking-0.5.10.dist-info")));
    assert.equal(world.calls.length, 0, "a read-only status check must not invoke uv");
    assert.match(renderServiceResult(result), /Update available: 0\.5\.10 -> 0\.6\.0/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("status reports up-to-date and invalid release versions without a false reminder", async () => {
  const home = makeHome();
  const sameVersion = makePackageService(home, {
    serviceOptions: { fetchLatestVersion: async () => "0.6.0" },
  });
  writeFakePackage(sameVersion.installedPackageRoot, "0.6.0");
  try {
    const result = await sameVersion.service.execute("status");
    assert.equal(result.status.installedVersion, "0.6.0");
    assert.equal(result.status.latestVersion, "0.6.0");
    assert.equal(result.status.updateAvailable, false);
    assert.match(renderServiceResult(result), /Up to date: no newer OpenViking release was found/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }

  const invalidHome = makeHome();
  const invalid = makePackageService(invalidHome, {
    serviceOptions: { fetchLatestVersion: async () => "not-a-version" },
  });
  writeFakePackage(invalid.installedPackageRoot, "0.5.10");
  try {
    const result = await invalid.service.execute("status");
    assert.equal(result.ok, true);
    assert.equal(result.status.latestVersion, null);
    assert.equal(result.status.updateAvailable, false);
    assert.match(result.status.updateCheckError, /could not be compared safely/);
  } finally {
    fs.rmSync(invalidHome, { recursive: true, force: true });
  }
});

test("release lookup caches results, supports forced refresh, and fails soft during an outage", async () => {
  const home = makeHome();
  const start = Date.parse("2026-01-01T00:00:00Z");
  let clock = start;
  let calls = 0;
  let unavailable = false;
  const versions = ["0.6.0", "0.6.1", "0.6.2"];
  const service = makeService(home, {
    now: () => clock,
    releaseCheckTtlMs: 1000,
    releaseFailureTtlMs: 100,
    fetchLatestVersion: async () => {
      calls += 1;
      if (unavailable) throw new Error("PyPI is temporarily unavailable");
      return versions[Math.min(calls - 1, versions.length - 1)];
    },
  });
  try {
    let result = await service.execute("status");
    assert.equal(result.status.latestVersion, "0.6.0");
    assert.equal(result.status.updateCheckError, null);
    assert.equal(result.status.updateCheckedAt, new Date(start).toISOString());
    assert.equal(calls, 1);

    clock += 500;
    result = await service.execute("status");
    assert.equal(result.status.latestVersion, "0.6.0");
    assert.equal(calls, 1, "a cached release result is reused by polling");

    clock += 501;
    result = await service.execute("status");
    assert.equal(result.status.latestVersion, "0.6.1");
    assert.equal(calls, 2, "an expired result is refreshed");

    result = await service.execute("status", { refresh: true });
    assert.equal(result.status.latestVersion, "0.6.2");
    assert.equal(calls, 3, "an explicit refresh bypasses the cache");

    unavailable = true;
    clock += 1001;
    result = await service.execute("status");
    assert.equal(result.ok, true);
    assert.equal(calls, 4);
    assert.equal(result.status.latestVersion, "0.6.2");
    assert.match(result.status.updateCheckError, /temporarily unavailable/);
    assert.ok(Number.isFinite(Date.parse(result.status.updateCheckedAt)), "the last successful check stays visible");

    result = await service.execute("status");
    assert.equal(calls, 4, "failures use a short retry cache");
    clock += 101;
    result = await service.execute("status");
    assert.equal(calls, 5, "a failed lookup is retried after the short window");
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("default release lookup reads PyPI info.version and rejects an unsafe version string", async () => {
  let payload = { info: { version: "0.7.0" } };
  const server = http.createServer((request, response) => {
    if (request.url !== "/pypi/openviking/json") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(payload));
  });
  const port = await listen(server);
  const home = makeHome();
  const service = makeService(home, {
    fetchLatestVersion: undefined,
    releaseIndexUrl: `http://127.0.0.1:${port}/pypi/openviking/json`,
    releaseCheckTimeoutMs: 1500,
  });
  try {
    let result = await service.execute("status", { refresh: true });
    assert.equal(result.status.latestVersion, "0.7.0");
    assert.equal(result.status.updateCheckError, null);
    assert.equal(result.ok, true);

    payload = { info: { version: "0.8.0; malicious shell text" } };
    result = await service.execute("status", { refresh: true });
    assert.equal(result.ok, true);
    assert.equal(result.status.latestVersion, "0.7.0");
    assert.equal(result.status.updateAvailable, false);
    assert.match(result.status.updateCheckError, /could not be compared safely/);
  } finally {
    await closeServer(server);
    fs.rmSync(home, { recursive: true, force: true });
  }
});
