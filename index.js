/**
 * OpenViking service manager — host half.
 *
 * Registers two surfaces backed by the same service controller:
 *   • a loopback-only, same-origin POST route for the Web UI;
 *   • an `openviking_service` tool for the requesting agent.
 *
 * This plugin controls the existing local OpenViking process and, when asked
 * explicitly, installs, updates, or uninstalls its uv-managed package. It does
 * not edit OpenViking configuration, memory data, or DSH profile configuration.
 */
import {
  SERVICE_ACTIONS,
  createOpenVikingService,
  renderServiceResult,
} from "./lib/service.js";
import { isIP } from "node:net";

export const name = "openviking-manager";
export const inject = ["webServer", "tools"];
export const OPENVIKING_MANAGER_ROUTE = "/api/openviking-manager/action";
export const OPENVIKING_MANAGER_HEADER = "x-openviking-manager";

const MAX_BODY_BYTES = 16 * 1024;

function header(request, name) {
  const value = request.headers ? request.headers[name] : undefined;
  return Array.isArray(value) ? value[0] : value;
}

export function isLoopbackAddress(value) {
  const address = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "");
  if (address === "localhost" || address === "localhost.") return true;
  const family = isIP(address);
  if (family === 4) return address.split(".")[0] === "127";
  if (family !== 6) return false;
  try {
    // URL parsing gives the canonical compressed IPv6 form, which makes the
    // IPv4-mapped loopback check independent of the spelling in the header.
    const normalized = new URL(`http://[${address}]`).hostname.replace(/^\[|\]$/g, "");
    if (normalized === "::1") return true;
    const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(normalized);
    return mapped !== null && parseInt(mapped[1], 16) >> 8 === 127;
  } catch {
    return false;
  }
}

function isLoopbackHost(host) {
  if (typeof host !== "string" || host === "") return false;
  try {
    const parsed = new URL(`http://${host}`);
    return parsed.host.toLowerCase() === host.toLowerCase() && isLoopbackAddress(parsed.hostname);
  } catch {
    return false;
  }
}

export function isTrustedLocalRequest(request) {
  if (header(request, OPENVIKING_MANAGER_HEADER) !== "1") return false;
  if (!isLoopbackAddress(request.socket ? request.socket.remoteAddress : undefined)) return false;
  const site = header(request, "sec-fetch-site");
  if (site !== undefined && site !== "same-origin") return false;
  const host = header(request, "host");
  if (!isLoopbackHost(host)) return false;
  const origin = header(request, "origin");
  if (origin === undefined || origin === "") return true;
  try {
    const parsed = new URL(origin);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      isLoopbackAddress(parsed.hostname) &&
      parsed.host.toLowerCase() === host.toLowerCase()
    );
  } catch {
    return false;
  }
}

function sendJson(response, statusCode, value) {
  try {
    response.writeHead(statusCode, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    });
    response.end(JSON.stringify(value));
  } catch {
    // The client may already have gone away while a long start/stop was running.
  }
}

function readJsonBody(request) {
  return new Promise((resolve) => {
    let settled = false;
    let bytes = 0;
    const chunks = [];
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    request.on("data", (chunk) => {
      if (settled) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (bytes > MAX_BODY_BYTES) {
        finish({ error: "TOO_LARGE" });
        return;
      }
      chunks.push(buffer);
    });
    request.on("end", () => {
      if (settled) return;
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) finish({ value: parsed });
        else finish({ error: "INVALID_JSON" });
      } catch {
        finish({ error: "INVALID_JSON" });
      }
    });
    request.on("error", () => finish({ error: "INVALID_JSON" }));
  });
}

/**
 * Register the Web UI's management endpoint. The HTTP response always mirrors
 * the controller result, including expected negative outcomes such as
 * PORT_CONFLICT; malformed input is rejected before it reaches the controller.
 */
