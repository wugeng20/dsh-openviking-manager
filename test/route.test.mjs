import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";

import {
  OPENVIKING_MANAGER_HEADER,
  OPENVIKING_MANAGER_ROUTE,
  apply,
  isLoopbackAddress,
  isTrustedLocalRequest,
  registerActionRoute,
} from "../index.js";

async function withRoute(run) {
  let captured;
  const calls = [];
  const service = {
    async execute(action, parameters) {
      calls.push({ action, parameters });
      return { ok: true, action, changed: false, echoed: parameters };
    },
  };
  const ctx = {
    webServer: {
      register(route) {
        captured = route;
        return () => {};
      },
    },
    logger: { warn() {} },
  };
  registerActionRoute(ctx, service);
  assert.equal(captured.kind, "exact");
  assert.equal(captured.path, OPENVIKING_MANAGER_ROUTE);

  const server = http.createServer((request, response) => {
    Promise.resolve(captured.handler(request, response)).catch((error) => {
      response.writeHead(500).end(String(error));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run({ base, calls });
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

test("plugin apply owns its route and tool as disposable Cordis effects for clean reloads", () => {
  let activeRoute;
  let activeTool;
  const effects = [];
  const ctx = {
    effect(effect, label) {
      const disposer = effect();
      assert.equal(typeof disposer, "function", label);
      let active = true;
      effects.push({
        label,
        dispose() {
          if (!active) return;
          active = false;
          disposer();
        },
      });
      return disposer;
    },
    webServer: {
      register(route) {
        if (activeRoute) throw new Error(`duplicate route ${route.path}`);
        activeRoute = route;
        return () => {
          activeRoute = undefined;
        };
      },
    },
    tools: {
      register(tool) {
        if (activeTool) throw new Error(`duplicate tool ${tool.name}`);
        activeTool = tool;
        return () => {
          activeTool = undefined;
        };
      },
    },
    logger: { warn() {} },
  };

  apply(ctx);
  assert.equal(activeRoute.path, OPENVIKING_MANAGER_ROUTE);
  assert.equal(activeTool.name, "openviking_service");
  assert.deepEqual(effects.map((entry) => entry.label), [
    "openviking-manager.route",
    "openviking-manager.tool",
  ]);

  // Cordis disposes a fiber's effects in reverse registration order, then a
  // replacement plugin can activate on the same context.
  for (const effect of effects.reverse()) effect.dispose();
  assert.equal(activeRoute, undefined);
  assert.equal(activeTool, undefined);
  assert.doesNotThrow(() => apply(ctx));
  assert.equal(activeRoute.path, OPENVIKING_MANAGER_ROUTE);
  assert.equal(activeTool.name, "openviking_service");
});

function post(base, body, headers = {}) {
  return fetch(`${base}${OPENVIKING_MANAGER_ROUTE}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [OPENVIKING_MANAGER_HEADER]: "1",
      connection: "close",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

test("loopback helpers accept IPv4/IPv6/localhost and reject remote values", () => {
  for (const value of ["127.0.0.1", "127.12.0.9", "::1", "[::1]", "localhost", "::ffff:127.0.0.1"]) {
    assert.equal(isLoopbackAddress(value), true, value);
  }
  for (const value of ["", undefined, "8.8.8.8", "192.168.1.4", "evil.localhost", "127.0.0.1.evil.example"]) {
    assert.equal(isLoopbackAddress(value), false, String(value));
  }
});

test("trusted request requires the CSRF header, loopback socket, Host, and matching Origin", () => {
  const good = {
    headers: { "x-openviking-manager": "1", host: "127.0.0.1:52447" },
    socket: { remoteAddress: "127.0.0.1" },
  };
  assert.equal(isTrustedLocalRequest(good), true);
  assert.equal(isTrustedLocalRequest({ ...good, headers: { host: "127.0.0.1:52447" } }), false);
  assert.equal(isTrustedLocalRequest({ ...good, socket: { remoteAddress: "10.0.0.4" } }), false);
  assert.equal(isTrustedLocalRequest({ ...good, headers: { ...good.headers, host: "evil.example:52447" } }), false);
  assert.equal(
    isTrustedLocalRequest({
      ...good,
      headers: { ...good.headers, origin: "http://127.0.0.1:52447" },
      socket: { remoteAddress: "::1" },
    }),
    true,
  );
  assert.equal(
    isTrustedLocalRequest({ ...good, headers: { ...good.headers, origin: "http://127.0.0.1:52447" } }),
    true,
  );
  assert.equal(
    isTrustedLocalRequest({ ...good, headers: { ...good.headers, origin: "https://evil.example" } }),
    false,
  );
  assert.equal(
    isTrustedLocalRequest({ ...good, headers: { ...good.headers, "sec-fetch-site": "cross-site" } }),
    false,
  );
  assert.equal(
    isTrustedLocalRequest({ ...good, headers: { ...good.headers, "sec-fetch-site": "same-origin" } }),
    true,
  );
});

test("same-origin JSON POST reaches the controller and preserves action parameters", async () => {
  await withRoute(async ({ base, calls }) => {
    const status = await post(base, { action: "status" });
    assert.equal(status.status, 200);
    assert.match(status.headers.get("content-type"), /application\/json/);
    assert.equal(status.headers.get("cache-control"), "no-store");
    assert.equal((await status.json()).action, "status");
    assert.deepEqual(calls.at(-1), { action: "status", parameters: {} });

    const refreshed = await post(base, { action: "status", refresh: true });
    assert.equal(refreshed.status, 200);
    assert.deepEqual((await refreshed.json()).echoed, { refresh: true });
    assert.deepEqual(calls.at(-1), { action: "status", parameters: { refresh: true } });

    const logs = await post(base, { action: "logs", lines: 12 });
    assert.equal(logs.status, 200);
    assert.deepEqual((await logs.json()).echoed, { lines: 12 });
    assert.deepEqual(calls.at(-1), { action: "logs", parameters: { lines: 12 } });

    for (const action of ["install", "update", "uninstall"]) {
      const response = await post(base, { action, ignored: true });
      assert.equal(response.status, 200, action);
      assert.deepEqual((await response.json()).echoed, {});
      assert.deepEqual(calls.at(-1), { action, parameters: {} });
    }
  });
});

test("missing CSRF header, cross-site Origin, or wrong content type are rejected before execution", async () => {
  await withRoute(async ({ base, calls }) => {
    const missing = await fetch(`${base}${OPENVIKING_MANAGER_ROUTE}`, {
      method: "POST",
      headers: { "content-type": "application/json", connection: "close" },
      body: JSON.stringify({ action: "stop" }),
    });
    assert.equal(missing.status, 403);
    assert.equal((await missing.json()).error.code, "FORBIDDEN");

    const origin = await post(base, { action: "stop" }, { origin: "https://evil.example" });
    assert.equal(origin.status, 403);
    await origin.text();

    const site = await post(base, { action: "stop" }, { "sec-fetch-site": "cross-site" });
    assert.equal(site.status, 403);
    await site.text();

    const plain = await post(base, { action: "stop" }, { "content-type": "text/plain" });
    assert.equal(plain.status, 415);
    await plain.text();

    assert.equal(calls.length, 0);
  });
});

test("bad bodies and unknown actions return JSON errors, and GET is not allowed", async () => {
  await withRoute(async ({ base, calls }) => {
    const invalidJson = await post(base, "{not json");
    assert.equal(invalidJson.status, 400);
    assert.equal((await invalidJson.json()).error.code, "INVALID_REQUEST");

    const wrongShape = await post(base, ["status"]);
    assert.equal(wrongShape.status, 400);
    await wrongShape.text();

    const unknown = await post(base, { action: "launch-missiles" });
    assert.equal(unknown.status, 400);
    assert.equal((await unknown.json()).error.code, "INVALID_ACTION");

    const tooLarge = await post(base, { action: "status", padding: "x".repeat(20_000) });
    assert.equal(tooLarge.status, 413);
    await tooLarge.text();

    const get = await fetch(`${base}${OPENVIKING_MANAGER_ROUTE}`, {
      headers: { [OPENVIKING_MANAGER_HEADER]: "1", connection: "close" },
    });
    assert.equal(get.status, 405);
    await get.text();
    assert.equal(calls.length, 0);
  });
});
