// 麦当劳 DIY 排版沙盒 — 独立 SillyTavern 伴生扩展入口
// 轻量化待机设计：平时仅注入已同步的排版 CSS 与单节点页面守卫，不加载重编辑器；
// 仅在点击「打开排版沙盒」或运行 /mcd-diy 时，按需动态 import("./sandbox.js")。

import {
  DEFAULT_DIY_CONFIG, DEFAULT_DIY_STORE_V2, profileFor, inspectContract, DEVICE_MEDIA,
  DIY_PRESETS,
  MODULE_DEFS,
  normalizeDiyConfig,
  isDefaultDiyConfig,
  isPageVisible,
  resolveFallbackPage,
  getFirstVisiblePage,
  diffDiyConfig,
  compileDiyCss
} from "./core.mjs";

import { recoveryInfo, bindFlush, readSettings, persist, writeDraft } from "./storage.mjs";
const EXT_VERSION = "1.3.0";
const HOME_PAGE = "https://github.com/Xiaxiii/Minecraft";
const EXT_ID = "mcdonalds-diy";
let booted = false;
let diyEnabled = true;
let syncedConfig = normalizeDiyConfig();
let liveStore;
const hosts=[
 {id:"mcd-root",name:"麦当劳",api:()=>globalThis.__mcdonalds},
 {id:"pa-root",name:"焦香鸡翅",api:()=>globalThis.__presetAtelier}
];
const connected=h=>typeof h.api()?.open==="function";
let selected;
const current=()=>selected || hosts.find(connected) || hosts[0];
function inspectHost(h){
 const root=document.getElementById(h.id);
 if(!root)return;
 h.contract=inspectContract(root,h.api()?.version);
}
const warnings=()=>hosts.flatMap(h=>(h.contract?.missing||[]).map(msg=>h.name+" · "+msg));
let writing = false;
const activeConfig = () => profileFor(liveStore, window.innerWidth);
function setLive(store) {
  liveStore = store;
  syncedConfig = activeConfig();
  diyEnabled = store.enabled;
}
function changed(store) {
  return store.useDeviceProfiles || !isDefaultDiyConfig(store.profiles.common);
}
function switchDevice() {
  syncedConfig = activeConfig();
  enforceVisiblePage();
  updateExtensionCardAndHostBar();
}
async function commitSettings(cfg, enabled) {
  if (writing) return { ok: false, persistedTo: [], error: "正在保存，请稍后重试" };
  writing = true;
  try {
    const result = await persist(cfg, enabled);
    if (result.ok) {
      setLive(result.store);
    }
    return result;
  } catch (e) {
    return { ok: false, persistedTo: [], error: e.message };
  } finally {
    writing = false;
    updateExtensionCardAndHostBar();
  }
}
let sandboxMod = null;
let sandboxModPromise = null;
let headObserver = null;
let bodyObserver = null;
function getConnectionInfo() {
  const host = current().api();
  const connected = Boolean(host && typeof host.open === "function");
  return {
    connected,
    version: connected ? String(host.version || "") : ""
  };
}

function ensureDiyStyleElement() {
  let el = document.getElementById("mcd-diy-style");
  if (!el) {
    el = document.createElement("style");
    el.id = "mcd-diy-style";
    document.head.appendChild(el);
  } else if (document.head.lastElementChild !== el) {
    document.head.appendChild(el);
  }
  return el;
}

function applyCssConfig(cfg, options = {}) {
  const { inStage } = options;
  const styleEl = ensureDiyStyleElement();
  const normalized = inStage ? normalizeDiyConfig(cfg) : cfg;

  if (!inStage && (!diyEnabled || !changed(normalized))) {
    styleEl.textContent = "";
    document.documentElement.removeAttribute("data-mcd-diy-synced");
    window.dispatchEvent(new Event("resize"));
    return;
  }

  const targets=inStage?[current()]:hosts.filter(h=>connected(h)&&!h.contract?.degraded);
  const css=compileDiyCss(normalized, options);
  styleEl.textContent=targets.map(h=>h.id==="pa-root"?css.replaceAll("#mcd-root","#pa-root"):css).join("\n");

  if (diyEnabled && changed(liveStore)) {
    document.documentElement.setAttribute("data-mcd-diy-synced", "1");
  } else {
    document.documentElement.removeAttribute("data-mcd-diy-synced");
  }

  requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
}