export function registerActionRoute(ctx, service) {
  const dispose = ctx.webServer.register({
    kind: "exact",
    path: OPENVIKING_MANAGER_ROUTE,
    handler: async (request, response) => {
      if (request.method !== "POST") {
        try {
          response.writeHead(405, { allow: "POST" });
          response.end();
        } catch {}
        return;
      }
      if (!isTrustedLocalRequest(request)) {
        sendJson(response, 403, {
          ok: false,
          error: { code: "FORBIDDEN", message: "Only same-origin loopback requests are accepted." },
        });
        return;
      }
      const contentType = String(header(request, "content-type") ?? "").toLowerCase();
      if (!contentType.startsWith("application/json")) {
        sendJson(response, 415, {
          ok: false,
          error: { code: "INVALID_REQUEST", message: "Content-Type must be application/json." },
        });
        return;
      }
      const parsed = await readJsonBody(request);
      if (parsed.error === "TOO_LARGE") {
        sendJson(response, 413, {
          ok: false,
          error: { code: "INVALID_REQUEST", message: "The request body is too large." },
        });
        return;
      }
      if (parsed.error || !parsed.value) {
        sendJson(response, 400, {
          ok: false,
          error: { code: "INVALID_REQUEST", message: "The request body must be a JSON object." },
        });
        return;
      }
      const action = typeof parsed.value.action === "string" ? parsed.value.action : "";
      if (!SERVICE_ACTIONS.includes(action)) {
        sendJson(response, 400, {
          ok: false,
          action,
          changed: false,
          error: { code: "INVALID_ACTION", message: "Unknown OpenViking service action." },
        });
        return;
      }
      try {
        const parameters =
          action === "logs" && typeof parsed.value.lines === "number"
            ? { lines: parsed.value.lines }
            : action === "status" && typeof parsed.value.refresh === "boolean"
              ? { refresh: parsed.value.refresh }
              : {};
        const result = await service.execute(action, parameters);
        sendJson(response, 200, result);
      } catch (error) {
        try {
          ctx.logger?.warn?.(`[openviking-manager] action route failed: ${String(error)}`);
        } catch {}
        sendJson(response, 500, {
          ok: false,
          action,
          changed: false,
          error: { code: "INTERNAL_ERROR", message: "The service controller failed unexpectedly." },
        });
      }
    },
  });
  return () => {
    try {
      if (typeof dispose === "function") dispose();
    } catch {}
  };
}

/** Build the tool shared with the Web UI so agents can manage the service too. */
export function createServiceTool(service) {
  return {
    name: "openviking_service",
    description:
      "Check, start, stop, restart, read recent logs for, or manage the installed program of the local OpenViking memory service. " +
      "Use status before changing anything. Start/stop/restart genuinely control the local service " +
      "shared by DSH (127.0.0.1:1933 by default); stopping makes memory recall unavailable until it is started again. " +
      "install, update, and uninstall use uv to change the OpenViking package on this computer; use them only when the user has explicitly asked for that package change. " +
      "Updating or uninstalling temporarily stops a running uv-managed service, and update restarts it afterward. " +
      "Uninstall removes only the uv-managed program: configuration and memory data are preserved. " +
      "Stopping, restarting, updating, or uninstalling never deletes memory data. The logs action returns only the tail of the newest log. " +
      "status also reads the public PyPI release index to report whether a newer OpenViking version is available; it never upgrades automatically.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        action: {
          type: "string",
          enum: [...SERVICE_ACTIONS],
          description:
            "status: read-only state, health, installed version, latest PyPI release availability, and uv availability; logs: read-only recent log tail; " +
            "start, stop, restart: control the real local service; install, update, uninstall: change the uv-managed OpenViking program.",
        },
        lines: {
          type: "integer",
          minimum: 1,
          maximum: 80,
          description: "For logs only: number of recent log lines to return (default 24, max 80).",
        },
        refresh: {
          type: "boolean",
          description: "For status only: bypass the cached latest-release lookup and ask PyPI again. Defaults to false.",
        },
      },
      required: ["action"],
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: true,
      },
      render(_args, value) {
        return [{ type: "text", text: renderServiceResult(value) }];
      },
    },
    async execute(args) {
      const input = args && typeof args === "object" ? args : {};
      return await service.execute(input.action, input);
    },
  };
}

export function apply(ctx) {
  const service = createOpenVikingService();
  // These registrations belong to the plugin's Cordis fiber. Returning their
  // cleanup to ctx.effect makes profile reloads release the HTTP route and
  // tool before the next fiber activates.
  ctx.effect(() => registerActionRoute(ctx, service), "openviking-manager.route");
  ctx.effect(() => ctx.tools.register(createServiceTool(service)), "openviking-manager.tool");
}
