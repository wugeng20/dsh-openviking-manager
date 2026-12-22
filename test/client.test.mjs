import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const clientPath = new URL("../client.js", import.meta.url);
const clientSource = fs.readFileSync(clientPath, "utf8");

test("client module loads through the DSH module loader and registers both slots", () => {
  let definition;
  const sandbox = {
    window: { __ModuleLoader__: { load(value) { definition = value; } } },
  };
  vm.runInNewContext(clientSource, sandbox, { filename: "client.js" });
  assert.ok(definition, "the loader was called");
  assert.equal(definition.id, "@local/dsh-openviking-manager");
  const module = definition.factory(() => ({ createElement() {}, useReducer() {}, useEffect() {}, useState() {}, useRef() {} }));
  assert.deepEqual([...module.inject], ["slots", "locale"]);

  const dictionaries = {};
  const registrations = [];
  const disposers = [];
  const ctx = {
    locale: {
      register(namespace, locale, dictionary) {
        dictionaries[locale] = dictionary;
        return () => disposers.push(`locale:${locale}`);
      },
      bind(namespace) {
        return (key) => dictionaryValue(dictionaries.zh, key);
      },
      subscribe() {
        return () => disposers.push("locale:unsubscribe");
      },
    },
    slots: {
      inject(name, callback) {
        return callback();
      },
      register(options, component) {
        registrations.push({ options, component });
        return () => disposers.push(`slot:${options.name}`);
      },
    },
  };
  const cleanup = module.apply(ctx);
  assert.equal(typeof cleanup, "function");
  assert.equal(registrations.length, 2);
  assert.equal(registrations[0].options.name, "main");
  assert.equal(registrations[0].options.key, "openviking-manager");
  assert.equal(registrations[1].options.name, "sidebar.panellist");
  assert.equal(registrations[1].options.id, "openviking-manager");
  assert.equal(registrations[1].options.order, 8);
  assert.equal(registrations[1].options.label(), "OpenViking 服务");
  assert.ok(registrations.every((entry) => typeof entry.component === "function"));

  assert.deepEqual(Object.keys(dictionaries).sort(), ["en", "zh"]);
  assert.deepEqual(Object.keys(dictionaries.zh).sort(), Object.keys(dictionaries.en).sort());
  for (const code of [
    "STOP_UNVERIFIED",
    "PORT_CONFLICT",
    "START_FAILED",
    "FORBIDDEN",
    "INVALID_REQUEST",
    "SERVICE_RUNNING",
    "UV_MISSING",
    "NOT_INSTALLED",
    "INSTALL_FAILED",
    "UPDATE_FAILED",
    "UNINSTALL_FAILED",
    "RESTART_FAILED",
  ]) {
    assert.ok(dictionaries.zh[`error.code.${code}`], `missing zh message for ${code}`);
    assert.ok(dictionaries.en[`error.code.${code}`], `missing en message for ${code}`);
  }
  for (const key of [
    "packages.install",
    "packages.update",
    "packages.uninstall",
    "confirm.uninstall.title",
    "confirm.uninstall.desc",
    "notice.install",
    "notice.updateLatest",
    "notice.uninstall",
  ]) {
    assert.equal(typeof dictionaries.zh[key], "string", `missing zh copy for ${key}`);
    assert.equal(typeof dictionaries.en[key], "string", `missing en copy for ${key}`);
  }
  assert.match(dictionaries.zh["confirm.uninstall.desc"], /配置与记忆数据不会删除/);
  assert.match(dictionaries.en["confirm.uninstall.desc"], /Configuration and memory data are kept/);

  cleanup();
  assert.deepEqual(disposers.sort(), ["locale:en", "locale:zh", "slot:main", "slot:sidebar.panellist"].sort());
});

function dictionaryValue(dictionary, key) {
  return dictionary && Object.hasOwn(dictionary, key) ? dictionary[key] : key;
}

test("client styling uses only the published DSH theme tokens", () => {
  const allowed = new Set([
    "bg-base",
    "bg-layer-1",
    "bg-layer-2",
    "bg-overlay",
    "border-l1",
    "border-l2",
    "brand-primary",
    "label-primary",
    "label-secondary",
    "state-error-primary",
    "state-idle-primary",
    "state-success-primary",
    "state-warn-primary",
    "specific-sidebar-fill",
  ]);
  const used = new Set(
    [...clientSource.matchAll(/--dsw-(?:alias-|specific-)?([a-z0-9-]+)/g)].map((match) => match[1]),
  );
  for (const token of used) {
    assert.ok(allowed.has(token), `unexpected theme token: ${token}`);
  }
  assert.ok(used.has("brand-primary"));
  assert.ok(used.has("state-success-primary"));
  assert.ok(used.has("state-error-primary"));
  assert.ok(!clientSource.includes("</script"), "client code cannot close an embedding script tag");
});

test("the client does not import private harness UI packages or use JSX", () => {
  assert.ok(!/\bfrom\s+["']@deepseek-ai\//.test(clientSource));
  assert.ok(!/\brequire\(["']@deepseek-ai\//.test(clientSource));
  assert.ok(!/react-dom/.test(clientSource));
  assert.ok(!/<\/?(?:div|main|section|button|span)[\s>]/.test(clientSource));
});