function applyLiveSyncedCss() {
  if (sandboxMod?.isSandboxOpen?.()) return;
  applyCssConfig(liveStore, { inStage: false, stageWidth: 0 });
}

function enforceVisiblePage(){
 if(!diyEnabled||sandboxMod?.isSandboxOpen?.())return;
 for(const h of hosts){
   const root=h.root;
   if(!root?.isConnected || root.hidden || h.contract?.degraded || !h.contract || h.redirecting)continue;
   const key=root.dataset.paPageKey;
   if(!key||isPageVisible(activeConfig(),key))continue;
   h.redirecting=true;
   try{ h.api()?.open?.(resolveFallbackPage(activeConfig(),key)); }
   finally{queueMicrotask(()=>h.redirecting=false)}
 }
}
function attachMcdRootGuard(){
 for(const h of hosts){
   const root=document.getElementById(h.id);
   if(!root||root===h.root)continue;
   h.observer?.disconnect();
   h.root=root;
   h.contract=null;
   h.observer=new MutationObserver(enforceVisiblePage);
   h.observer.observe(root,{attributes:true,attributeFilter:["hidden","data-pa-page-key"]});
   requestAnimationFrame(()=>{
     if(!root.isConnected||h.root!==root)return;
     inspectHost(h);
     applyLiveSyncedCss();
     enforceVisiblePage();
     updateExtensionCardAndHostBar();
   });
 }
 enforceVisiblePage();
}

