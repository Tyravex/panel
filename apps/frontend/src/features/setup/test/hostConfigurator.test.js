// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";
import { mountConfigurator } from "../../../../../../deployment/configurator/web/app.js";
import { readConfiguration, summaryRows, safePanelUrl } from "../../../../../../deployment/configurator/web/form.js";
import en from "@/shared/i18n/locales/en/hostSetup.json";
import pl from "@/shared/i18n/locales/pl/hostSetup.json";
import enCommon from "@/shared/i18n/locales/en/common.json";
import plCommon from "@/shared/i18n/locales/pl/common.json";
const html = readFileSync(resolve(process.cwd(), "../../deployment/configurator/web/index.html"), "utf8");
const token = "ab".repeat(32), planId = "11111111-1111-4111-8111-111111111111";
let instance, fetcher, routes, storage;
const response = (value, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => value });
const id = (value) => document.getElementById(value);
const set = (name, value, event = "input") => { id(name).value = value; fireEvent[event](id(name)); };
const calls = (suffix) => fetcher.mock.calls.filter(([url]) => url.endsWith(suffix));
function plan(extra = {}) { return { planId, expiresAt: new Date(Date.now() + 60000).toISOString(), ready: true, summary: {target:"docker",directory:"/tmp/tyravex-new",postgres:{host:"db.example.test",password:"must-not-render"},password:"must-not-render"}, checks:[{key:"directory",status:"passed",code:"READY"}], actions:["PREPARE_FILES"], ...extra }; }
beforeEach(() => {
 document.documentElement.innerHTML = new DOMParser().parseFromString(html, "text/html").documentElement.innerHTML;
 storage = { getItem:vi.fn(() => null), setItem:vi.fn() };
 routes = {
  meta:()=>response({platform:"linux",defaultDirectory:"/tmp/tyravex-new",defaultPublicUrl:"http://localhost:8080",defaultHttpPort:8080,defaultBackendPort:3001}),
  status:()=>response({job:null}),check:()=>response(plan()),
  "test-connection":()=>response({ok:true,code:"READY"}),
  apply:()=>response({jobId:"example-job",state:"RUNNING",phase:"PREPARING",startedAt:new Date().toISOString()},202),
 };
 fetcher = vi.fn(async (url, options) => {
  if(url==="/assets/i18n/en.json")return response({...en, common: enCommon.common});
  if(url==="/assets/i18n/pl.json")return response({...pl, common: plCommon.common});
  const name=url.split("/").at(-1);
  if(!routes[name])throw new Error("Unexpected installer route");
  return routes[name](options);
 });
});
afterEach(()=>{instance?.destroy();instance=null;document.body.replaceChildren();vi.restoreAllMocks();});
async function mount(){instance=mountConfigurator({document,fetch:fetcher,storage,pollInterval:10});await instance.ready;}
async function unlock(){set("operator-token",token);fireEvent.submit(id("unlock-form"));await waitFor(()=>expect(id("configuration-fields").disabled).toBe(false));}
async function check(){fireEvent.submit(id("configuration-form"));await waitFor(()=>expect(id("plan-section").hidden).toBe(false));}
function confirm(){fireEvent.click(id("confirm-new"));fireEvent.click(id("confirm-migrations"));}
it("uses a flag dropdown with Escape and outside dismissal while preserving configuration", async () => {
 await mount();await unlock();set("directory","/tmp/my-new-install");
 expect(id("language-options").hidden).toBe(true);
 fireEvent.click(id("language-trigger"));expect(id("language-trigger").getAttribute("aria-expanded")).toBe("true");
 fireEvent.click(document.querySelector('[data-language="pl"]'));
 await waitFor(()=>expect(document.documentElement.lang).toBe("pl"));
 expect(id("current-language-name").textContent).toBe("Polski");expect(id("language-options").hidden).toBe(true);
 expect(id("directory").value).toBe("/tmp/my-new-install");
 fireEvent.click(id("language-trigger"));fireEvent.keyDown(document,{key:"Escape"});
 expect(id("language-options").hidden).toBe(true);expect(document.activeElement).toBe(id("language-trigger"));
 fireEvent.click(id("language-trigger"));fireEvent.pointerDown(document.body);expect(id("language-options").hidden).toBe(true);
 expect(calls("/apply")).toHaveLength(0);
 expect(id('host-copyright').textContent).toBe(plCommon.common.copyright.replace('{{year}}',String(new Date().getFullYear())));
 expect(document.querySelector('footer').textContent).not.toContain('Powered by');
});
it("shows the current host stage and numbers optional connection stages consistently",async()=>{
 await mount();
 expect(document.querySelector('[aria-current="step"]').dataset.hostStep).toBe("unlock");
 await unlock();expect(document.querySelector('[aria-current="step"]').dataset.hostStep).toBe("configuration");
 expect(document.querySelector('[data-host-step="services"]').hidden).toBe(true);
 expect(document.querySelector('[data-host-index="plan"]').textContent).toBe("3");
 set("target","native","change");
 expect(document.querySelector('[data-host-step="services"]').hidden).toBe(false);
 expect(document.querySelector('[data-host-index="plan"]').textContent).toBe("4");
 await check();expect(document.querySelector('[aria-current="step"]').dataset.hostStep).toBe("plan");
 expect(calls("/apply")).toHaveLength(0);
});
it("sends the operator code only in an API header and never starts installation during unlock or check",async()=>{
 await mount();await unlock();await check();
 expect(calls("/apply")).toHaveLength(0);
 const apiCalls=fetcher.mock.calls.filter(([url])=>url.startsWith("/api/"));
 for(const [url,options] of apiCalls){expect(url).not.toContain(token);expect(options.headers["X-Tyravex-Installer-Token"]).toBe(token);expect(options.credentials).toBe("omit");}
 expect(storage.setItem).not.toHaveBeenCalled();expect(id("apply-plan").disabled).toBe(true);
 expect(id("plan-summary").textContent).not.toContain("must-not-render");
});
it("unconditionally invalidates a reviewed plan when a configuration field changes",async()=>{
 await mount();await unlock();await check();confirm();expect(id("apply-plan").disabled).toBe(false);
 set("directory","/tmp/another-installation");expect(id("plan-section").hidden).toBe(true);expect(id("apply-plan").disabled).toBe(true);expect(id("confirm-new").checked).toBe(false);
 fireEvent.click(id("apply-plan"));expect(calls("/apply")).toHaveLength(0);
});
it("discards a check response if the configuration changed while it was being checked",async()=>{
 let finish;routes.check=()=>new Promise(resolve=>{finish=resolve;});await mount();await unlock();fireEvent.submit(id("configuration-form"));await waitFor(()=>expect(calls("/check")).toHaveLength(1));
 set("directory","/tmp/newer-choice");finish(response(plan()));await waitFor(()=>expect(id("configuration-fields").disabled).toBe(false));expect(id("plan-section").hidden).toBe(true);
});
it("keeps basic Docker credentials out of its request and exposes the essential native connections",async()=>{
 await mount();await unlock();set("postgres-password","unused-secret");
 let configuration=readConfiguration(id("configuration-form"));expect(configuration.infrastructure).toBe("managed");expect(configuration.postgres).toBeUndefined();expect(configuration.redis).toBeUndefined();
 set("target","native","change");expect(id("external-services").hidden).toBe(false);expect(id("native-help").hidden).toBe(false);
 set("postgres-password","test-db-password");set("redis-password","test-redis-password");configuration=readConfiguration(id("configuration-form"));expect(configuration.infrastructure).toBe("external");expect(configuration.postgres.password).toBe("test-db-password");
 fireEvent.click(id("test-postgres"));await waitFor(()=>expect(id("postgres-result").hidden).toBe(false));expect(id("postgres-result").textContent).toBe(en.hostSetup.connectionPassed);expect(storage.setItem).not.toHaveBeenCalled();
});
it("requires both confirmations and sends one apply, then polls only GET until ready",async()=>{
 await mount();await unlock();await check();fireEvent.click(id("confirm-new"));expect(id("apply-plan").disabled).toBe(true);fireEvent.click(id("confirm-migrations"));
 routes.status=()=>response({job:{jobId:"example-job",state:"SUCCEEDED",phase:"READY",url:"http://localhost:8080/setup",startedAt:new Date().toISOString()}});
 fireEvent.click(id("apply-plan"));await waitFor(()=>expect(id("open-panel").hidden).toBe(false));
 expect(calls("/apply")).toHaveLength(1);expect(JSON.parse(calls("/apply")[0][1].body)).toEqual({planId,confirmation:true,allowMigrations:true});
 for(const [,options] of calls("/status"))expect(options.method).toBe("GET");expect(id("open-panel").href).toBe("http://localhost:8080/setup");
});
it("does not replay apply after an uncertain network response and keeps status refresh available",async()=>{
 routes.apply=()=>{throw new TypeError("Lost response");};await mount();await unlock();await check();confirm();fireEvent.click(id("apply-plan"));
 await waitFor(()=>expect(id("job-state").textContent).toBe(en.hostSetup.state_UNKNOWN));
 await new Promise(resolve=>setTimeout(resolve,35));expect(calls("/apply")).toHaveLength(1);expect(calls("/status").length).toBeGreaterThan(1);expect(id("apply-plan").disabled).toBe(true);
});
it("renders summary data as text and treats non-string error codes as a translated generic error",async()=>{
 routes.check=()=>response(plan({summary:{directory:'<img src=x onerror="alert(1)">',password:"never-visible"}}));await mount();await unlock();await check();
 expect(id("plan-summary").querySelector("img")).toBeNull();expect(id("plan-summary").textContent).toContain("<img");expect(id("plan-summary").textContent).not.toContain("never-visible");
 routes.check=()=>response({code:{message:"private-server-error"}},400);fireEvent.submit(id("configuration-form"));await waitFor(()=>expect(id("global-message").hidden).toBe(false));expect(id("global-message").textContent).toBe(en.hostSetup.code_REQUEST_FAILED);expect(document.body.textContent).not.toContain("private-server-error");
});
it("supports an explicit language choice and keyboard-dismissable information buttons without persisting credentials",async()=>{
 await mount();fireEvent.click(document.querySelector('[data-language="pl"]'));await waitFor(()=>expect(document.documentElement.lang).toBe("pl"));expect(storage.setItem).toHaveBeenCalledExactlyOnceWith("tyravex.installer.language","pl");
 await unlock();const info=document.querySelector('[data-tooltip="directory-help"]');info.focus();expect(document.activeElement).toBe(info);expect(info.tagName).toBe("BUTTON");fireEvent.click(info);expect(id("directory-help").hidden).toBe(false);fireEvent.keyDown(document,{key:"Escape"});expect(id("directory-help").hidden).toBe(true);expect(info.getAttribute("aria-expanded")).toBe("false");
});
it("allows only credential-free HTTP panel links and projects no password fields into summaries",()=>{
 expect(safePanelUrl("javascript:alert(1)")).toBeNull();expect(safePanelUrl("https://user:secret@example.test/setup")).toBeNull();expect(safePanelUrl("https://example.test/setup?token=secret")).toBeNull();
 expect(summaryRows({password:"hidden",postgres:{host:"db.example.test",password:"hidden"}})).toEqual([{label:"postgresHost",value:"db.example.test"}]);
 expect(Object.keys(en.hostSetup).sort()).toEqual(Object.keys(pl.hostSetup).sort());expect(JSON.stringify(pl)).not.toMatch(/\uFFFD|\p{L}\?\p{L}/u);
});

