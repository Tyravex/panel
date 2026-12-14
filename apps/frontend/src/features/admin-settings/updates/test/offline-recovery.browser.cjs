const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { spawn } = require("node:child_process");

test(
  "real browser refresh recovers during API restart without caching API data or claiming success",
  { timeout: 35000 },
  async (t) => {
    if (process.env.TYRAVEX_TEST_UPDATE_BROWSER !== "1")
      throw Error("Explicit isolated browser test opt-in required");
    const browser =
      process.env.TYRAVEX_TEST_BROWSER_PATH ||
      (process.platform === "win32"
        ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
        : "/usr/bin/chromium");
    const profile = fs.mkdtempSync(
      path.join(os.tmpdir(), "tyravex-update-browser-"),
    );
    const dist = path.resolve(__dirname, "../../../../../dist");
    const files = [
      "/update-recovery.html",
      "/update-recovery-worker.js",
      "/update-recovery.js",
      "/update-recovery-translations.json",
    ];
    let healthy = true;
    const server = http.createServer((request, response) => {
      response.setHeader("Cache-Control", "no-store");
      const url = new URL(request.url, "http://127.0.0.1");
      if (files.includes(url.pathname)) {
        response.setHeader(
          "Content-Type",
          url.pathname.endsWith(".html")
            ? "text/html; charset=utf-8"
            : url.pathname.endsWith(".json")
              ? "application/json"
              : "application/javascript",
        );
        return response.end(
          fs.readFileSync(path.join(dist, url.pathname.slice(1))),
        );
      }
      if (url.pathname === "/api/status/build") {
        response.statusCode = healthy ? 200 : 503;
        response.setHeader("Content-Type", "application/json");
        return response.end(JSON.stringify({ healthy }));
      }
      if (url.pathname.startsWith("/api/")) {
        response.statusCode = 401;
        return response.end("private API response");
      }
      response.setHeader("Content-Type", "text/html");
      response.end(
        '<!doctype html><meta charset="utf-8"><h1 id="panel">Panel fixture</h1>',
      );
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const child = spawn(
      browser,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--disable-background-networking",
        "--no-default-browser-check",
        "--remote-debugging-port=0",
        "--remote-debugging-address=127.0.0.1",
        `--user-data-dir=${profile}`,
        "about:blank",
      ],
      { windowsHide: true, stdio: "ignore" },
    );
    let socket;
    t.after(async () => {
      socket?.close();
      if (child.exitCode === null)
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            child.kill();
            resolve();
          }, 5000);
          child.once("close", () => {
            clearTimeout(timer);
            resolve();
          });
        });
      await new Promise((resolve) => setTimeout(resolve, 500));
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      assert.equal(path.dirname(profile), path.resolve(os.tmpdir()));
      assert.ok(path.basename(profile).startsWith("tyravex-update-browser-"));
      fs.rmSync(profile, {
        recursive: true,
        force: true,
        maxRetries: 30,
        retryDelay: 100,
      });
    });
    const wait = async (condition) => {
      const until = Date.now() + 12000;
      while (Date.now() < until) {
        const result = await condition();
        if (result) return result;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw Error("Browser condition timed out");
    };
    const marker = path.join(profile, "DevToolsActivePort");
    await wait(() => fs.existsSync(marker));
    const port = fs.readFileSync(marker, "utf8").split("\n")[0];
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then(
      (response) => response.json(),
    );
    socket = new WebSocket(
      targets.find((target) => target.type === "page").webSocketDebuggerUrl,
    );
    await new Promise((resolve) =>
      socket.addEventListener("open", resolve, { once: true }),
    );
    let next = 0;
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++next;
        const timeout = setTimeout(
          () => reject(Error("Browser command timed out")),
          8000,
        );
        const listener = (event) => {
          const message = JSON.parse(event.data);
          if (message.id !== id) return;
          socket.removeEventListener("message", listener);
          clearTimeout(timeout);
          message.error
            ? reject(Error(message.error.message))
            : resolve(message.result);
        };
        socket.addEventListener("message", listener);
        socket.send(JSON.stringify({ id, method, params }));
      });
    const evaluate = async (expression) => {
      const result = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (result.exceptionDetails) throw Error("Browser script failed");
      return result.result.value;
    };
    await send("Page.navigate", {
      url: base + "/admin/settings/system/updates",
    });
    await wait(() => evaluate('!!document.querySelector("#panel")'));
    await evaluate(
      `(async()=>{localStorage.setItem('i18nextLng','pl');await navigator.serviceWorker.register('/update-recovery-worker.js');await navigator.serviceWorker.ready;return true})()`,
    );
    await wait(() => evaluate("!!navigator.serviceWorker.controller"));
    await evaluate(
      `localStorage.setItem('tyravex-update-recovery-v1',JSON.stringify({version:'1.0.1',phase:'STARTING',savedAt:Date.now()}));navigator.serviceWorker.controller.postMessage({type:'TYRAVEX_UPDATE_RECOVERY',active:true});true`,
    );
    await wait(() =>
      evaluate(`caches.match('/update-recovery-active').then(Boolean)`),
    );
    healthy = false;
    await send("Page.reload");
    await wait(() =>
      evaluate('!!document.querySelector("#message")?.textContent'),
    );
    const text = await evaluate("document.body.innerText");
    assert.ok(text.includes("1.0.1"));
    assert.ok(text.includes("Oczekiwanie na ponowne połączenie"));
    assert.equal(text.includes("Aktualizacja zakończona pomyślnie"), false);
    await evaluate(`fetch('/api/private-fixture').then(()=>true)`);
    const cached = await evaluate(
      `caches.open('tyravex-update-recovery-v1').then(cache=>cache.keys()).then(keys=>keys.map(key=>new URL(key.url).pathname))`,
    );
    assert.equal(
      cached.some((name) => name.startsWith("/api/")),
      false,
    );
    assert.equal(cached.includes("/admin/settings/system/updates"), false);
    healthy = true;
    await wait(() => evaluate('!!document.querySelector("#panel")'));
    await send("Browser.close").catch(() => undefined);
  },
);