async function useFavorite(id){
 const fav=liveStore.favorites.find(f=>f.id===id);
 if(!fav || sandboxMod?.isSandboxOpen?.()){updateExtensionCardAndHostBar();return}
 const data={...liveStore,...fav.config,activeFavoriteId:id};
 const result=await commitSettings(data,true);
 if(result.ok){
   applyLiveSyncedCss();
   attachMcdRootGuard();
 }
 showHostToast(result.ok?"已切换 · "+fav.name:result.error);
}
function showHostToast(msg) {
  let el = document.getElementById("host-diy-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "host-diy-toast";
    el.className = "host-diy-toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("on");
  clearTimeout(el.__timer);
  el.__timer = setTimeout(() => {
    el.classList.remove("on");
  }, 2400);
}

// ============================================================================
// 伴生扩展设置卡片（挂载至 SillyTavern #extensions_settings2 / #extensions_settings）
// ============================================================================

function injectExtensionCardStyles() {
  if (document.getElementById("mcd-diy-ext-style")) return;
  const st = document.createElement("style");
  st.id = "mcd-diy-ext-style";
  st.textContent = `
    #mcd-diy-ext-settings {
      margin-top: 22px;
      padding-top: 16px;
      border-top: 1px solid rgba(35, 32, 30, 0.12);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      color: #262320;
    }
    #mcd-diy-ext-settings * {
      box-sizing: border-box;
    }
    #mcd-diy-ext-settings .diy-ext-drawer-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 4px 10px;
      padding: 6px 2px 8px;
      cursor: pointer;
      user-select: none;
    }
    #mcd-diy-ext-settings .diy-ext-head-left {
      display: flex;
      align-items: baseline;
      gap: 7px;
      min-width: 0;
    }
    #mcd-diy-ext-settings .diy-ext-title {
      font-size: 16px;
      font-weight: 700;
      color: #23201e;
      white-space: nowrap;
    }
    #mcd-diy-ext-settings .diy-ext-ver {
      font-size: 12px;
      color: #7c746c;
      font-weight: 500;
      white-space: nowrap;
    }
    #mcd-diy-ext-settings .diy-ext-conn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
      color: #4f6f46;
      white-space: nowrap;
    }
    #mcd-diy-ext-settings .diy-ext-conn.is-off {
      color: #a65c17;
    }
    #mcd-diy-ext-settings .diy-ext-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
      flex: none;
    }
    #mcd-diy-ext-settings .diy-ext-intro {
      font-size: 13.5px;
      color: #5d564f;
      line-height: 1.5;
      margin: 2px 0 12px;
    }
    #mcd-diy-ext-settings .diy-ext-actions {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 10px;
      margin-bottom: 12px;
    }
    #mcd-diy-ext-settings .diy-ext-btn {
      appearance: none;
      height: 42px;
      border-radius: 11px;
      border: 1px solid rgba(35, 32, 30, 0.14);
      background: #ffffff;
      color: #23201e;
      font: inherit;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      transition: background 0.14s, border-color 0.14s, opacity 0.14s;
    }
    #mcd-diy-ext-settings .diy-ext-btn:hover {
      background: #f8f6f2;
      border-color: rgba(35, 32, 30, 0.28);
    }
    #mcd-diy-ext-settings .diy-ext-btn-primary {
      background: #23201e;
      border-color: #23201e;
      color: #ffffff;
    }
    #mcd-diy-ext-settings .diy-ext-btn-primary:hover {
      background: #35312e;
      border-color: #35312e;
    }
    #mcd-diy-ext-settings .diy-ext-card {
      background: rgba(255, 255, 255, 0.56);
      border: 1px solid rgba(35, 32, 30, 0.1);
      border-radius: 14px;
      overflow: hidden;
    }
    #mcd-diy-ext-settings .diy-ext-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 11px 14px;
      border-bottom: 1px solid rgba(35, 32, 30, 0.08);
    }
    #mcd-diy-ext-settings .diy-ext-row:last-child {
      border-bottom: 0;
    }
    #mcd-diy-ext-settings .diy-ext-k {
      font-size: 13.5px;
      color: #5b544d;
      font-weight: 500;
      flex: none;
    }
    #mcd-diy-ext-settings .diy-ext-vwrap {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      min-width: 0;
      text-align: right;
    }
    #mcd-diy-ext-settings .diy-ext-v {
      font-size: 13px;
      color: #262320;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    #mcd-diy-ext-settings .diy-ext-v.is-muted {
      color: #7c746c;
      font-weight: 500;
    }
    #mcd-diy-ext-settings .diy-ext-mini {
      appearance: none;
      border: 1px solid rgba(35, 32, 30, 0.16);
      background: #ffffff;
      color: #262320;
      height: 28px;
      padding: 0 10px;
      border-radius: 8px;
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    #mcd-diy-ext-settings .diy-ext-mini:hover {
      background: #f5f2ec;
      border-color: rgba(35, 32, 30, 0.3);
    }
    #mcd-diy-ext-settings .diy-ext-switch {
      position: relative;
      display: inline-flex;
      width: 42px;
      height: 24px;
      flex: none;
      cursor: pointer;
    }
    #mcd-diy-ext-settings .diy-ext-switch input {
      position: absolute;
      opacity: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      cursor: pointer;
    }
    #mcd-diy-ext-settings .diy-ext-track {
      width: 42px;
      height: 24px;
      border-radius: 999px;
      background: rgba(35, 32, 30, 0.22);
      transition: background 0.16s;
      position: relative;
    }
    #mcd-diy-ext-settings .diy-ext-track::after {
      content: "";
      position: absolute;
      top: 3px;
      left: 3px;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
      transition: transform 0.16s;
    }
    #mcd-diy-ext-settings .diy-ext-switch input:checked + .diy-ext-track {
      background: #23201e;
    }
    #mcd-diy-ext-settings .diy-ext-switch input:checked + .diy-ext-track::after {
      transform: translateX(18px);
    }
    #mcd-diy-ext-settings .diy-ext-fold {
      margin-top: 10px;
      background: rgba(255, 255, 255, 0.52);
      border: 1px solid rgba(35, 32, 30, 0.1);
      border-radius: 12px;
      padding: 10px 14px;
    }
    #mcd-diy-ext-settings .diy-ext-fold summary {
      cursor: pointer;
      font-size: 13.5px;
      font-weight: 700;
      color: #262320;
      list-style: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    #mcd-diy-ext-settings .diy-ext-fold summary::-webkit-details-marker {
      display: none;
    }
    #mcd-diy-ext-settings .diy-ext-fold-body {
      margin-top: 8px;
      font-size: 12.5px;
      color: #5d564f;
      line-height: 1.6;
    }
    #mcd-diy-ext-settings .diy-ext-fold-body code {
      background: rgba(35, 32, 30, 0.08);
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 11.5px;
    }
    .host-diy-toast {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%) translateY(10px);
      z-index: 2147483640;
      background: #221f1c;
      color: #ffffff;
      padding: 8px 15px;
      border-radius: 9px;
      font-size: 13px;
      font-weight: 600;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.16s, transform 0.16s;
      box-shadow: 0 10px 26px rgba(34, 31, 28, 0.22);
    }
    .host-diy-toast.on {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }
  `;
  document.head.appendChild(st);
}

function summarizeSyncedConfig() {
  const changes = diffDiyConfig(syncedConfig);
  if (changes.length === 0) return { hasCustom: false, text: "原厂标准（全部页面开启）" };
  const parts = [];
  if (syncedConfig.hiddenModules.length > 0) {
    const names = syncedConfig.hiddenModules
      .map((id) => MODULE_DEFS.find((m) => m.id === id)?.label || id)
      .slice(0, 3);
    const suffix = syncedConfig.hiddenModules.length > 3 ? ` 等 ${syncedConfig.hiddenModules.length} 栏` : "";
    parts.push(`关闭 ${names.join("、")}${suffix}`);
  }
  const presetObj = DIY_PRESETS.find((p) => p.id === syncedConfig.presetId);
  if (presetObj && presetObj.id !== "default") {
    parts.push(presetObj.name);
  }
  parts.push(`${changes.length} 项改动`);
  return { hasCustom: true, text: parts.join(" · ") };
}

function updateExtensionCardAndHostBar() {
  const conn = getConnectionInfo();
  const summary = summarizeSyncedConfig();

  // 1. 宿主页顶部快捷条（若存在）
  const badge = document.getElementById("diy-status-badge");
  const resetBtn = document.getElementById("reset-diy");
  const openDiyBtn = document.getElementById("open-diy");
  if (badge) {
    if (!diyEnabled) {
      badge.textContent = "DIY 接管已暂停（原厂）";
      badge.classList.remove("is-synced");
    } else if (summary.hasCustom) {
      badge.textContent = `伴生扩展已同步 · ${summary.text}`;
      badge.classList.add("is-synced");
    } else {
      badge.textContent = "原厂默认排版";
      badge.classList.remove("is-synced");
    }
  }
  if (resetBtn) resetBtn.hidden = !summary.hasCustom;
  if (openDiyBtn) openDiyBtn.setAttribute("data-has-custom", diyEnabled && summary.hasCustom ? "1" : "0");

  // 2. 独立伴生扩展设置卡片
  const card = document.getElementById("mcd-diy-ext-settings");
  if (!card) return;

  const picker=card.querySelector("[data-diy-host]");
  picker.value=current().id;
  const fav=card.querySelector("[data-diy-favorite]");
  fav.replaceChildren(new Option("切换收藏方案",""),...liveStore.favorites.map(f=>new Option(f.name,f.id)));
  fav.value=liveStore.activeFavoriteId||"";
  fav.disabled=!liveStore.favorites.length || !!sandboxMod?.isSandboxOpen?.();
  const note=card.querySelector("[data-diy-warning]");
  const {warning,backup}=recoveryInfo();
  note.hidden=!warning && !warnings().length;
  note.querySelector("span").textContent=[warning,warnings().join("、"),hosts.some(h=>h.contract?.degraded)?"已暂停布局接管，保留本体界面":""].filter(Boolean).join(" · ");
  note.querySelector("button").hidden=!backup;
  const connBadge = card.querySelector("[data-diy-conn-badge]");
  const connVal = card.querySelector("[data-diy-conn-val]");
  const reconnectBtn = card.querySelector("[data-diy-act='reconnect']");
  if (connBadge) {
    connBadge.classList.toggle("is-off", !conn.connected);
    connBadge.innerHTML = `<span class="diy-ext-dot" aria-hidden="true"></span>${conn.connected ? `已连接本体${conn.version ? ` v${conn.version}` : ""}` : "未检测到本体"}`;
  }
  if (connVal) {
    connVal.textContent = conn.connected
      ? `${current().name}${conn.version ? ` v${conn.version}` : ""}`
      : "所选扩展未连接";
    connVal.classList.toggle("is-muted", !conn.connected);
  }
  if (reconnectBtn) reconnectBtn.hidden = conn.connected;

  const stateVal = card.querySelector("[data-diy-state-val]");
  const cardResetBtn = card.querySelector("[data-diy-act='reset']");
  if (stateVal) {
    stateVal.textContent = !diyEnabled ? `已暂停（保留 ${diffDiyConfig(syncedConfig).length} 项配置）` : summary.text;
    stateVal.classList.toggle("is-muted", !diyEnabled || !summary.hasCustom);
  }
  if (cardResetBtn) cardResetBtn.hidden = !summary.hasCustom;

  const enableInput = card.querySelector("[data-diy-opt='enabled']");
  if (enableInput instanceof HTMLInputElement) {
    enableInput.checked = diyEnabled;
  }
}

function mountExtensionSettingsCard() {
  if (document.getElementById("mcd-diy-ext-settings")) {
    updateExtensionCardAndHostBar();
    return;
  }
  const host = document.getElementById("extensions_settings2") || document.getElementById("extensions_settings");
  if (!host) return;

  injectExtensionCardStyles();

  const box = document.createElement("div");
  box.id = "mcd-diy-ext-settings";
  box.className = "extension_container";
  box.innerHTML = `
    <div class="inline-drawer">
      <div class="inline-drawer-toggle inline-drawer-header diy-ext-drawer-head">
        <div class="diy-ext-head-left">
          <span class="diy-ext-title">麦当劳 · 排版沙盒 DIY</span>
          <span class="diy-ext-ver">独立伴生扩展 v${EXT_VERSION}</span>
        </div>
        <span class="diy-ext-conn" data-diy-conn-badge></span>
      </div>
      <div class="inline-drawer-content">
        <div class="diy-ext-intro">选择预览对象。同步后，麦当劳与焦香鸡翅共用此布局。</div>
        <div class="diy-ext-row">
          <select data-diy-host aria-label="预览扩展" style="max-width:46%"><option value="mcd-root">麦当劳</option><option value="pa-root">焦香鸡翅</option></select>
          <select data-diy-favorite aria-label="切换收藏方案" style="max-width:52%"></select>
        </div>
        <div class="diy-ext-actions">
          <button type="button" class="diy-ext-btn diy-ext-btn-primary" data-diy-act="open-sandbox">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="M9 12h12"/></svg>
            <span>打开排版沙盒</span>
          </button>
          <button type="button" class="diy-ext-btn" data-diy-act="open-modules">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="6"/><circle cx="16" cy="12" r="3"/></svg>
            <span>自选功能页开关</span>
          </button>
        </div>

        <div class="diy-ext-card">
          <div class="diy-ext-row">
            <span class="diy-ext-k">本体连接</span>
            <div class="diy-ext-vwrap">
              <span class="diy-ext-v" data-diy-conn-val></span>
              <button type="button" class="diy-ext-mini" data-diy-act="reconnect" hidden>重新连接</button>
            </div>
          </div>
          <div class="diy-ext-row">
            <span class="diy-ext-k">当前方案</span>
            <div class="diy-ext-vwrap">
              <span class="diy-ext-v" data-diy-state-val></span>
              <button type="button" class="diy-ext-mini" data-diy-act="reset" hidden>恢复原厂</button>
            </div>
          </div>
          <div class="diy-ext-row">
            <span class="diy-ext-k">启用 DIY 接管</span>
            <label class="diy-ext-switch" title="暂停后瞬间恢复原厂界面，保留配置不丢失">
              <input type="checkbox" data-diy-opt="enabled" aria-label="启用 DIY 排版与模块开关" ${diyEnabled ? "checked" : ""}>
              <span class="diy-ext-track" aria-hidden="true"></span>
            </label>
          </div>
        </div>

        <details class="diy-ext-fold">
          <summary><span>作为独立扩展安装到 SillyTavern</span><span style="color:#7c746c;font-weight:500;font-size:12px;">展开说明</span></summary>
          <div class="diy-ext-fold-body">
            在「扩展 → 安装扩展」粘贴 <code>${HOME_PAGE}</code>。DIY 与麦当劳本体独立更新。发送 <code>/mcd-diy</code> 打开沙盒。
          </div>
        </details>
      </div>
    </div>
  `;

  box.querySelector("[data-diy-host]").onchange=e=>{
    if(!sandboxMod?.isSandboxOpen?.())selected=hosts.find(h=>h.id===e.target.value);
    updateExtensionCardAndHostBar();
  };
  box.querySelector("[data-diy-favorite]").onchange=e=>useFavorite(e.target.value);
  box.addEventListener("click", (e) => {
    const t = e.target instanceof Element ? e.target.closest("[data-diy-act]") : null;
    if (!t) return;
    const act = t.getAttribute("data-diy-act");
    if (act === "open-sandbox") {
      openDiySandbox();
    } else if (act === "open-modules") {
      openDiySandbox({ tab: "modules" });
    } else if (act === "reset") {
      resetSyncedToDefault();
    } else if (act === "reconnect") {
      attachMcdRootGuard();
      updateExtensionCardAndHostBar();
      const conn = getConnectionInfo();
      showHostToast(conn.connected ? `已连接到${current().name} v${conn.version}` : "仍未检测到所选扩展，请确认本体扩展已启用");
    }
  });

  box.addEventListener("change", (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.getAttribute("data-diy-opt") === "enabled") {
      setDiyEnabled(t.checked);
    }
  });

  const warning = document.createElement("div");
  warning.dataset.diyWarning="";
  warning.style.cssText="background:#fff2ce;color:#694100;padding:8px;border-radius:6px";
  warning.innerHTML='<span></span> <button type="button">查看备份</button>';
  warning.querySelector("button").onclick=()=>openDiySandbox({recover:true});
  box.prepend(warning);
  host.appendChild(box);
  updateExtensionCardAndHostBar();
}