it("describes unavailable native connection tools as pending rather than a successful connection",async()=>{
 routes["test-connection"]=()=>response({ok:false,code:"DEPENDENCIES_MISSING"});await mount();await unlock();set("target","native","change");fireEvent.click(id("test-postgres"));
 await waitFor(()=>expect(id("postgres-result").hidden).toBe(false));expect(id("postgres-result").textContent).toBe(en.hostSetup.code_DEPENDENCIES_MISSING);expect(id("postgres-result").className).toContain("status-warning");expect(id("postgres-result").textContent).not.toBe(en.hostSetup.connectionPassed);
});
it("rejects a stale plan after its expiry without sending apply",async()=>{
 await mount();await unlock();await check();confirm();const future=Date.now()+120000;vi.spyOn(Date,"now").mockReturnValue(future);
 fireEvent.click(id("apply-plan"));expect(id("apply-plan").disabled).toBe(true);expect(calls("/apply")).toHaveLength(0);
});

it("opens help on hover and focus, keeps it hoverable and preserves touch pinning and Escape",async()=>{
 await mount();await unlock();const info=document.querySelector('[data-tooltip="directory-help"]'),group=info.closest(".field"),tooltip=id("directory-help");
 fireEvent.mouseEnter(info);expect(tooltip.hidden).toBe(false);expect(info.getAttribute("aria-expanded")).toBe("true");
 fireEvent.mouseLeave(info);fireEvent.mouseEnter(tooltip);expect(tooltip.hidden).toBe(false);
 fireEvent.mouseLeave(group);expect(tooltip.hidden).toBe(true);
 info.focus();expect(tooltip.hidden).toBe(false);info.blur();expect(tooltip.hidden).toBe(true);
 info.focus();fireEvent.click(info);info.blur();expect(tooltip.hidden).toBe(false);
 fireEvent.click(info);expect(tooltip.hidden).toBe(true);fireEvent.click(info);expect(tooltip.hidden).toBe(false);
 fireEvent.keyDown(document,{key:"Escape"});expect(tooltip.hidden).toBe(true);expect(info.getAttribute("aria-expanded")).toBe("false");
});
it("keeps basic native connections visible and labels an external proxy independently of external databases",async()=>{
 routes.check=()=>response(plan({summary:{target:"native",proxy:"external",infrastructure:"external"}}));await mount();await unlock();
 set("target","native","change");expect(id("external-services").hidden).toBe(false);expect(id("advanced-fields").hidden).toBe(true);
 set("mode","advanced","change");set("proxy","external","change");expect(id("external-proxy-help").hidden).toBe(false);await check();
 expect(id("plan-summary").textContent).toContain(en.hostSetup.externalProxy);expect(id("plan-summary").textContent).toContain(en.hostSetup.external);
 set("mode","basic","change");expect(readConfiguration(id("configuration-form")).proxy).toBe("automatic");expect(id("external-services").hidden).toBe(false);
});