function mountWandMenuEntry() {
  if (document.getElementById("mcd-diy-menu-entry")) return;
  const menu = document.getElementById("extensionsMenu");
  if (!menu) return;
  const item = document.createElement("div");
  item.id = "mcd-diy-menu-entry";
  item.className = "list-group-item flex-container flexGap5 interactable";
  item.setAttribute("tabindex", "0");
  item.innerHTML = `<i class="fa-solid fa-sliders"></i><span>麦当劳 DIY 排版沙盒</span>`;
  item.addEventListener("click", () => openDiySandbox());
  menu.appendChild(item);
}

function registerSlashCommand() {
  try {
    const ctx = globalThis.SillyTavern?.getContext?.();
    if (!ctx) return;
    if (ctx.SlashCommandParser && ctx.SlashCommand) {
      ctx.SlashCommandParser.addCommandObject(
        ctx.SlashCommand.fromProps({
          name: "mcd-diy",
          aliases: ["麦当劳排版"],
          helpString: "打开麦当劳 DIY 排版与模块开关沙盒",
          callback: () => {
            openDiySandbox();
            return "";
          }
        })
      );
    } else if (ctx.registerSlashCommand) {
      ctx.registerSlashCommand(
        "mcd-diy",
        () => {
          openDiySandbox();
          return "";
        },
        ["麦当劳排版"],
        "打开麦当劳 DIY 排版与模块开关沙盒"
      );
    }
  } catch (err) {
    console.warn("[麦当劳 DIY] 注册斜杠命令失败", err);
  }
}

// ============================================================================
// 懒加载沙盒模块与核心 API
// ============================================================================

async function loadSandboxModule() {
  if (sandboxMod) return sandboxMod;
  if (!sandboxModPromise) {
    sandboxModPromise = import("./sandbox.js").then((mod) => {
      sandboxMod = mod;
      updateExtensionCardAndHostBar();
      return mod;
    });
  }
  return sandboxModPromise;
}

function makeSandboxBridge() {
  return {
    getSyncedConfig: () => structuredClone(activeConfig()),
    getStore: () => structuredClone(liveStore),
    getWarning: () => warnings().join("、"),
    applyCss: (cfg, opts) => applyCssConfig(cfg, opts),
    rootId:current().id,
    saveFavorites: (favorites,activeFavoriteId)=>commitSettings({...liveStore,favorites,activeFavoriteId},diyEnabled),
    onSync: nextCfg => commitSettings({...nextCfg,ttMode:liveStore.ttMode}, true),
    onClose: () => {
      applyLiveSyncedCss();
      attachMcdRootGuard();
      enforceVisiblePage();
      updateExtensionCardAndHostBar();
    },
    openMcdPage: (pageKey) => {
      current().api()?.open?.(pageKey);
      attachMcdRootGuard();
    },
    getConnectionInfo,
    showHostToast
  };
}

export async function openDiySandbox(opts = {}) {
  const conn = getConnectionInfo();
  if (!conn.connected) {
    showHostToast("请先启用所选的麦当劳或焦香鸡翅扩展");
    return false;
  }
  const h=current();
  if(h.contract?.degraded){
    inspectHost(h);
    if(h.contract.degraded){showHostToast("本体界面不兼容，请检查扩展卡片");return false}
  }
  selected=h;
  const mod = await loadSandboxModule();
  const opened=mod.openSandbox(makeSandboxBridge(), opts);
  updateExtensionCardAndHostBar();
  return opened;
}

export function closeDiySandbox(opts = {}) {
  sandboxMod?.closeSandbox?.(opts);
}

export async function setDiyEnabled(enabled) {
  const result = await commitSettings(liveStore, Boolean(enabled));
  if (result.ok) {
    applyLiveSyncedCss();
    if (diyEnabled) attachMcdRootGuard();
  }
  showHostToast(result.ok ? (diyEnabled ? "已启用 DIY" : "已暂停 DIY") : result.error);
  return result;
}

export async function resetSyncedToDefault() {
  const result = await commitSettings({...liveStore, ...structuredClone(DEFAULT_DIY_STORE_V2), historySnapshots:liveStore.historySnapshots, favorites:liveStore.favorites, ttMode:liveStore.ttMode}, diyEnabled);
  if (result.ok) {
    writeDraft(liveStore);
    sandboxMod?.resetDraftConfig?.();
    applyLiveSyncedCss();
  }
  showHostToast(result.ok ? "已恢复原厂默认排版与全部功能页" : result.error);
  return result;
}

export function openConnectedMcd() {
  const conn = getConnectionInfo();
  if (!conn.connected) {
    showHostToast("未检测到所选扩展");
    return;
  }
  if (sandboxMod?.isSandboxOpen?.()) {
    sandboxMod.closeSandbox({ keepMcdOpen: true });
    return;
  }
  applyLiveSyncedCss();
  const target = diyEnabled ? getFirstVisiblePage(syncedConfig) : undefined;
  current().api().open(target);
  attachMcdRootGuard();
}

function wireHostPageQuickBar() {
  const openDiyBtn = document.getElementById("open-diy");
  if (openDiyBtn && !openDiyBtn.dataset.diyBound) {
    openDiyBtn.dataset.diyBound = "1";
    openDiyBtn.addEventListener("click", () => {
      openDiySandbox();
    });
  }
  const resetBtn = document.getElementById("reset-diy");
  if (resetBtn && !resetBtn.dataset.diyBound) {
    resetBtn.dataset.diyBound = "1";
    resetBtn.addEventListener("click", () => {
      resetSyncedToDefault();
    });
  }
  const openMcdBtn = document.getElementById("open-mcd");
  if (openMcdBtn && !openMcdBtn.dataset.diyBound) {
    openMcdBtn.dataset.diyBound = "1";
    openMcdBtn.addEventListener("click", () => {
      if (sandboxMod?.isSandboxOpen?.()) {
        sandboxMod.closeSandbox({ keepMcdOpen: true });
      } else {
        applyLiveSyncedCss();
        setTimeout(() => {
          attachMcdRootGuard();
          enforceVisiblePage();
        }, 0);
      }
    });
  }
}

export function startDiyCompanionExtension() {
  if (booted) return globalThis.__mcdDiyExt;
  booted = true;
  setLive(readSettings());
  const queries=Object.values(DEVICE_MEDIA).map(query=>matchMedia(query));
  for (const media of queries) media.addEventListener("change",switchDevice);

  // 1. 保持 #mcd-diy-style 永远位于 document.head 末尾（覆盖本体 #mcd-style）
  headObserver = new MutationObserver(() => {
    const diyStyle = document.getElementById("mcd-diy-style");
    if (diyStyle && document.head.lastElementChild !== diyStyle) {
      document.head.appendChild(diyStyle);
    }
  });
  headObserver.observe(document.head, { childList: true });

  // 2. 监听 document.body 直接子节点，一旦本体创建 #mcd-root 立即挂载页面守卫
  bodyObserver = new MutationObserver(() => {
    mountExtensionSettingsCard();
    mountWandMenuEntry();
    if (hosts.some(h=>document.getElementById(h.id))) {
      attachMcdRootGuard();
    }
  });
  bodyObserver.observe(document.body, { childList: true });

  // 3. 立即应用已同步配置（零编辑器开销）
  applyLiveSyncedCss();
  attachMcdRootGuard();
  mountExtensionSettingsCard();
  mountWandMenuEntry();
  registerSlashCommand();
  wireHostPageQuickBar();

  const unbindFlush = bindFlush();
  let attempts = 0;
  const poll = getConnectionInfo().connected ? null : setInterval(() => {
    const connected = getConnectionInfo().connected;
    if (connected || ++attempts >= 25) {
      clearInterval(poll);
      mountExtensionSettingsCard();
      attachMcdRootGuard();
    }
  }, 400);
  const api = {
    id: EXT_ID,
    version: EXT_VERSION,
    openSandbox: openDiySandbox,
    closeSandbox: closeDiySandbox,
    openMcd: openConnectedMcd,
    setEnabled: setDiyEnabled,
    isEnabled: () => diyEnabled,
    isSandboxLoaded: () => Boolean(sandboxMod),
    getConnectionInfo,
    getSyncedConfig: () => structuredClone(activeConfig()),
    getStore: () => structuredClone(liveStore),
    getWarning: () => warnings().join("、"),
    getDraftConfig: () => (sandboxMod ? sandboxMod.getDraftConfig() : structuredClone(syncedConfig)),
    resetToDefault: resetSyncedToDefault,
    destroy() {
      clearInterval(poll);
      for (const media of queries) media.removeEventListener("change",switchDevice);
      unbindFlush();

      if (sandboxMod?.isSandboxOpen()) closeDiySandbox();
      headObserver?.disconnect();
      bodyObserver?.disconnect();
      for(const h of hosts){h.observer?.disconnect();h.root=null;h.contract=null}
      document.getElementById("mcd-diy-style")?.remove();
      document.getElementById("mcd-diy-ext-settings")?.remove();
      document.getElementById("mcd-diy-menu-entry")?.remove();
      document.getElementById("diy-sandbox")?.remove();
      booted = false;
    }
  };

  globalThis.__mcdDiyExt = api;
  globalThis.__mcdDiy = api;

  console.log(`[麦当劳 DIY 排版沙盒] v${EXT_VERSION} 已独立加载（轻量化待机模式）`);
  return api;
}

// 自动按 SillyTavern 扩展生命周期启动（与本体 src/main.js 保持一致）
(function autoBoot() {
  const c = globalThis.SillyTavern?.getContext?.();
  const et = c?.eventTypes || c?.event_types;
  const stillLoading = Boolean(
    document.getElementById("preloader") || document.querySelector("#loader:not([hidden])")
  );
  if (c && et?.APP_READY && stillLoading) {
    c.eventSource.on(et.APP_READY, () => startDiyCompanionExtension());
    setTimeout(startDiyCompanionExtension, 15e3);
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => startDiyCompanionExtension());
  } else {
    startDiyCompanionExtension();
  }
})();
