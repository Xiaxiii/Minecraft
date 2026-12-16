// 麦当劳 DIY 排版沙盒（懒加载交互工作台）
// 仅在玩家点击「打开排版沙盒」时才由伴生扩展入口 index.js 动态加载，日常不占用启动与内存开销。

import {
  ROW_PARTS, deviceFor, layoutOf, DEFAULT_DIY_STORE_V2,
  NAV_ITEMS, BEAUTY,
  MODULE_DEFS,
  SHELL_BLOCKS,
  DEFAULT_DIY_CONFIG,
  DIY_PRESETS,
  normalizeDiyConfig,
  isDefaultDiyConfig,
  isPageVisible,
  resolveFallbackPage,
  applyPresetTemplate,
  diffDiyConfig,
  encodeDiyShare,
  decodeDiyShare
} from "./core.mjs";

import { recoveryInfo, isDraftSynced as matchesSaved, readDraft, writeDraft } from "./storage.mjs";
const STAGE_VIEWPORTS = [
  { id: "android", label: "安卓", width: 360, height: 780 },
  { id: "phone", label: "iPhone", width: 390, height: 844, sat: 47, sab: 34 },
  { id: "tt", label: "云酒馆 TT", width: 390, height: 763 },
  { id: "tablet", label: "iPad 竖", width: 820, height: 1180 },
  { id: "landscape", label: "iPad 横", width: 1180, height: 820 },
  { id: "desktop", label: "PC", width: 1440, height: 900 },
  { id: "fluid", label: "铺满", width: 0, height: 0 }
];

const QUICK_PAGES = [
  { id: "organize", label: "预设 · 条目" },
  { id: "books", label: "预设 · 世界书" },
  { id: "rx", label: "预设 · 正则" },
  { id: "suture", label: "缝合工作台" },
  { id: "cot", label: "检查 · 思维链" },
  { id: "vars", label: "检查 · 变量" },
  { id: "reply", label: "检查 · 回复" },
  { id: "conn", label: "连接 · 主 API" },
  { id: "aux", label: "连接 · 副 API" },
  { id: "schemes", label: "方案卡片" },
  { id: "clean", label: "预设清理" },
  { id: "health", label: "预设体检" },
  { id: "look", label: "外观设置" }
];

const ICONS = {
  back: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>`,
  undo: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>`,
  redo: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>`,
  code: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
  reset: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`,
  panel: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/></svg>`,
  eye: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>`,
  close: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`
};

let draftStored = true;
let saveFailure = "";
let saving = false;
let draftStore = structuredClone(DEFAULT_DIY_STORE_V2);
let slot = "common";
// 内存立即更新，连续输入每帧至多预览一次。交互结束与离页时强制落盘。
let previewFrame=0, draftTimer=0;
function queueEdit(){
  draftStore.profiles[slot]=draftConfig;
  if(!previewFrame)previewFrame=requestAnimationFrame(()=>{
    previewFrame=0;
    if(!state.sandboxOpen)return;
    applyStageCss();
    updateSandboxHeader();
    refreshInspectMetrics();
  });
  clearTimeout(draftTimer);
  draftTimer=setTimeout(saveDraftToStorage,180);
}
function flushEdit(){
  if(draftTimer)saveDraftToStorage();
}
function saveDraftToStorage() {
  clearTimeout(draftTimer);
  draftTimer=0;
  draftStore.profiles[slot] = draftConfig;
  const result = writeDraft(draftStore);
  if (!result.ok && draftStored) showToast("草稿未暂存：" + result.error);
  draftStored = result.ok;
  return result;
}

let activeBridge = null;
let draftConfig = normalizeDiyConfig(DEFAULT_DIY_CONFIG);
let stageResizeObserver = null;

const state = {
  sandboxOpen: false,
  stageMode: "fluid",
  stageScale: 1,
  interactMode: "inspect", // "inspect" | "play"
  activeTab: "presets", // "presets" | "modules" | "shell" | "list" | "type"
  activeQuickPage: "organize",
  inspectorOpen: window.innerWidth >= 720,
  inspectedZone: null,
  inspectedEl: null,
  inspectedLineage: [],
  ctxCat: "size", // "size" | "style" | "color"
  activeHandleHud: "",
  toastMessage: "",
  toastTimer: null,
  historyPast: [],
  historyFuture: [],
  dragState: null
};

function getSyncedConfigSafe() {
  return normalizeDiyConfig(activeBridge?.getSyncedConfig?.() || DEFAULT_DIY_CONFIG);
}

function applyStageCss() {
  const frame = byId("diy-device-frame");
  if (!frame || !state.sandboxOpen) return;
  const vp = STAGE_VIEWPORTS.find(v => v.id === state.stageMode);
  const stageWidth = vp.width || frame.clientWidth;
  const stageHeight = vp.height || frame.clientHeight;
  if (!stageWidth || !stageHeight) return;
  const safe = byId("diy-safe").checked;
  const simulatedSat = safe ? vp.sat || 0 : 0;
  const simulatedSab = safe ? vp.sab || 0 : 0;
  frame.style.setProperty("--mock-top", simulatedSat + "px");
  frame.style.setProperty("--mock-bottom", simulatedSab + "px");
  scheduleLint();
  activeBridge?.applyCss(comparing ? DEFAULT_DIY_CONFIG : draftConfig, {
    inStage: true, stageWidth, stageHeight, simulatedSat, simulatedSab,
    bridge: stageMedia(stageWidth)
  });
}

function syncQuickPageSelect() {
  const sel = document.getElementById("diy-page-select");
  if (!(sel instanceof HTMLSelectElement)) return;
  const currentTarget = resolveFallbackPage(draftConfig, state.activeQuickPage);
  sel.innerHTML = QUICK_PAGES.map((p) => {
    const vis = isPageVisible(draftConfig, p.id);
    const label = vis ? p.label : `${p.label}（已隐藏）`;
    return `<option value="${p.id}" ${p.id === currentTarget ? "selected" : ""} ${vis ? "" : "disabled"}>${label}</option>`;
  }).join("");
  sel.value = currentTarget;
}

function ensureStageShowingVisiblePage() {
  const mcdRoot = byId(activeBridge.rootId);
  const livePage = mcdRoot?.dataset?.paPageKey || state.activeQuickPage || "organize";
  const safePage = resolveFallbackPage(draftConfig, livePage);
  if (safePage !== livePage || !isPageVisible(draftConfig, state.activeQuickPage)) {
    state.activeQuickPage = safePage;
    activeBridge?.openMcdPage?.(safePage);
    ensureMcdMountedInStage();
  }
  syncQuickPageSelect();
}

function remember() {
  state.historyPast.push({layout:layoutOf(draftStore),slot});
  if (state.historyPast.length>40) state.historyPast.shift();
  state.historyFuture=[];
}
function showLayout(layout, target) {
  Object.assign(draftStore,structuredClone(layout));
  slot = draftStore.useDeviceProfiles ? (target==="common" ? deviceFor(innerWidth) : target) : "common";
  draftConfig = structuredClone(draftStore.profiles[slot] || draftStore.profiles.common);
  if (slot !== "common") {
    state.stageMode = { phone:"phone", tablet:"tablet", desktop:"desktop" }[slot];
    byId("diy-viewport-seg").value=state.stageMode;
    updateStageFrameDimensions();
  }
  saveDraftToStorage();
  applyStageCss();
  ensureStageShowingVisiblePage();
  renderWorkbench();
  renderContextBar();
  updateSandboxHeader();
  refreshInspectMetrics();
}
function pushDraftChange(mutator, {recordHistory=true,refresh=true}={}) {
  const next=normalizeDiyConfig(typeof mutator==="function" ? mutator(structuredClone(draftConfig)) : mutator);
  if (JSON.stringify(next)===JSON.stringify(draftConfig)) return;
  if (recordHistory) remember();
  draftConfig=next;
  saveDraftToStorage();
  applyStageCss();
  ensureStageShowingVisiblePage();
  if(refresh){
    renderWorkbench();
    renderContextBar();
  }
  updateSandboxHeader();
  refreshInspectMetrics();
}
function stepHistory(from,to,message) {
  const saved=from.pop();
  if (!saved) return;
  to.push({layout:layoutOf(draftStore),slot});
  showLayout(saved.layout,saved.slot);
  showToast(message);
}
function undoDraft() {stepHistory(state.historyPast,state.historyFuture,"已撤销上一步改动")}
function redoDraft() {stepHistory(state.historyFuture,state.historyPast,"已重做改动")}
export function isDraftSynced() {
  return matchesSaved(layoutOf(draftStore),activeBridge.getLayout(),{ok:!saveFailure});
}

async function syncDraftToLive({ openAfter = false } = {}) {
  if (saving) return;
  saving = true;
  addSnapshot("同步");
  const snapshot = structuredClone(draftStore);
  snapshot.activeFavoriteId=matchingFavorite(snapshot);
  try {
    const result = await activeBridge.onSync(snapshot);
    saveFailure = result.ok ? "" : result.error || "写入失败";
    if (result.ok) saveDraftToStorage();
    updateSandboxHeader();
    if (!result.ok) {
      openShareModal(saveFailure);
      return;
    }
    const message = result.persistedTo.includes("server") ? "已保存到酒馆" :
      result.pending ? "已应用，已提交酒馆保存" : "已保存到本机";
    if (openAfter && isDraftSynced() && state.sandboxOpen) {
      closeSandbox({ keepMcdOpen: true });
      activeBridge.showHostToast(message);
    } else showToast(message);
  } finally { saving = false; }
}

function showToast(msg) {
  state.toastMessage = msg;
  const toastEl = document.getElementById("diy-toast");
  if (toastEl) {
    toastEl.textContent = msg;
    toastEl.hidden = !msg;
  }
  clearTimeout(state.toastTimer);
  if (msg) {
    state.toastTimer = setTimeout(() => {
      state.toastMessage = "";
      const el = document.getElementById("diy-toast");
      if (el) el.hidden = true;
    }, 2400);
  }
}

// ============================================================================
// 沙盒样式与 DOM：浅暖纸张设计工作台
// ============================================================================

function injectSandboxStyles() {
  if (document.getElementById("mcd-diy-sandbox-ui-style")) return;
  const st = document.createElement("style");
  st.id = "mcd-diy-sandbox-ui-style";
  document.head.appendChild(st);
  st.textContent = controlsCss + `
    .diy-sandbox-overlay {
      --ds-bg: #e7e4de;
      --ds-surface: #f8f6f2;
      --ds-surface-2: #efece6;
      --ds-surface-3: #e5e1d8;
      --ds-ink: #221f1c;
      --ds-ink-2: #5b554e;
      --ds-ink-3: #8a8279;
      --ds-line: rgba(34, 31, 28, 0.11);
      --ds-line-strong: rgba(34, 31, 28, 0.22);
      --ds-accent: #b4690e;
      --ds-accent-soft: rgba(180, 105, 14, 0.11);
      position: fixed;
      inset: 0;
      z-index: 2147483600;
      background: var(--ds-bg);
      color: var(--ds-ink);
      display: flex;
      flex-direction: column;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      font-size: 13px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
      user-select: none;
    }
    .diy-sandbox-overlay[hidden] {
      display: none !important;
    }
    .diy-sandbox-overlay * {
      box-sizing: border-box;
    }

    .diy-topbar {
      height: 48px;
      flex: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 0 12px;
      background: var(--ds-surface);
      border-bottom: 1px solid var(--ds-line);
      overflow: hidden;
    }
    .diy-topbar-left,
    .diy-topbar-center,
    .diy-topbar-right {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .diy-topbar-left { flex: 0 1 auto; }
    .diy-topbar-center { flex: 1 1 auto; justify-content: center; }
    .diy-topbar-right { flex: 0 0 auto; }

    .diy-title-wrap {
      display: flex;
      align-items: baseline;
      gap: 8px;
      min-width: 0;
      padding-left: 4px;
    }
    .diy-title {
      font-size: 13.5px;
      font-weight: 700;
      color: var(--ds-ink);
      white-space: nowrap;
      letter-spacing: -0.01em;
    }
    .diy-meta-line {
      font-size: 11.5px;
      color: var(--ds-ink-3);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-variant-numeric: tabular-nums;
    }
    .diy-meta-line.is-dirty {
      color: var(--ds-accent);
      font-weight: 600;
    }
    @media (max-width: 1120px) {
      .diy-meta-line { display: none; }
    }

    .diy-seg {
      display: inline-flex;
      align-items: center;
      background: var(--ds-surface-2);
      padding: 2px;
      border-radius: 8px;
      gap: 1px;
      flex-shrink: 0;
    }
    .diy-seg button {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--ds-ink-2);
      padding: 4px 9px;
      border-radius: 6px;
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.14s, color 0.14s;
    }
    .diy-seg button:hover { color: var(--ds-ink); }
    .diy-seg button.on {
      background: #ffffff;
      color: var(--ds-ink);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
    }

    .diy-page-select {
      appearance: none;
      -webkit-appearance: none;
      height: 28px;
      padding: 0 24px 0 9px;
      border-radius: 8px;
      border: 1px solid var(--ds-line);
      background:
        #ffffff
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%235b554e' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")
        no-repeat right 7px center;
      color: var(--ds-ink);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      max-width: 136px;
    }
    .diy-page-select:hover { border-color: var(--ds-line-strong); }

    .diy-btn {
      appearance: none;
      border: 1px solid var(--ds-line);
      background: #ffffff;
      color: var(--ds-ink);
      height: 28px;
      padding: 0 10px;
      border-radius: 7px;
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      transition: background 0.14s, border-color 0.14s, opacity 0.14s;
    }
    .diy-btn:hover:not(:disabled) {
      background: var(--ds-surface-2);
      border-color: var(--ds-line-strong);
    }
    .diy-btn:disabled { opacity: 0.36; cursor: not-allowed; }
    .diy-btn-ghost {
      border-color: transparent;
      background: transparent;
      color: var(--ds-ink-2);
      padding: 0 7px;
    }
    .diy-btn-ghost:hover:not(:disabled) {
      background: var(--ds-surface-2);
      color: var(--ds-ink);
      border-color: transparent;
    }
    .diy-btn-icon { width: 28px; padding: 0; }
    .diy-btn-primary {
      background: var(--ds-ink);
      border-color: var(--ds-ink);
      color: #ffffff;
      padding: 0 12px;
    }
    .diy-btn-primary:hover:not(:disabled) {
      background: #36322e;
      border-color: #36322e;
    }
    .diy-divider-v {
      width: 1px;
      height: 16px;
      background: var(--ds-line);
      flex: none;
      margin: 0 2px;
    }

    @media (max-width: 960px) {
      .diy-hide-md { display: none !important; }
    }
    @media (max-width: 719px) {
      .diy-hide-sm { display: none !important; }
      .diy-title-wrap, .diy-divider-v { display: none !important; }
    }
    @media (max-width: 520px) {
      #diy-toggle-panel-btn {
        width: auto !important;
        padding: 0 10px !important;
        border: 1px solid var(--ds-line) !important;
        background: #ffffff !important;
        color: var(--ds-ink) !important;
      }
      #diy-toggle-panel-btn::after {
        content: "调排版";
        font-size: 12px;
        font-weight: 600;
      }
    }

    .diy-body {
      flex: 1 1 0;
      min-height: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 336px;
      position: relative;
      overflow: hidden;
    }
    .diy-sandbox-overlay[data-inspector="closed"] .diy-body {
      grid-template-columns: minmax(0, 1fr) 0px;
    }
    @media (min-width: 1280px) {
      .diy-body { grid-template-columns: minmax(0, 1fr) 368px; }
    }
    @media (max-width: 719px) {
      .diy-body {
        grid-template-columns: minmax(0, 1fr) !important;
        grid-template-rows: minmax(0, 1fr) 0px !important;
      }
      .diy-sandbox-overlay[data-inspector="open"] .diy-body {
        grid-template-rows: 44% minmax(0, 1fr) !important;
      }
    }

    .diy-stage-pane {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      position: relative;
      overflow: hidden;
      background:
        radial-gradient(circle at 1px 1px, rgba(34, 31, 28, 0.11) 1px, transparent 0) 0 0 / 18px 18px,
        var(--ds-bg);
    }

    .diy-stage-canvas {
      flex: 1 1 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 16px 16px 32px;
      overflow: hidden;
      position: relative;
    }

    .diy-stage-sizer {
      position: relative;
      flex: none;
      max-width: 100%;
      max-height: 100%;
    }
    .diy-stage-sizer[data-viewport="fluid"] {
      width: 100% !important;
      height: 100% !important;
    }

    .diy-device-frame {
      position: relative;
      background: #ffffff;
      border-radius: 16px;
      border: 1px solid rgba(34, 31, 28, 0.14);
      box-shadow:
        0 18px 44px -16px rgba(34, 31, 28, 0.22),
        0 2px 6px rgba(34, 31, 28, 0.06);
      overflow: hidden;
      transform-origin: top left;

    }
    .diy-device-frame[data-viewport="fluid"] {
      width: 100% !important;
      height: 100% !important;
      transform: none !important;
      border-radius: 12px;
    }
    .diy-stage-mount {
      position: relative;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }

    .diy-stage-caption {
      position: absolute;
      bottom: 8px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11.5px;
      color: var(--ds-ink-3);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      pointer-events: none;
    }
    .diy-stage-caption[hidden] { display: none !important; }

    @media (max-width: 719px) {
      .diy-stage-canvas[data-viewport="fluid"] {
        padding: 0 !important;
      }
      .diy-stage-canvas:not([data-viewport="fluid"]) {
        padding: 8px 8px 26px !important;
      }
      .diy-device-frame[data-viewport="fluid"] {
        border-radius: 0 !important;
        box-shadow: none !important;
      }
      .diy-stage-canvas[data-viewport="fluid"] .diy-stage-caption {
        bottom: calc(64px + var(--ds-sab, 0px));
        z-index: 20;
        background: rgba(34, 31, 28, 0.74);
        color: #ffffff;
        padding: 4px 12px;
        border-radius: 999px;
        font-size: 11.5px;
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
      }
      .diy-inspect-float {
        display: none !important;
      }
    }

    .diy-sandbox-overlay[data-interact="inspect"] :is(#mcd-root,#pa-root) :is(.pa-tabs, .pa-top, .pa-subnav, .pa-toolbar, .pa-group, .pa-row, .pa-card):hover {
      outline: 2px solid rgba(180, 105, 14, 0.72) !important;
      outline-offset: -2px !important;
      cursor: pointer !important;
    }

    /* 选中方框与就地拖拽调整手柄 */
    .diy-select-box {
      position: absolute;
      z-index: 23;
      pointer-events: none;
      border: 2px solid var(--ds-accent);
      border-radius: 7px;
      box-shadow:
        0 0 0 1px rgba(255, 255, 255, 0.88),
        inset 0 0 0 1px rgba(255, 255, 255, 0.55);
    }
    .diy-select-box[hidden] { display: none !important; }
    .diy-sel-tag {
      position: absolute;
      left: -2px;
      top: -25px;
      background: rgba(34, 31, 28, 0.9);
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      padding: 2px 8px;
      border-radius: 6px;
      white-space: nowrap;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.22);
      pointer-events: none;
    }
    .diy-select-box[data-tag-inside="1"] .diy-sel-tag {
      top: 4px;
      left: 4px;
    }
    .diy-select-box.is-resizing .diy-sel-tag {
      background: var(--ds-accent);
    }
    .diy-sel-handle {
      position: absolute;
      pointer-events: auto;
      touch-action: none;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2;
    }
    .diy-sel-handle::after {
      content: "";
      display: block;
      background: #ffffff;
      border: 2px solid var(--ds-accent);
      border-radius: 999px;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.24);
      transition: transform 0.12s, background 0.12s;
    }
    .diy-sel-handle.is-n {
      top: -16px;
      left: 50%;
      transform: translateX(-50%);
      width: 40px;
      height: 32px;
      cursor: ns-resize;
    }
    .diy-sel-handle.is-s {
      bottom: -16px;
      left: 50%;
      transform: translateX(-50%);
      width: 40px;
      height: 32px;
      cursor: ns-resize;
    }
    .diy-sel-handle.is-n::after,
    .diy-sel-handle.is-s::after {
      width: 22px;
      height: 6px;
    }
    .diy-sel-handle.is-w {
      left: -16px;
      top: 50%;
      transform: translateY(-50%);
      width: 32px;
      height: 40px;
      cursor: ew-resize;
    }
    .diy-sel-handle.is-e {
      right: -16px;
      top: 50%;
      transform: translateY(-50%);
      width: 32px;
      height: 40px;
      cursor: ew-resize;
    }
    .diy-sel-handle.is-w::after,
    .diy-sel-handle.is-e::after {
      width: 6px;
      height: 22px;
    }
    .diy-sel-handle.is-se {
      right: -16px;
      bottom: -16px;
      width: 32px;
      height: 32px;
      cursor: nwse-resize;
    }
    .diy-sel-handle.is-se::after {
      width: 12px;
      height: 12px;
      background: var(--ds-accent);
      border: 2px solid #ffffff;
    }
    .diy-sel-handle.is-active::after {
      background: var(--ds-accent);
      border-color: #ffffff;
      transform: scale(1.22);
    }
    .diy-select-box[data-compact-x="1"] .diy-sel-handle.is-w { display: none; }
    .diy-select-box[data-compact-y="1"] .diy-sel-handle.is-n { display: none; }

    /* 手机底部上下文轻量调节条 */
    .diy-ctx-bar {
      flex: none;
      display: flex;
      flex-direction: column;
      background: var(--ds-surface);
      border-top: 1px solid var(--ds-line-strong);
      box-shadow: 0 -8px 24px rgba(34, 31, 28, 0.12);
      padding-bottom: var(--ds-sab, 0px);
      z-index: 26;
    }
    .diy-ctx-bar[hidden] { display: none !important; }
    .diy-ctx-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 10px;
      border-bottom: 1px solid var(--ds-line);
      min-height: 40px;
    }
    .diy-ctx-lineage {
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .diy-ctx-lineage::-webkit-scrollbar { display: none; }
    .diy-ctx-chip {
      appearance: none;
      border: 1px solid var(--ds-line);
      background: var(--ds-surface-2);
      color: var(--ds-ink-2);
      height: 27px;
      padding: 0 9px;
      border-radius: 999px;
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
    }
    .diy-ctx-chip.on {
      background: var(--ds-ink);
      border-color: var(--ds-ink);
      color: #ffffff;
      font-weight: 700;
    }
    .diy-ctx-right {
      display: flex;
      align-items: center;
      gap: 5px;
      flex: none;
    }
    .diy-ctx-cats {
      display: inline-flex;
      background: var(--ds-surface-2);
      padding: 2px;
      border-radius: 8px;
      gap: 1px;
    }
    .diy-ctx-cat {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--ds-ink-2);
      height: 25px;
      padding: 0 8px;
      border-radius: 6px;
      font: inherit;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .diy-ctx-cat.on {
      background: #ffffff;
      color: var(--ds-ink);
      font-weight: 700;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
    }
    .diy-ctx-close {
      appearance: none;
      border: 1px solid var(--ds-line);
      background: #ffffff;
      color: var(--ds-ink-2);
      width: 27px;
      height: 27px;
      padding: 0;
      border-radius: 7px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .diy-ctx-body {
      max-height: 176px;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 8px 10px 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .diy-ctx-srow {
      display: grid;
      grid-template-columns: 62px 28px minmax(0, 1fr) 28px 46px 26px;
      align-items: center;
      gap: 5px;
    }
    .diy-ctx-lbl {
      font-size: 12px;
      font-weight: 600;
      color: var(--ds-ink-2);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .diy-ctx-step,
    .diy-ctx-rst {
      appearance: none;
      border: 1px solid var(--ds-line);
      background: #ffffff;
      color: var(--ds-ink);
      height: 28px;
      padding: 0;
      border-radius: 7px;
      font: inherit;
      font-size: 13px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      touch-action: manipulation;
    }
    .diy-ctx-rst {
      height: 26px;
      font-size: 12px;
      color: var(--ds-ink-2);
      background: var(--ds-surface-2);
    }
    .diy-ctx-step:disabled,
    .diy-ctx-rst:disabled {
      opacity: 0.32;
      cursor: default;
    }
    .diy-ctx-range {
      width: 100%;
      height: 6px;
      accent-color: var(--ds-ink);
      cursor: pointer;
      margin: 0;
    }
    .diy-ctx-val {
      font-size: 11.5px;
      font-weight: 700;
      color: var(--ds-ink);
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .diy-ctx-val.is-inherit {
      color: var(--ds-ink-3);
      font-weight: 500;
    }
    .diy-ctx-prow {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }
    .diy-ctx-prow > .diy-ctx-lbl {
      flex: 0 0 62px;
    }
    .diy-ctx-pills {
      flex: 1 1 auto;
      display: flex;
      align-items: center;
      gap: 5px;
      overflow-x: auto;
      scrollbar-width: none;
      padding: 1px 0;
    }
    .diy-ctx-pills::-webkit-scrollbar { display: none; }
    .diy-ctx-pill {
      appearance: none;
      border: 1px solid var(--ds-line);
      background: #ffffff;
      color: var(--ds-ink-2);
      height: 29px;
      padding: 0 10px;
      border-radius: 7px;
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      flex: none;
      touch-action: manipulation;
    }
    .diy-ctx-pill.on {
      background: var(--ds-ink);
      border-color: var(--ds-ink);
      color: #ffffff;
    }
    .diy-ctx-pill.is-off {
      background: transparent;
      border-style: dashed;
      color: var(--ds-ink-3);
      text-decoration: line-through;
    }
    .diy-ctx-crow {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .diy-ctx-crow > .diy-ctx-lbl {
      flex: 0 0 62px;
    }
    .diy-ctx-color {
      width: 34px;
      height: 28px;
      padding: 1px;
      border: 1px solid var(--ds-line-strong);
      border-radius: 6px;
      background: #ffffff;
      cursor: pointer;
      flex: none;
    }
    .diy-ctx-swatches {
      display: flex;
      align-items: center;
      gap: 5px;
      flex: 1 1 auto;
      overflow-x: auto;
      scrollbar-width: none;
      padding: 3px 2px;
    }
    .diy-ctx-swatch {
      appearance: none;
      width: 23px;
      height: 23px;
      border-radius: 50%;
      border: 1.5px solid rgba(34, 31, 28, 0.22);
      padding: 0;
      cursor: pointer;
      flex: none;
    }
    .diy-ctx-swatch.on {
      outline: 2px solid var(--ds-accent);
      outline-offset: 1px;
    }
    .diy-ctx-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-top: 2px;
    }
    .diy-ctx-hint {
      font-size: 11px;
      color: var(--ds-ink-3);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .diy-ctx-more {
      appearance: none;
      border: 1px solid var(--ds-line);
      background: var(--ds-surface-2);
      color: var(--ds-ink);
      height: 26px;
      padding: 0 9px;
      border-radius: 6px;
      font: inherit;
      font-size: 11.5px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      flex: none;
    }

    .diy-inspect-float {
      position: absolute;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 25;
      max-width: calc(100% - 24px);
      background: rgba(248, 246, 242, 0.96);
      backdrop-filter: blur(10px);
      border: 1px solid var(--ds-line-strong);
      border-radius: 10px;
      padding: 5px 9px;
      box-shadow: 0 10px 26px -8px rgba(34, 31, 28, 0.2);
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .diy-inspect-float[hidden] { display: none !important; }
    .diy-inspect-name {
      font-size: 12px;
      font-weight: 700;
      color: var(--ds-ink);
      white-space: nowrap;
    }
    .diy-inspect-metrics {
      font-size: 11.5px;
      color: var(--ds-ink-3);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .diy-inspect-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: nowrap;
    }
    .diy-quick-act {
      appearance: none;
      border: 1px solid var(--ds-line);
      background: #ffffff;
      color: var(--ds-ink);
      padding: 3px 8px;
      border-radius: 6px;
      font: inherit;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .diy-quick-act:hover {
      background: var(--ds-ink);
      border-color: var(--ds-ink);
      color: #ffffff;
    }

    .diy-workbench {
      display: flex;
      flex-direction: column;
      min-height: 0;
      background: var(--ds-surface);
      border-left: 1px solid var(--ds-line);
      overflow: hidden;
    }
    .diy-sandbox-overlay[data-inspector="closed"] .diy-workbench { display: none; }
    @media (max-width: 719px) {
      .diy-workbench {
        position: relative;
        height: 100%;
        border-left: 0;
        border-top: 1px solid var(--ds-line-strong);
        box-shadow: 0 -8px 24px rgba(34, 31, 28, 0.12);
      }
    }

    .diy-wb-tabs {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      border-bottom: 1px solid var(--ds-line);
      padding: 0 6px;
      flex: none;
    }
    .diy-wb-tab {
      appearance: none;
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      color: var(--ds-ink-3);
      padding: 10px 2px 9px;
      font: inherit;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      text-align: center;
      white-space: nowrap;
      transition: color 0.14s, border-color 0.14s;
    }
    .diy-wb-tab:hover { color: var(--ds-ink); }
    .diy-wb-tab.on {
      color: var(--ds-ink);
      font-weight: 700;
      border-bottom-color: var(--ds-ink);
    }

    .diy-wb-scroll {
      flex: 1 1 0;
      min-height: 0;
      overflow-y: auto;
      padding: 14px 16px 24px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .diy-sec {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--ds-line);
    }
    .diy-sec:last-child { border-bottom: 0; padding-bottom: 0; }
    .diy-sec.is-focused {
      background: var(--ds-accent-soft);
      margin: -6px -8px 0;
      padding: 8px 8px 14px;
      border-radius: 8px;
    }
    .diy-sec-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }
    .diy-sec-title {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ds-ink);
    }
    .diy-sec-sub {
      font-size: 11.5px;
      color: var(--ds-ink-3);
    }

    /* 模块开关列表 */
    .diy-mod-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .diy-mod-item {
      background: #ffffff;
      border: 1px solid var(--ds-line);
      border-radius: 10px;
      padding: 9px 11px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      transition: opacity 0.14s, background 0.14s, border-color 0.14s;
    }
    .diy-mod-item.is-off {
      background: var(--ds-surface-2);
      border-style: dashed;
      opacity: 0.72;
    }
    .diy-mod-main {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .diy-mod-text {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .diy-mod-name {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ds-ink);
    }
    .diy-mod-desc {
      font-size: 11px;
      color: var(--ds-ink-3);
    }

    .diy-switch {
      position: relative;
      display: inline-flex;
      align-items: center;
      width: 36px;
      height: 20px;
      flex: none;
      cursor: pointer;
    }
    .diy-switch input {
      position: absolute;
      opacity: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      cursor: pointer;
    }
    .diy-switch-track {
      width: 36px;
      height: 20px;
      border-radius: 999px;
      background: rgba(34, 31, 28, 0.2);
      transition: background 0.16s;
      position: relative;
    }
    .diy-switch-track::after {
      content: "";
      position: absolute;
      top: 2px;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
      transition: transform 0.16s;
    }
    .diy-switch input:checked + .diy-switch-track {
      background: var(--ds-ink);
    }
    .diy-switch input:checked + .diy-switch-track::after {
      transform: translateX(16px);
    }
    .diy-switch input:focus-visible + .diy-switch-track {
      outline: 2px solid var(--ds-accent);
      outline-offset: 2px;
    }

    .diy-subtab-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
      padding-top: 6px;
      border-top: 1px solid var(--ds-line);
    }
    .diy-subtab-lbl {
      font-size: 11px;
      color: var(--ds-ink-3);
      margin-right: 2px;
    }
    .diy-subtab-btn {
      appearance: none;
      border: 1px solid var(--ds-line-strong);
      background: var(--ds-surface);
      color: var(--ds-ink);
      padding: 2px 8px;
      border-radius: 5px;
      font: inherit;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.12s, color 0.12s, opacity 0.12s;
    }
    .diy-subtab-btn.is-off {
      background: transparent;
      border-style: dashed;
      color: var(--ds-ink-3);
      text-decoration: line-through;
    }
    .diy-subtab-btn:hover {
      border-color: var(--ds-ink);
    }

    /* 预设方案卡片 */
    .diy-preset-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .diy-preset-card {
      appearance: none;
      width: 100%;
      text-align: left;
      border: 1px solid var(--ds-line);
      background: #ffffff;
      color: var(--ds-ink);
      border-radius: 10px;
      padding: 9px 10px;
      cursor: pointer;
      display: grid;
      grid-template-columns: 46px minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      transition: border-color 0.14s, background 0.14s, box-shadow 0.14s;
    }
    .diy-preset-card:hover { border-color: var(--ds-line-strong); background: #fdfcfa; }
    .diy-preset-card.on {
      border-color: var(--ds-ink);
      box-shadow: 0 0 0 1px var(--ds-ink);
      background: #ffffff;
    }
    .diy-preset-thumb {
      width: 46px;
      height: 36px;
      border-radius: 6px;
      background: var(--ds-surface-2);
      border: 1px solid var(--ds-line);
      padding: 4px;
      display: flex;
      flex-direction: column;
      gap: 3px;
      overflow: hidden;
    }
    .diy-preset-card.on .diy-preset-thumb {
      border-color: rgba(34, 31, 28, 0.3);
      background: #f3efe8;
    }
    .diy-wire-bar { height: 4px; border-radius: 2px; background: rgba(34, 31, 28, 0.22); }
    .diy-wire-body { flex: 1; display: flex; gap: 3px; }
    .diy-wire-side { width: 10px; border-radius: 2px; background: rgba(34, 31, 28, 0.26); }
    .diy-wire-col { flex: 1; display: flex; flex-direction: column; gap: 2.5px; }
    .diy-wire-grid2 { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 2.5px; }
    .diy-wire-row { flex: 1; border-radius: 2px; background: rgba(34, 31, 28, 0.12); }
    .diy-wire-stitch { border-left: 2px dashed var(--ds-accent); padding-left: 3px; }
    .diy-wire-pill { height: 5px; width: 68%; margin: 0 auto; border-radius: 99px; background: var(--ds-ink); opacity: 0.72; }
    .diy-wire-dock { height: 5px; width: 100%; border-radius: 1px; background: rgba(34, 31, 28, 0.34); }

    .diy-preset-info { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .diy-preset-top { display: flex; align-items: baseline; gap: 6px; }
    .diy-preset-name { font-weight: 700; font-size: 12.5px; color: var(--ds-ink); }
    .diy-preset-tag { font-size: 11px; color: var(--ds-ink-3); font-weight: 500; }
    .diy-preset-card.on .diy-preset-tag { color: var(--ds-accent); font-weight: 600; }
    .diy-preset-desc { font-size: 11.5px; color: var(--ds-ink-2); line-height: 1.35; }

    .diy-field { display: flex; flex-direction: column; gap: 6px; }
    .diy-field-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .diy-label { font-size: 12px; font-weight: 600; color: var(--ds-ink-2); }
    .diy-val { font-size: 11.5px; font-variant-numeric: tabular-nums; color: var(--ds-ink); font-weight: 700; }
    .diy-opt-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(56px, 1fr));
      gap: 4px;
      background: var(--ds-surface-2);
      padding: 3px;
      border-radius: 8px;
    }
    .diy-opt-grid.is-2col { grid-template-columns: repeat(2, 1fr); }
    .diy-opt-grid.is-3col { grid-template-columns: repeat(3, 1fr); }
    .diy-opt-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--ds-ink-2);
      padding: 5px 6px;
      border-radius: 6px;
      font: inherit;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: background 0.12s, color 0.12s, box-shadow 0.12s;
    }
    .diy-opt-btn:hover:not(:disabled) { color: var(--ds-ink); }
    .diy-opt-btn:disabled { opacity: 0.4; cursor: not-allowed; text-decoration: line-through; }
    .diy-opt-btn.on {
      background: #ffffff;
      color: var(--ds-ink);
      box-shadow: 0 1px 2px rgba(34, 31, 28, 0.1);
    }

    .diy-range {
      width: 100%;
      height: 4px;
      accent-color: var(--ds-ink);
      cursor: pointer;
    }

    .diy-row-blueprint {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 7px 8px;
      background: #ffffff;
      border: 1px solid var(--ds-line);
      border-radius: 8px;
      overflow-x: auto;
    }
    .diy-bp-chip {
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 4px;
      background: var(--ds-surface-2);
      color: var(--ds-ink-2);
      white-space: nowrap;
      font-weight: 600;
    }
    .diy-bp-chip.is-name {
      flex: 1 1 auto;
      background: var(--ds-surface-3);
      color: var(--ds-ink);
    }

    .diy-order-list { display: flex; flex-direction: column; gap: 4px; }
    .diy-order-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 8px;
      background: #ffffff;
      border: 1px solid var(--ds-line);
      border-radius: 7px;
      cursor: grab;
    }
    .diy-order-item:hover { border-color: var(--ds-line-strong); }
    .diy-order-item.is-hidden {
      opacity: 0.5;
      background: var(--ds-surface-2);
      border-style: dashed;
    }
    .diy-order-item.is-dragging { opacity: 0.35; border-color: var(--ds-accent); }
    .diy-order-left {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 12px;
      font-weight: 600;
      color: var(--ds-ink);
    }
    .diy-drag-grip { color: var(--ds-ink-3); font-size: 12px; line-height: 1; }
    .diy-order-ctrls { display: flex; align-items: center; gap: 3px; }
    .diy-mini-btn {
      appearance: none;
      border: 1px solid var(--ds-line);
      background: var(--ds-surface);
      color: var(--ds-ink-2);
      height: 22px;
      padding: 0 6px;
      border-radius: 5px;
      font: inherit;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 3px;
    }
    .diy-mini-btn:hover:not(:disabled) {
      background: #ffffff;
      color: var(--ds-ink);
      border-color: var(--ds-line-strong);
    }
    .diy-mini-btn:disabled { opacity: 0.3; cursor: default; }
    .diy-mini-btn.is-eye-off {
      color: var(--ds-accent);
      border-color: rgba(180, 105, 14, 0.35);
      background: var(--ds-accent-soft);
    }

    .diy-diff-list {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .diy-diff-list li {
      font-size: 11.5px;
      color: var(--ds-ink-2);
      display: flex;
      align-items: baseline;
      gap: 6px;
    }
    .diy-diff-list li::before {
      content: "·";
      color: var(--ds-accent);
      font-weight: 700;
    }

    .diy-textarea {
      width: 100%;
      min-height: 84px;
      background: #ffffff;
      border: 1px solid var(--ds-line);
      border-radius: 8px;
      color: var(--ds-ink);
      padding: 8px 10px;
      font-family: "JetBrains Mono", "SF Mono", Consolas, monospace;
      font-size: 11.5px;
      resize: vertical;
      user-select: text;
    }
    .diy-textarea:focus {
      outline: 2px solid rgba(34, 31, 28, 0.2);
      outline-offset: -1px;
    }

    .diy-share-modal {
      position: absolute;
      inset: 0;
      z-index: 40;
      background: rgba(34, 31, 28, 0.42);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .diy-share-modal[hidden] { display: none !important; }
    .diy-share-dialog {
      width: min(100%, 460px);
      background: var(--ds-surface);
      border: 1px solid var(--ds-line-strong);
      border-radius: 14px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 24px 60px rgba(34, 31, 28, 0.25);
    }

    .diy-toast {
      position: absolute;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 50;
      background: var(--ds-ink);
      color: #ffffff;
      padding: 7px 13px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      box-shadow: 0 10px 24px rgba(34, 31, 28, 0.22);
      pointer-events: none;
      white-space: nowrap;
    }
  `;
}

function ensureSandboxDom() {
  injectSandboxStyles();
  let root = document.getElementById("diy-sandbox");
  if (root) return root;

  root = document.createElement("div");
  root.id = "diy-sandbox";
  root.className = "diy-sandbox-overlay";
  root.hidden = true;
  root.setAttribute("data-interact", state.interactMode);
  root.setAttribute("data-inspector", state.inspectorOpen ? "open" : "closed");

  root.innerHTML = `
    <header class="diy-topbar">
      <div class="diy-topbar-left">
        <button type="button" class="diy-btn diy-btn-ghost" id="diy-close-btn" title="退出排版沙盒">${ICONS.back}<span>退出</span></button>
        <span class="diy-divider-v"></span>
        <div class="diy-title-wrap">
          <span class="diy-title">排版沙盒</span>
          <span class="diy-meta-line" id="diy-header-meta">原厂标准 · 已同步</span>
        </div>
      </div>

      <div class="diy-topbar-center">
        <select class="diy-page-select" id="diy-viewport-seg" aria-label="模拟设备">
          ${STAGE_VIEWPORTS.map(v => `<option value="${v.id}">${v.label} ${v.width ? v.width+"×"+v.height : ""}</option>`).join("")}
        </select>
        <label id="diy-safe-label"><input type="checkbox" id="diy-safe" checked>安全区</label>
        <select class="diy-page-select diy-hide-sm" id="diy-page-select" aria-label="预览页面"></select>
        <div class="diy-seg diy-hide-md" id="diy-interact-seg" role="group" aria-label="画布交互模式">
          <button type="button" data-imode="inspect" class="${state.interactMode === "inspect" ? "on" : ""}" title="点击画布区块快速定位排版设置">点选</button>
          <button type="button" data-imode="play" class="${state.interactMode === "play" ? "on" : ""}" title="正常操作试用麦当劳内部交互">试用</button>
        </div>
      </div>

      <div class="diy-topbar-right">
        <button type="button" class="diy-btn diy-btn-ghost diy-btn-icon diy-hide-sm" id="diy-undo-btn" disabled title="撤销" aria-label="撤销">${ICONS.undo}</button>
        <button type="button" class="diy-btn diy-btn-ghost diy-btn-icon diy-hide-sm" id="diy-redo-btn" disabled title="重做" aria-label="重做">${ICONS.redo}</button>
        <button type="button" class="diy-btn diy-btn-ghost diy-btn-icon diy-hide-sm" id="diy-share-btn" title="导入 / 导出配置码" aria-label="配置码">${ICONS.code}</button>
        <button type="button" class="diy-btn diy-btn-ghost diy-btn-icon diy-hide-sm" id="diy-reset-draft-btn" title="恢复原厂默认排版" aria-label="恢复默认">${ICONS.reset}</button>
        <button type="button" class="diy-btn diy-btn-ghost diy-btn-icon" id="diy-toggle-panel-btn" title="展开 / 收起属性面板" aria-label="切换属性面板">${ICONS.panel}</button>
        <span class="diy-divider-v"></span>
        <button type="button" class="diy-btn diy-hide-sm" id="diy-sync-btn" title="同步到已连接的扩展">同步</button>
        <button type="button" class="diy-btn diy-btn-primary" id="diy-sync-open-btn">同步并打开</button>
      </div>
    </header>

    <div class="diy-body">
      <section class="diy-stage-pane" aria-label="实时排版预览画布">
        <div class="diy-stage-canvas" id="diy-stage-canvas" data-viewport="${state.stageMode}">
          <div class="diy-stage-sizer" id="diy-stage-sizer" data-viewport="${state.stageMode}">
            <div class="diy-device-frame" id="diy-device-frame" data-viewport="${state.stageMode}">
              <div class="diy-stage-mount" id="diy-stage-mount"></div>
            </div>
          </div>

          <div class="diy-select-box" id="diy-select-box" hidden>
            <span class="diy-sel-tag" id="diy-sel-tag"></span>
            <span class="diy-sel-handle is-n" data-sel-handle="n" title="上下拖动调整高度或间距"></span>
            <span class="diy-sel-handle is-s" data-sel-handle="s" title="上下拖动调整高度或间距"></span>
            <span class="diy-sel-handle is-w" data-sel-handle="w" title="左右拖动调整宽度或边距"></span>
            <span class="diy-sel-handle is-e" data-sel-handle="e" title="左右拖动调整宽度或边距"></span>
            <span class="diy-sel-handle is-se" data-sel-handle="se" title="拖动调整圆角"></span>
          </div>

          <div class="diy-inspect-float" id="diy-inspect-float" hidden>
            <span class="diy-inspect-name" id="diy-inspect-name"></span>
            <span class="diy-inspect-metrics" id="diy-inspect-metrics"></span>
            <div class="diy-inspect-actions" id="diy-inspect-actions"></div>
            <button type="button" class="diy-mini-btn" id="diy-inspect-dismiss" aria-label="关闭快编条" title="关闭">${ICONS.close}</button>
          </div>

          <div class="diy-stage-caption" id="diy-stage-caption">390 × 780 · 点击画布区块可直接排版</div>
        </div>

        <div class="diy-ctx-bar" id="diy-ctx-bar" hidden aria-label="选中组件快捷调节">
          <div class="diy-ctx-head">
            <div class="diy-ctx-lineage" id="diy-ctx-lineage"></div>
            <div class="diy-ctx-right">
              <div class="diy-ctx-cats" id="diy-ctx-cats" role="tablist">
                <button type="button" class="diy-ctx-cat on" data-ctx-cat="size">尺寸</button>
                <button type="button" class="diy-ctx-cat" data-ctx-cat="style">样式</button>
                <button type="button" class="diy-ctx-cat" data-ctx-cat="color">配色</button>
              </div>
              <button type="button" class="diy-ctx-close" id="diy-ctx-close" aria-label="收起调节条" title="收起">${ICONS.close}</button>
            </div>
          </div>
          <div class="diy-ctx-body" id="diy-ctx-body"></div>
        </div>

        <div class="diy-toast" id="diy-toast" hidden></div>
      </section>

      <aside class="diy-workbench" aria-label="排版参数工作台">
        <nav class="diy-wb-tabs" id="diy-wb-tabs" role="tablist">
          <button type="button" role="tab" class="diy-wb-tab on" data-wbtab="presets">方案</button>
          <button type="button" role="tab" class="diy-wb-tab" data-wbtab="modules">模块</button>
          <button type="button" role="tab" class="diy-wb-tab" data-wbtab="shell">布局</button>
          <button type="button" role="tab" class="diy-wb-tab" data-wbtab="list">列表</button>
          <button type="button" role="tab" class="diy-wb-tab" data-wbtab="type">排版</button>
          <button type="button" class="diy-wb-tab" data-wbtab="beauty">美化</button>
        </nav>

        <div class="diy-wb-scroll" id="diy-wb-scroll"></div>
      </aside>
    </div>

    <div class="diy-share-modal" id="diy-share-modal" hidden>
      <div class="diy-share-dialog" role="dialog" aria-modal="true" aria-label="DIY 排版配置码导入与导出">
        <div class="diy-sec-head">
          <span class="diy-sec-title">配置码导入 / 导出</span>
          <button type="button" class="diy-mini-btn" id="diy-share-close">关闭</button>
        </div>
        <div class="diy-sec-sub">复制下方配置码可分享排版与页面开关给他人，或粘贴他人的 MCD-DIY-V1 配置码一键导入：</div>
        <textarea class="diy-textarea" id="diy-share-textarea" rows="5" spellcheck="false"></textarea>
        <div class="diy-sec-sub" id="diy-share-feedback" style="color: var(--ds-accent); font-weight: 600;"></div>
        <div style="display:flex; gap:8px; justify-content:flex-end;">
          <button type="button" class="diy-btn" id="diy-share-copy">复制配置码</button>
          <button type="button" class="diy-btn diy-btn-primary" id="diy-share-apply">导入并应用</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(root);
  installControls(root);
  bindSandboxEvents(root);
  bindSelectBoxDrag(root);
  bindContextBarEvents(root);
  setupStageResizeObserver();
  syncQuickPageSelect();
  updateStageFrameDimensions();
  return root;
}

function setupStageResizeObserver() {
  const canvas = document.getElementById("diy-stage-canvas");
  if (!canvas || stageResizeObserver) return;
  if (typeof ResizeObserver === "undefined") return;
  let lastSize="";
  stageResizeObserver = new ResizeObserver(([entry]) => {
    const size=Math.round(entry.contentRect.width)+"x"+Math.round(entry.contentRect.height);
    if(size===lastSize)return;
    lastSize=size;
    if (!state.sandboxOpen) return;
    updateStageFrameDimensions();
    if (state.stageMode === "fluid") {
      applyStageCss();
    }
    scheduleSyncSelectBox();
  });
  stageResizeObserver.observe(canvas);
}

function updateStageFrameDimensions() {
  const canvas = document.getElementById("diy-stage-canvas");
  const sizer = document.getElementById("diy-stage-sizer");
  const frame = document.getElementById("diy-device-frame");
  const caption = document.getElementById("diy-stage-caption");
  if (!canvas || !sizer || !frame) return;

  const vp = STAGE_VIEWPORTS.find((v) => v.id === state.stageMode) || STAGE_VIEWPORTS[0];
  canvas.setAttribute("data-viewport", vp.id);
  sizer.setAttribute("data-viewport", vp.id);
  frame.setAttribute("data-viewport", vp.id);

  const isNarrow = window.innerWidth < 720;
  const mobileFluid = isNarrow && !(vp.width > 0 && vp.height > 0);
  const availW = mobileFluid ? Math.max(180, canvas.clientWidth) : Math.max(200, canvas.clientWidth - (isNarrow ? 16 : 32));
  const availH = mobileFluid ? Math.max(160, canvas.clientHeight) : Math.max(180, canvas.clientHeight - (isNarrow ? 34 : 48));

  if (vp.width > 0 && vp.height > 0) {
    const scale = Math.min(1, availW / vp.width, availH / vp.height);
    state.stageScale = scale;

    sizer.style.width = `${Math.round(vp.width * scale)}px`;
    sizer.style.height = `${Math.round(vp.height * scale)}px`;

    frame.style.width = `${vp.width}px`;
    frame.style.height = `${vp.height}px`;
    frame.style.transform = `scale(${scale})`;

    if (caption) {
      caption.hidden = isNarrow && (Boolean(state.inspectedZone) || state.inspectorOpen);
      const pct = Math.round(scale * 100);
      const hint = state.interactMode === "inspect" ? "点击画布区块可直接排版" : "实机试用模式";
      caption.textContent = `${vp.width} × ${vp.height} · ${pct}% · ${hint}`;
    }
  } else {
    state.stageScale = 1;
    sizer.style.width = "100%";
    sizer.style.height = "100%";
    frame.style.width = "100%";
    frame.style.height = "100%";
    frame.style.transform = "none";

    if (caption) {
      if (mobileFluid) {
        const showHint = state.interactMode === "inspect" && !state.inspectedZone && !state.inspectorOpen;
        caption.hidden = !showHint;
        caption.textContent = "点选画面任意方框 · 拖边缘可直接调大小";
      } else {
        caption.hidden = false;
        const w = Math.round(availW);
        const h = Math.round(availH);
        const hint = state.interactMode === "inspect" ? "点击画布区块可直接排版" : "实机试用模式";
        caption.textContent = `自适应 ${w} × ${h} · ${hint}`;
      }
    }
  }
  scheduleSyncSelectBox();
}

function updateSandboxHeader() {
  updateProfileControls();
  const metaEl = document.getElementById("diy-header-meta");
  const undoBtn = document.getElementById("diy-undo-btn");
  const redoBtn = document.getElementById("diy-redo-btn");
  const syncBtn = document.getElementById("diy-sync-btn");

  const changes = diffDiyConfig(draftConfig);
  const synced = isDraftSynced();
  byId("diy-save-error").hidden = !saveFailure;
  const presetObj = DIY_PRESETS.find((p) => p.id === draftConfig.presetId);

  if (metaEl) {
    const baseText =
      changes.length === 0
        ? "原厂标准"
        : `${presetObj && presetObj.id !== "default" ? `${presetObj.name} · ` : ""}已改 ${changes.length} 项`;
    metaEl.textContent = `${baseText} · ${saveFailure ? "未同步（保存失败）" : synced ? "已同步" : "未同步"}`;
    metaEl.classList.toggle("is-dirty", !synced);
  }

  if (syncBtn) syncBtn.textContent = synced ? "已同步" : "同步";
  if (undoBtn) undoBtn.disabled = state.historyPast.length === 0;
  if (redoBtn) redoBtn.disabled = state.historyFuture.length === 0;
}

// ============================================================================
// 画布点选检测、选框拖拽调尺寸与手机底部上下文调节条
// ============================================================================

const ZONE_META = {
  tabs: { title: "主导航栏", tab: "shell", section: "sec-nav", selector: ".pa-tabs" },
  top: { title: "顶栏标题", tab: "shell", section: "sec-header", selector: ".pa-top" },
  subnav: { title: "二级页签", tab: "shell", section: "sec-header", selector: ".pa-subnav" },
  toolbar: { title: "工具栏", tab: "shell", section: "sec-skeleton", selector: ".pa-toolbar" },
  row: { title: "条目行", tab: "list", section: "sec-row", selector: ".pa-row" },
  group: { title: "分组框", tab: "list", section: "sec-group", selector: ".pa-group" },
  card: { title: "卡片", tab: "type", section: "sec-controls", selector: ":is(.pa-card, .pa-sitecard, .pa-sgroup)" },
  button: { title: "按钮", tab: "beauty", section: "", selector: "button" }
};

const QUICK_SWATCHES = ["#221f1c", "#5b554e", "#ffffff", "#f5efe6", "#7a3b4e", "#b4690e", "#2b4c7e", "#1e2024"];

function describeZoneMetrics(zoneId, el) {
  const s = state.stageScale || 1;
  const logical = (px) => Math.round(px / s);
  const rect = el?.getBoundingClientRect?.();
  if (zoneId === "row") {
    const h = rect?.height ? logical(rect.height) : draftConfig.rowHeight;
    return `行高 ${h}px · 字号 ${draftConfig.baseFontSize}px`;
  }
  if (zoneId === "group") {
    return rect?.width
      ? `间距 ${draftConfig.groupGap}px · 宽 ${logical(rect.width)}px`
      : `间距 ${draftConfig.groupGap}px · 圆角 ${draftConfig.groupRadius}px`;
  }
  if (zoneId === "toolbar") {
    const pos = draftConfig.toolbarPosition === "bottom" ? "沉底" : "置顶";
    return rect?.height ? `${pos} · ${logical(rect.height)}px` : pos;
  }
  if (zoneId === "top" || zoneId === "subnav") {
    return rect?.height ? `高 ${logical(rect.height)}px` : "";
  }
  if (rect?.width && rect?.height) {
    return `${logical(rect.width)}×${logical(rect.height)}px`;
  }
  return "";
}

function revealInspectedInScroller(el) {
  const scroller = el?.closest?.(".pa-scroll");
  if (!scroller) return;
  const sr = scroller.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  if (!sr.height || !er.height) return;
  const pad = 18;
  if (er.bottom > sr.bottom - pad) {
    scroller.scrollTop += er.bottom - (sr.bottom - pad);
  } else if (er.top < sr.top + pad) {
    scroller.scrollTop -= (sr.top + pad) - er.top;
  }
}

function selectZoneTarget(zoneId, el, lineage = null) {
  const meta = ZONE_META[zoneId];
  if (!meta) return;
  state.inspectedEl = el || null;
  if (lineage) state.inspectedLineage = lineage;
  state.inspectedZone = {
    zoneId,
    title: meta.title,
    metrics: describeZoneMetrics(zoneId, el),
    tab: meta.tab,
    section: meta.section
  };

  // 手机端点选画布区块时优先使用底部轻量上下文条，不挤压主画布
  if (window.innerWidth < 720 && state.inspectorOpen) {
    state.inspectorOpen = false;
    byId("diy-sandbox")?.setAttribute("data-inspector", "closed");
  }

  if (zoneId === "button") {
    beautyTab = "component";
    zone = "button";
  }
  if (state.activeTab !== meta.tab) {
    state.activeTab = meta.tab;
    syncWbTabButtons();
  }
  renderWorkbench();
  renderInspectFloat();
  renderContextBar();

  if (meta.section && state.inspectorOpen) {
    const secEl = document.getElementById(meta.section);
    secEl?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }

  requestAnimationFrame(() => {
    updateStageFrameDimensions();
    if (state.stageMode === "fluid") applyStageCss();
    if (window.innerWidth < 720 && state.inspectedEl) {
      revealInspectedInScroller(state.inspectedEl);
    }
    syncSelectBox();
  });
}

function clearSelection() {
  state.inspectedZone = null;
  state.inspectedEl = null;
  state.inspectedLineage = [];
  state.activeHandleHud = "";
  renderInspectFloat();
  renderContextBar();
  syncSelectBox();
  if (state.inspectorOpen) renderWorkbench();
  requestAnimationFrame(() => {
    updateStageFrameDimensions();
    if (state.stageMode === "fluid") applyStageCss();
  });
}

function inspectElementInStage(target) {
  const mcdRoot = byId(activeBridge.rootId);
  if (!mcdRoot || !mcdRoot.contains(target)) return;

  const tabsEl = target.closest(".pa-tabs");
  const topEl = target.closest(".pa-top");
  const subnavEl = target.closest(".pa-subnav");
  const toolbarEl = target.closest(".pa-toolbar");
  const rowEl = target.closest(".pa-row");
  const groupEl = target.closest(".pa-group");
  const cardEl = target.closest(".pa-card, .pa-sitecard, .pa-sgroup");
  const btnEl = target.closest("button");

  let primaryId = "";
  let primaryEl = null;
  if (tabsEl) { primaryId = "tabs"; primaryEl = tabsEl; }
  else if (topEl) { primaryId = "top"; primaryEl = topEl; }
  else if (subnavEl) { primaryId = "subnav"; primaryEl = subnavEl; }
  else if (toolbarEl) { primaryId = "toolbar"; primaryEl = toolbarEl; }
  else if (rowEl) { primaryId = "row"; primaryEl = rowEl; }
  else if (groupEl) { primaryId = "group"; primaryEl = groupEl; }
  else if (cardEl) { primaryId = "card"; primaryEl = cardEl; }
  else if (btnEl) { primaryId = "button"; primaryEl = btnEl; }
  else return;

  // 记录点击处的层级链（如 分组框 › 条目行 › 按钮），手机底部条可一键切换父子目标
  const lineage = [];
  const pushItem = (zid, node) => {
    if (node && mcdRoot.contains(node) && !lineage.some((x) => x.zoneId === zid)) {
      lineage.push({ zoneId: zid, title: ZONE_META[zid].title, el: node });
    }
  };
  if (groupEl) pushItem("group", groupEl);
  if (cardEl) pushItem("card", cardEl);
  if (tabsEl) pushItem("tabs", tabsEl);
  if (topEl) pushItem("top", topEl);
  if (subnavEl) pushItem("subnav", subnavEl);
  if (toolbarEl) pushItem("toolbar", toolbarEl);
  if (rowEl) pushItem("row", rowEl);
  if (btnEl && primaryId !== "tabs" && primaryId !== "subnav") pushItem("button", btnEl);

  selectZoneTarget(primaryId, primaryEl, lineage);
}

let selectBoxFrame = 0;
function scheduleSyncSelectBox() {
  if (!state.inspectedZone || selectBoxFrame) return;
  selectBoxFrame = requestAnimationFrame(() => {
    selectBoxFrame = 0;
    syncSelectBox();
  });
}

function resolveInspectedElement() {
  if (!state.inspectedZone || !activeBridge) return null;
  const mcdRoot = byId(activeBridge.rootId);
  if (!mcdRoot) return null;
  const cur = state.inspectedEl;
  if (cur && cur.isConnected && mcdRoot.contains(cur) && cur.getClientRects().length > 0) {
    return cur;
  }
  const sel = ZONE_META[state.inspectedZone.zoneId]?.selector;
  if (!sel) return null;
  for (const node of mcdRoot.querySelectorAll(sel)) {
    if (node.getClientRects().length > 0) {
      state.inspectedEl = node;
      return node;
    }
  }
  return null;
}

function syncSelectBox() {
  const box = document.getElementById("diy-select-box");
  const tag = document.getElementById("diy-sel-tag");
  const canvas = document.getElementById("diy-stage-canvas");
  const frame = document.getElementById("diy-device-frame");
  if (!box || !tag || !canvas || !frame) return;

  if (!state.sandboxOpen || state.interactMode !== "inspect" || !state.inspectedZone || comparing) {
    box.hidden = true;
    return;
  }

  const el = resolveInspectedElement();
  if (!el) {
    box.hidden = true;
    return;
  }

  const canvasRect = canvas.getBoundingClientRect();
  const frameRect = frame.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const left = Math.max(r.left, frameRect.left);
  const top = Math.max(r.top, frameRect.top);
  const right = Math.min(r.right, frameRect.right);
  const bottom = Math.min(r.bottom, frameRect.bottom);
  const w = right - left;
  const h = bottom - top;
  if (w < 8 || h < 8) {
    box.hidden = true;
    return;
  }

  box.hidden = false;
  box.style.left = `${Math.round(left - canvasRect.left)}px`;
  box.style.top = `${Math.round(top - canvasRect.top)}px`;
  box.style.width = `${Math.round(w)}px`;
  box.style.height = `${Math.round(h)}px`;
  box.setAttribute("data-tag-inside", top - canvasRect.top < 26 ? "1" : "0");
  box.setAttribute("data-compact-x", w < 54 ? "1" : "0");
  box.setAttribute("data-compact-y", h < 34 ? "1" : "0");

  const s = state.stageScale || 1;
  const lw = Math.round(r.width / s);
  const lh = Math.round(r.height / s);
  tag.textContent = state.activeHandleHud || `${state.inspectedZone.title} · ${lw}×${lh}`;
}

function effectiveNavSide() {
  if (draftConfig.navPosition !== "auto") return draftConfig.navPosition;
  const vp = STAGE_VIEWPORTS.find((v) => v.id === state.stageMode);
  const w = vp?.width || byId("diy-device-frame")?.clientWidth || window.innerWidth;
  return w >= 1000 ? "left" : "bottom";
}

function getHandleSpec(zoneId, dir) {
  if (zoneId === "row") {
    if (dir === "n" || dir === "s") {
      return { label: "条目行高", kind: "cfg", key: "rowHeight", min: 28, max: 56, step: 1, axis: "y", sign: dir === "s" ? 1 : -1 };
    }
    if (dir === "w" || dir === "e") {
      return { label: "左右内距", kind: "cfg", key: "rowPaddingX", min: 4, max: 24, step: 1, axis: "x", sign: dir === "w" ? 1 : -1 };
    }
    return { label: "条目圆角", kind: "beauty", key: "row.border-radius", min: 0, max: 40, step: 1, axis: "diag", sign: -0.5, fallback: Math.min(8, draftConfig.radiusScale) };
  }
  if (zoneId === "group") {
    if (dir === "w" || dir === "e") {
      return { label: "左右边距", kind: "cfg", key: "pagePaddingX", min: 4, max: 36, step: 1, axis: "x", sign: dir === "w" ? 1 : -1 };
    }
    if (dir === "n" || dir === "s") {
      return { label: "分组间距", kind: "cfg", key: "groupGap", min: 0, max: 20, step: 1, axis: "y", sign: dir === "s" ? 1 : -1 };
    }
    return { label: "分组圆角", kind: "cfg", key: "groupRadius", min: 0, max: 22, step: 1, axis: "diag", sign: -0.5 };
  }
  if (zoneId === "tabs") {
    const side = effectiveNavSide();
    if (side === "left" || side === "right") {
      if (dir === "w" || dir === "e") {
        return { label: "侧栏宽度", kind: "cfg", key: "sidebarWidth", min: 140, max: 280, step: 2, axis: "x", sign: side === "left" ? 1 : -1 };
      }
      if (dir === "n" || dir === "s") {
        return { label: "导航内距", kind: "beauty", key: "tabs.padding", min: 0, max: 40, step: 1, axis: "y", sign: dir === "s" ? 0.5 : -0.5, fallback: 10 };
      }
    } else {
      if (dir === "n" || dir === "s") {
        return { label: "导航内距", kind: "beauty", key: "tabs.padding", min: 0, max: 40, step: 1, axis: "y", sign: dir === "n" ? -0.5 : 0.5, fallback: 5 };
      }
      if (dir === "w" || dir === "e") {
        return { label: "导航外距", kind: "beauty", key: "tabs.margin", min: 0, max: 40, step: 1, axis: "x", sign: dir === "w" ? 1 : -1, fallback: 10 };
      }
    }
    return { label: "导航圆角", kind: "beauty", key: "tabs.border-radius", min: 0, max: 40, step: 1, axis: "diag", sign: -0.5, fallback: draftConfig.mobileNavStyle === "dock" ? 0 : 26 };
  }
  if (zoneId === "toolbar" || zoneId === "card") {
    if (dir === "w" || dir === "e") {
      return { label: "左右边距", kind: "cfg", key: "pagePaddingX", min: 4, max: 36, step: 1, axis: "x", sign: dir === "w" ? 1 : -1 };
    }
    if (dir === "n" || dir === "s") {
      return { label: `${ZONE_META[zoneId].title}内距`, kind: "beauty", key: `${zoneId}.padding`, min: 0, max: 40, step: 1, axis: "y", sign: dir === "s" ? 0.5 : -0.5, fallback: zoneId === "card" ? 12 : 8 };
    }
    return zoneId === "card"
      ? { label: "全局圆角", kind: "cfg", key: "radiusScale", min: 0, max: 20, step: 1, axis: "diag", sign: -0.5 }
      : { label: "工具栏圆角", kind: "beauty", key: "toolbar.border-radius", min: 0, max: 40, step: 1, axis: "diag", sign: -0.5, fallback: 0 };
  }
  const title = ZONE_META[zoneId]?.title || "组件";
  if (dir === "n" || dir === "s") {
    return { label: `${title}内距`, kind: "beauty", key: `${zoneId}.padding`, min: 0, max: 40, step: 1, axis: "y", sign: dir === "s" ? 0.5 : -0.5, fallback: 8 };
  }
  if (dir === "w" || dir === "e") {
    return { label: `${title}外距`, kind: "beauty", key: `${zoneId}.margin`, min: 0, max: 40, step: 1, axis: "x", sign: dir === "w" ? 0.5 : -0.5, fallback: 0 };
  }
  return { label: `${title}圆角`, kind: "beauty", key: `${zoneId}.border-radius`, min: 0, max: 40, step: 1, axis: "diag", sign: -0.5, fallback: draftConfig.radiusScale };
}

function bindSelectBoxDrag(root) {
  const box = root.querySelector("#diy-select-box");
  if (!box) return;
  let drag = null;

  box.addEventListener("pointerdown", (e) => {
    const handle = e.target instanceof Element ? e.target.closest("[data-sel-handle]") : null;
    if (!handle || !state.inspectedZone) return;
    const dir = handle.getAttribute("data-sel-handle");
    const spec = getHandleSpec(state.inspectedZone.zoneId, dir);
    if (!spec) return;

    e.preventDefault();
    e.stopPropagation();
    handle.setPointerCapture?.(e.pointerId);
    handle.classList.add("is-active");
    box.classList.add("is-resizing");

    const startVal = spec.kind === "cfg"
      ? Number(draftConfig[spec.key])
      : Number(draftConfig.beauty[spec.key] ?? spec.fallback ?? 0);

    drag = {
      pointerId: e.pointerId,
      handle,
      spec,
      startX: e.clientX,
      startY: e.clientY,
      startVal,
      before: structuredClone(draftConfig)
    };
    state.activeHandleHud = `${spec.label} · ${startVal}px`;
    syncSelectBox();
  });

  box.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    const s = state.stageScale || 1;
    const dx = (e.clientX - drag.startX) / s;
    const dy = (e.clientY - drag.startY) / s;
    const rawDelta = drag.spec.axis === "x" ? dx : drag.spec.axis === "y" ? dy : (dx + dy) / 2;
    const stepped = Math.round((drag.startVal + rawDelta * drag.spec.sign) / drag.spec.step) * drag.spec.step;
    const nextVal = Math.min(drag.spec.max, Math.max(drag.spec.min, Math.round(stepped)));

    if (drag.spec.kind === "cfg") {
      const extra = drag.spec.key === "sidebarWidth" ? { sidebarCompact: false } : {};
      draftConfig = normalizeDiyConfig({ ...draftConfig, presetId: "custom", ...extra, [drag.spec.key]: nextVal });
    } else {
      draftConfig = normalizeDiyConfig({
        ...draftConfig,
        presetId: "custom",
        beauty: { ...draftConfig.beauty, [drag.spec.key]: nextVal }
      });
    }
    state.activeHandleHud = `${drag.spec.label} · ${nextVal}px`;
    queueEdit();
    syncContextLiveValues();
  });

  const finishDrag = (e) => {
    if (!drag || (e.pointerId != null && e.pointerId !== drag.pointerId)) return;
    drag.handle.classList.remove("is-active");
    box.classList.remove("is-resizing");
    const before = drag.before;
    drag = null;
    state.activeHandleHud = "";
    flushEdit();
    if (JSON.stringify(before) !== JSON.stringify(draftConfig)) {
      const layout = layoutOf(draftStore);
      layout.profiles[slot] = before;
      state.historyPast.push({ layout, slot });
      if (state.historyPast.length > 40) state.historyPast.shift();
      state.historyFuture = [];
      updateSandboxHeader();
    }
    renderContextBar();
    if (state.inspectorOpen) renderWorkbench();
    syncSelectBox();
  };

  box.addEventListener("pointerup", finishDrag);
  box.addEventListener("pointercancel", finishDrag);
}

function formatCfgVal(key, val) {
  if (key === "contentMaxWidth") return val === 0 ? "铺满" : `${val}px`;
  if (key === "lineHeight") return (val / 100).toFixed(2);
  if (key === "letterSpacing") return val > 0 ? `+${val}` : String(val);
  if (["titleScale", "metaScale", "borderStrength", "switchScale"].includes(key)) return `${val}%`;
  return `${val}px`;
}

function syncContextLiveValues() {
  const bar = document.getElementById("diy-ctx-bar");
  if (!bar || bar.hidden) return;
  for (const input of bar.querySelectorAll("input.diy-ctx-range[data-ctx-range]")) {
    const key = input.getAttribute("data-ctx-range");
    const kind = input.getAttribute("data-ctx-kind");
    if (kind === "cfg") {
      const v = draftConfig[key];
      if (document.activeElement !== input) input.value = String(v);
      const badge = bar.querySelector(`[data-ctx-val="cfg:${key}"]`);
      if (badge) badge.textContent = formatCfgVal(key, v);
      const rst = bar.querySelector(`[data-ctx-reset="${key}"][data-ctx-kind="cfg"]`);
      if (rst) rst.disabled = v === DEFAULT_DIY_CONFIG[key];
    } else if (kind === "beauty") {
      const raw = draftConfig.beauty[key];
      const unit = input.getAttribute("data-ctx-unit") || "px";
      if (raw != null && document.activeElement !== input) input.value = String(raw);
      const badge = bar.querySelector(`[data-ctx-val="beauty:${key}"]`);
      if (badge) {
        badge.textContent = raw == null ? "继承" : `${raw}${unit}`;
        badge.classList.toggle("is-inherit", raw == null);
      }
      const rst = bar.querySelector(`[data-ctx-reset="${key}"][data-ctx-kind="beauty"]`);
      if (rst) rst.disabled = raw == null;
    }
  }
}

function renderContextBar() {
  const bar = document.getElementById("diy-ctx-bar");
  const lineageEl = document.getElementById("diy-ctx-lineage");
  const bodyEl = document.getElementById("diy-ctx-body");
  if (!bar || !lineageEl || !bodyEl) return;

  const show = state.sandboxOpen && state.interactMode === "inspect" && Boolean(state.inspectedZone) && !state.inspectorOpen && window.innerWidth < 720;
  if (!show) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;

  const z = state.inspectedZone;
  const zid = z.zoneId;
  const c = draftConfig;
  const b = c.beauty;

  const chips = state.inspectedLineage.length
    ? state.inspectedLineage
    : [{ zoneId: zid, title: z.title, el: state.inspectedEl }];
  lineageEl.innerHTML = chips
    .map(
      (item, idx) =>
        `<button type="button" class="diy-ctx-chip ${item.zoneId === zid ? "on" : ""}" data-ctx-target="${idx}">${item.title}</button>`
    )
    .join("");

  bar.querySelectorAll("#diy-ctx-cats .diy-ctx-cat").forEach((btn) => {
    btn.classList.toggle("on", btn.getAttribute("data-ctx-cat") === state.ctxCat);
  });

  const cfgSlider = (key, label, min, max, step = 1) => {
    const val = c[key];
    const isDef = val === DEFAULT_DIY_CONFIG[key];
    return `
      <div class="diy-ctx-srow">
        <span class="diy-ctx-lbl">${label}</span>
        <button type="button" class="diy-ctx-step" data-ctx-step="${key}" data-ctx-kind="cfg" data-delta="${-step}" aria-label="${label}减小">−</button>
        <input type="range" class="diy-ctx-range" min="${min}" max="${max}" step="${step}" value="${val}" data-ctx-range="${key}" data-ctx-kind="cfg" aria-label="${label}">
        <button type="button" class="diy-ctx-step" data-ctx-step="${key}" data-ctx-kind="cfg" data-delta="${step}" aria-label="${label}增大">+</button>
        <span class="diy-ctx-val" data-ctx-val="cfg:${key}">${formatCfgVal(key, val)}</span>
        <button type="button" class="diy-ctx-rst" data-ctx-reset="${key}" data-ctx-kind="cfg" title="恢复默认" ${isDef ? "disabled" : ""}>↺</button>
      </div>
    `;
  };

  const btySlider = (bKey, label, min, max, fallback, unit = "px") => {
    const raw = b[bKey];
    const val = raw ?? fallback;
    return `
      <div class="diy-ctx-srow">
        <span class="diy-ctx-lbl">${label}</span>
        <button type="button" class="diy-ctx-step" data-ctx-step="${bKey}" data-ctx-kind="beauty" data-min="${min}" data-max="${max}" data-fallback="${fallback}" data-delta="-1" aria-label="${label}减小">−</button>
        <input type="range" class="diy-ctx-range" min="${min}" max="${max}" step="1" value="${val}" data-ctx-range="${bKey}" data-ctx-kind="beauty" data-ctx-unit="${unit}" aria-label="${label}">
        <button type="button" class="diy-ctx-step" data-ctx-step="${bKey}" data-ctx-kind="beauty" data-min="${min}" data-max="${max}" data-fallback="${fallback}" data-delta="1" aria-label="${label}增大">+</button>
        <span class="diy-ctx-val ${raw == null ? "is-inherit" : ""}" data-ctx-val="beauty:${bKey}">${raw == null ? "继承" : `${raw}${unit}`}</span>
        <button type="button" class="diy-ctx-rst" data-ctx-reset="${bKey}" data-ctx-kind="beauty" title="恢复继承" ${raw == null ? "disabled" : ""}>↺</button>
      </div>
    `;
  };

  const pillRow = (label, pillsHtml) => `
    <div class="diy-ctx-prow">
      <span class="diy-ctx-lbl">${label}</span>
      <div class="diy-ctx-pills">${pillsHtml}</div>
    </div>
  `;

  const cfgPills = (label, key, opts, kind = "str") =>
    pillRow(
      label,
      opts
        .map(([val, text]) => {
          const active = c[key] === val;
          return `<button type="button" class="diy-ctx-pill ${active ? "on" : ""}" data-ctx-set="${key}" data-ctx-val="${val}" data-ctx-vtype="${kind}">${text}</button>`;
        })
        .join("")
    );

  const colorRow = (bKey, label, fallbackHex = "#888888") => {
    const cur = b[bKey];
    return `
      <div class="diy-ctx-crow">
        <span class="diy-ctx-lbl">${label}</span>
        <input type="color" class="diy-ctx-color" data-ctx-color="${bKey}" value="${cur || fallbackHex}" aria-label="${label}">
        <div class="diy-ctx-swatches">
          ${QUICK_SWATCHES.map(
            (hex) =>
              `<button type="button" class="diy-ctx-swatch ${cur?.toLowerCase() === hex ? "on" : ""}" style="background:${hex}" data-ctx-swatch="${hex}" data-ctx-bkey="${bKey}" aria-label="${label} ${hex}"></button>`
          ).join("")}
        </div>
        <button type="button" class="diy-ctx-rst" data-ctx-reset="${bKey}" data-ctx-kind="beauty" title="恢复继承" ${cur == null ? "disabled" : ""}>↺</button>
      </div>
    `;
  };

  const rows = [];

  if (state.ctxCat === "size") {
    if (zid === "row") {
      rows.push(
        cfgSlider("rowHeight", "条目行高", 28, 56, 1),
        cfgSlider("rowGap", "条目行距", 0, 10, 1),
        cfgSlider("rowPaddingX", "左右内距", 4, 24, 1),
        cfgSlider("baseFontSize", "基准字号", 12, 19, 0.5),
        btySlider("row.border-radius", "行圆角", 0, 40, Math.min(8, c.radiusScale))
      );
    } else if (zid === "group") {
      rows.push(
        cfgSlider("pagePaddingX", "左右边距", 4, 36, 1),
        cfgSlider("groupGap", "分组间距", 0, 20, 1),
        cfgSlider("groupRadius", "分组圆角", 0, 22, 1),
        cfgSlider("groupIndent", "组内缩进", 0, 28, 2),
        cfgSlider("contentMaxWidth", "内容限宽", 0, 1200, 40)
      );
    } else if (zid === "tabs") {
      const side = effectiveNavSide();
      if (side === "left" || side === "right") {
        rows.push(cfgSlider("sidebarWidth", "侧栏宽度", 140, 280, 4));
      }
      rows.push(
        btySlider("tabs.padding", "导航内距", 0, 40, 5),
        btySlider("tabs.margin", "导航外距", 0, 40, 10),
        btySlider("tabs.border-radius", "导航圆角", 0, 40, c.mobileNavStyle === "dock" ? 0 : 26),
        btySlider("tabs.font-size", "导航字号", 10, 40, 13),
        btySlider("tabBlur", "毛玻璃", 0, 36, 12)
      );
    } else if (zid === "top") {
      rows.push(
        btySlider("top.padding", "顶栏内距", 0, 40, 8),
        cfgSlider("titleScale", "标题缩放", 80, 135, 5),
        btySlider("top.font-size", "顶栏字号", 10, 40, 16),
        btySlider("top.border-radius", "顶栏圆角", 0, 40, 0)
      );
    } else if (zid === "subnav") {
      rows.push(
        btySlider("subnav.padding", "页签内距", 0, 40, 6),
        btySlider("subnav.font-size", "页签字号", 10, 40, 13),
        btySlider("subnav.border-radius", "页签圆角", 0, 40, 0),
        btySlider("subnav.margin", "页签外距", 0, 40, 0)
      );
    } else if (zid === "toolbar") {
      rows.push(
        btySlider("toolbar.padding", "工具内距", 0, 40, 8),
        cfgSlider("pagePaddingX", "左右边距", 4, 36, 1),
        btySlider("toolbar.font-size", "工具字号", 10, 40, 13),
        btySlider("toolbar.border-radius", "工具圆角", 0, 40, 0)
      );
    } else if (zid === "card") {
      rows.push(
        cfgSlider("cardGap", "卡片间距", 4, 24, 2),
        cfgSlider("radiusScale", "全局圆角", 0, 20, 1),
        btySlider("card.padding", "卡片内距", 0, 40, 12),
        btySlider("card.border-radius", "卡片圆角", 0, 40, c.radiusScale),
        btySlider("card.font-size", "卡片字号", 10, 40, Math.round(c.baseFontSize))
      );
    } else {
      rows.push(
        btySlider(`${zid}.font-size`, "按钮字号", 10, 40, 13),
        btySlider(`${zid}.border-radius`, "按钮圆角", 0, 40, c.radiusScale),
        btySlider(`${zid}.padding`, "按钮内距", 0, 40, 8),
        btySlider(`${zid}.margin`, "按钮外距", 0, 40, 0)
      );
    }
  } else if (state.ctxCat === "style") {
    if (zid === "row") {
      const partShort = { handle: "把手", check: "勾选", tk: "Token", peek: "查看", switch: "开关" };
      const partPills = c.rowOrder
        .filter((id) => id !== "name")
        .map((id) => {
          const off = c.rowHidden.includes(id);
          return `<button type="button" class="diy-ctx-pill ${off ? "is-off" : "on"}" data-ctx-row-hide="${id}">${partShort[id] || id}</button>`;
        })
        .join("");
      const swLeft = c.rowOrder[0] === "switch";
      rows.push(
        cfgPills("长条目名", "entryNameWrap", [["ellipsis", "单行省略"], ["wrap", "完整换行"]]),
        pillRow(
          "开关位置",
          `<button type="button" class="diy-ctx-pill ${!swLeft ? "on" : ""}" data-ctx-sw-side="right">开关靠右</button>` +
          `<button type="button" class="diy-ctx-pill ${swLeft ? "on" : ""}" data-ctx-sw-side="left">开关靠左（单手）</button>`
        ),
        pillRow("行内部件", partPills),
        cfgPills("标签位置", "badgePosition", [["inline", "紧跟"], ["right", "靠右"], ["newline", "换行"], ["hidden", "隐藏"]]),
        cfgPills("名称字重", "entryFontWeight", [[400, "常规"], [500, "中等"], [600, "半粗"], [700, "粗体"]], "num"),
        cfgSlider("switchScale", "开关尺寸", 80, 125, 5)
      );
    } else if (zid === "group") {
      rows.push(
        cfgPills("分组风格", "groupStyle", [["card", "圆角卡片"], ["stitch", "左侧缝线"], ["flat", "柔底无框"], ["minimal", "极简底线"]]),
        cfgPills("网格列数", "listColumns", [[1, "单列列表"], [2, "双列网格"]], "num"),
        cfgSlider("borderStrength", "边框浓度", 0, 220, 10)
      );
    } else if (zid === "tabs") {
      const modPills = MODULE_DEFS.map((m) => {
        const off = c.hiddenModules.includes(m.id);
        return `<button type="button" class="diy-ctx-pill ${off ? "is-off" : "on"}" data-ctx-mod-toggle="${m.id}">${m.label}</button>`;
      }).join("");
      rows.push(
        cfgPills("停靠位置", "navPosition", [["auto", "自动"], ["bottom", "底栏"], ["top", "顶栏"], ["left", "左侧"], ["right", "右侧"]]),
        cfgPills("底栏形态", "mobileNavStyle", [["pill", "灵动胶囊"], ["dock", "经典全字"], ["compact", "纯图标"]]),
        pillRow(
          "图文显示",
          [["", "默认"], ["both", "图文"], ["icon", "纯图标"], ["text", "纯文字"]]
            .map(([val, lbl]) => `<button type="button" class="diy-ctx-pill ${(b.navMode || "") === val ? "on" : ""}" data-ctx-bset="navMode" data-ctx-val="${val}">${lbl}</button>`)
            .join("")
        ),
        pillRow("显示栏目", modPills)
      );
    } else if (zid === "top") {
      rows.push(
        cfgPills("顶栏密度", "headerCompact", [[false, "标准顶栏"], [true, "紧凑顶栏"]], "bool"),
        cfgPills("标题对齐", "headerAlign", [["left", "标题居左"], ["center", "标题居中"]]),
        cfgPills("备份图标", "hideHeaderBackup", [[false, "显示"], [true, "隐藏"]], "bool")
      );
    } else if (zid === "subnav") {
      const isBottom = c.shellOrder[c.shellOrder.length - 1] === "sub";
      rows.push(
        cfgPills("页签风格", "subnavStyle", [["underline", "墨线"], ["pills", "胶囊"], ["segmented", "分段"]]),
        cfgPills("页签对齐", "subnavAlign", [["left", "居左"], ["center", "居中"], ["stretch", "等宽"]]),
        pillRow(
          "上下位置",
          `<button type="button" class="diy-ctx-pill ${!isBottom ? "on" : ""}" data-ctx-sub-pos="top">置顶</button>` +
          `<button type="button" class="diy-ctx-pill ${isBottom ? "on" : ""}" data-ctx-sub-pos="bottom">沉底</button>`
        ),
        cfgPills("统计条", "hideTokenBar", [[false, "显示 Token"], [true, "隐藏 Token"]], "bool")
      );
    } else if (zid === "toolbar") {
      rows.push(
        cfgPills("工具位置", "toolbarPosition", [["top", "置顶"], ["bottom", "沉底（单手直达）"]])
      );
    } else {
      rows.push(
        cfgPills("界面字体", "fontFamily", [["system", "无衬线"], ["serif", "宋体"], ["kai", "楷体"], ["mono", "等宽"], ["rounded", "圆体"]]),
        cfgSlider("borderStrength", "边框浓度", 0, 220, 10)
      );
    }
  } else {
    const isHidden = Boolean(b[`${zid}.hidden`]);
    rows.push(
      colorRow(`${zid}.color`, "文字色", "#221f1c"),
      colorRow(`${zid}.background`, "背景色", "#ffffff"),
      colorRow("tint", "面板底色", "#f8f6f2"),
      colorRow("thread", "强调主色", "#7a3b4e"),
      pillRow(
        "组件显隐",
        `<button type="button" class="diy-ctx-pill ${!isHidden ? "on" : ""}" data-ctx-zone-hide="${zid}" data-ctx-val="show">显示全部${z.title}</button>` +
        `<button type="button" class="diy-ctx-pill ${isHidden ? "on" : ""}" data-ctx-zone-hide="${zid}" data-ctx-val="hide">隐藏全部${z.title}</button>`
      )
    );
  }

  rows.push(`
    <div class="diy-ctx-foot">
      <span class="diy-ctx-hint">可直接拖拽画布上选框的四边与右下角调大小/圆角</span>
      <button type="button" class="diy-ctx-more" data-ctx-open-wb="1">全局面板 ↗</button>
    </div>
  `);

  bodyEl.innerHTML = rows.join("");
}

function bindContextBarEvents(root) {
  const bar = root.querySelector("#diy-ctx-bar");
  if (!bar) return;

  let slideBefore = null;
  bar.addEventListener("pointerdown", (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.hasAttribute("data-ctx-range")) {
      slideBefore = structuredClone(draftConfig);
    }
  });

  bar.addEventListener("input", (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.hasAttribute("data-ctx-range")) {
      if (!slideBefore) slideBefore = structuredClone(draftConfig);
      const key = t.getAttribute("data-ctx-range");
      const kind = t.getAttribute("data-ctx-kind");
      const val = Number(t.value);
      if (!key || !Number.isFinite(val)) return;
      if (kind === "cfg") {
        const extra = key === "sidebarWidth" ? { sidebarCompact: false } : {};
        draftConfig = normalizeDiyConfig({ ...draftConfig, presetId: "custom", ...extra, [key]: val });
      } else {
        draftConfig = normalizeDiyConfig({
          ...draftConfig,
          presetId: "custom",
          beauty: { ...draftConfig.beauty, [key]: Math.round(val) }
        });
      }
      queueEdit();
      syncContextLiveValues();
      return;
    }

    if (t instanceof HTMLInputElement && t.hasAttribute("data-ctx-color")) {
      if (!slideBefore) slideBefore = structuredClone(draftConfig);
      const bKey = t.getAttribute("data-ctx-color");
      if (bKey && /^#[a-f\d]{6}$/i.test(t.value)) {
        draftConfig = normalizeDiyConfig({
          ...draftConfig,
          presetId: "custom",
          beauty: { ...draftConfig.beauty, [bKey]: t.value }
        });
        queueEdit();
      }
    }
  });

  bar.addEventListener("change", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement)) return;
    if (t.hasAttribute("data-ctx-range") || t.hasAttribute("data-ctx-color")) {
      flushEdit();
      if (slideBefore && JSON.stringify(slideBefore) !== JSON.stringify(draftConfig)) {
        const layout = layoutOf(draftStore);
        layout.profiles[slot] = slideBefore;
        state.historyPast.push({ layout, slot });
        if (state.historyPast.length > 40) state.historyPast.shift();
        state.historyFuture = [];
        updateSandboxHeader();
      }
      slideBefore = null;
      renderContextBar();
    }
  });

  bar.addEventListener("click", (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    if (target.closest("#diy-ctx-close")) {
      clearSelection();
      return;
    }

    const catBtn = target.closest("[data-ctx-cat]");
    if (catBtn) {
      state.ctxCat = catBtn.getAttribute("data-ctx-cat") || "size";
      renderContextBar();
      return;
    }

    const targetChip = target.closest("[data-ctx-target]");
    if (targetChip) {
      const idx = Number(targetChip.getAttribute("data-ctx-target"));
      const item = state.inspectedLineage[idx];
      if (item) selectZoneTarget(item.zoneId, item.el, state.inspectedLineage);
      return;
    }

    if (target.closest("[data-ctx-open-wb]")) {
      if (state.inspectedZone?.zoneId === "button") {
        beautyTab = "component";
        zone = "button";
        state.activeTab = "beauty";
      } else if (state.inspectedZone?.tab) {
        state.activeTab = state.inspectedZone.tab;
      }
      state.inspectorOpen = true;
      root.dataset.height = "half";
      root.setAttribute("data-inspector", "open");
      syncWbTabButtons();
      renderContextBar();
      renderWorkbench();
      requestAnimationFrame(() => {
        updateStageFrameDimensions();
        if (state.stageMode === "fluid") applyStageCss();
      });
      return;
    }

    const stepBtn = target.closest("[data-ctx-step]");
    if (stepBtn) {
      const key = stepBtn.getAttribute("data-ctx-step");
      const kind = stepBtn.getAttribute("data-ctx-kind");
      const delta = Number(stepBtn.getAttribute("data-delta") || 0);
      if (!key || !delta) return;
      if (kind === "cfg") {
        const extra = key === "sidebarWidth" ? { sidebarCompact: false } : {};
        pushDraftChange((c) => ({ ...c, presetId: "custom", ...extra, [key]: c[key] + delta }));
      } else {
        const min = Number(stepBtn.getAttribute("data-min"));
        const max = Number(stepBtn.getAttribute("data-max"));
        const fallback = Number(stepBtn.getAttribute("data-fallback") || 0);
        const cur = Number(draftConfig.beauty[key] ?? fallback);
        const nextVal = Math.min(max, Math.max(min, Math.round(cur + delta)));
        changeBeauty({ [key]: nextVal });
      }
      return;
    }

    const rstBtn = target.closest("[data-ctx-reset]");
    if (rstBtn) {
      const key = rstBtn.getAttribute("data-ctx-reset");
      const kind = rstBtn.getAttribute("data-ctx-kind");
      if (!key) return;
      if (kind === "cfg") {
        pushDraftChange((c) => ({ ...c, presetId: "custom", [key]: DEFAULT_DIY_CONFIG[key] }));
      } else {
        changeBeauty({ [key]: undefined });
      }
      return;
    }

    const setBtn = target.closest("[data-ctx-set]");
    if (setBtn) {
      const key = setBtn.getAttribute("data-ctx-set");
      const raw = setBtn.getAttribute("data-ctx-val");
      const vtype = setBtn.getAttribute("data-ctx-vtype");
      if (!key || raw == null) return;
      const val = vtype === "num" ? Number(raw) : vtype === "bool" ? raw === "true" : raw;
      pushDraftChange((c) => ({ ...c, presetId: "custom", [key]: val }));
      return;
    }

    const bsetBtn = target.closest("[data-ctx-bset]");
    if (bsetBtn) {
      const bKey = bsetBtn.getAttribute("data-ctx-bset");
      const val = bsetBtn.getAttribute("data-ctx-val");
      if (bKey) changeBeauty({ [bKey]: val || undefined });
      return;
    }

    const swatchBtn = target.closest("[data-ctx-swatch]");
    if (swatchBtn) {
      const hex = swatchBtn.getAttribute("data-ctx-swatch");
      const bKey = swatchBtn.getAttribute("data-ctx-bkey");
      if (bKey && hex) changeBeauty({ [bKey]: hex });
      return;
    }

    const rowHideBtn = target.closest("[data-ctx-row-hide]");
    if (rowHideBtn) {
      const partId = rowHideBtn.getAttribute("data-ctx-row-hide");
      if (partId && partId !== "name") {
        pushDraftChange((c) => {
          const has = c.rowHidden.includes(partId);
          return { ...c, presetId: "custom", rowHidden: has ? c.rowHidden.filter((x) => x !== partId) : [...c.rowHidden, partId] };
        });
      }
      return;
    }

    const swSideBtn = target.closest("[data-ctx-sw-side]");
    if (swSideBtn) {
      const wantLeft = swSideBtn.getAttribute("data-ctx-sw-side") === "left";
      pushDraftChange((c) => {
        const rest = c.rowOrder.filter((id) => id !== "switch");
        return { ...c, presetId: "custom", rowOrder: wantLeft ? ["switch", ...rest] : [...rest, "switch"] };
      });
      return;
    }

    const modToggleBtn = target.closest("[data-ctx-mod-toggle]");
    if (modToggleBtn) {
      const modId = modToggleBtn.getAttribute("data-ctx-mod-toggle");
      if (!modId) return;
      const isOff = draftConfig.hiddenModules.includes(modId);
      if (!isOff) {
        const visibleMods = MODULE_DEFS.filter((m) => !draftConfig.hiddenModules.includes(m.id));
        if (visibleMods.length <= 1 && visibleMods[0]?.id === modId) {
          showToast("至少保留 1 个可见栏目");
          return;
        }
      }
      pushDraftChange((c) => ({
        ...c,
        presetId: "custom",
        hiddenModules: isOff ? c.hiddenModules.filter((id) => id !== modId) : [...new Set([...c.hiddenModules, modId])]
      }));
      return;
    }

    const subPosBtn = target.closest("[data-ctx-sub-pos]");
    if (subPosBtn) {
      const wantBottom = subPosBtn.getAttribute("data-ctx-sub-pos") === "bottom";
      pushDraftChange((c) => ({
        ...c,
        presetId: "custom",
        shellOrder: wantBottom ? ["top", "main", "sub"] : ["top", "sub", "main"]
      }));
      return;
    }

    const zoneHideBtn = target.closest("[data-ctx-zone-hide]");
    if (zoneHideBtn) {
      const targetZone = zoneHideBtn.getAttribute("data-ctx-zone-hide");
      const wantHide = zoneHideBtn.getAttribute("data-ctx-val") === "hide";
      if (targetZone) changeBeauty({ [`${targetZone}.hidden`]: wantHide || undefined });
    }
  });
}

function refreshInspectMetrics() {
  if (!state.inspectedZone) {
    syncSelectBox();
    return;
  }
  const z = state.inspectedZone;
  z.metrics = describeZoneMetrics(z.zoneId, state.inspectedEl);
  renderInspectFloat();
  syncContextLiveValues();
  syncSelectBox();
}

function renderInspectFloat() {
  const box = document.getElementById("diy-inspect-float");
  const nameEl = document.getElementById("diy-inspect-name");
  const metricsEl = document.getElementById("diy-inspect-metrics");
  const actEl = document.getElementById("diy-inspect-actions");
  if (!box || !nameEl || !metricsEl || !actEl) return;

  if (!state.inspectedZone) {
    box.hidden = true;
    return;
  }

  const z = state.inspectedZone;
  box.hidden = false;
  nameEl.textContent = z.title;
  metricsEl.textContent = z.metrics;

  if (z.zoneId === "tabs") {
    actEl.innerHTML = `
      <button type="button" class="diy-quick-act" data-qact="nav-pos" data-val="bottom">底栏</button>
      <button type="button" class="diy-quick-act" data-qact="nav-pos" data-val="top">顶栏</button>
      <button type="button" class="diy-quick-act" data-qact="nav-pos" data-val="left">左侧</button>
      <button type="button" class="diy-quick-act" data-qact="nav-pos" data-val="right">右侧</button>
      <button type="button" class="diy-quick-act" data-qact="open-modules">栏目开关</button>
    `;
  } else if (z.zoneId === "row") {
    actEl.innerHTML = `
      <button type="button" class="diy-quick-act" data-qact="row-h" data-delta="-4">行高 -4</button>
      <button type="button" class="diy-quick-act" data-qact="row-h" data-delta="4">行高 +4</button>
      <button type="button" class="diy-quick-act" data-qact="row-switch-left">开关左右互换</button>
      <button type="button" class="diy-quick-act" data-qact="row-wrap-toggle">长名换行</button>
      <button type="button" class="diy-quick-act" data-qact="row-toggle-handle">显隐把手</button>
    `;
  } else if (z.zoneId === "group") {
    actEl.innerHTML = `
      <button type="button" class="diy-quick-act" data-qact="group-style" data-val="card">卡片</button>
      <button type="button" class="diy-quick-act" data-qact="group-style" data-val="stitch">左侧缝线</button>
      <button type="button" class="diy-quick-act" data-qact="group-style" data-val="flat">柔底无框</button>
      <button type="button" class="diy-quick-act" data-qact="group-style" data-val="minimal">极简底线</button>
      <button type="button" class="diy-quick-act" data-qact="cols-toggle">单/双列</button>
    `;
  } else if (z.zoneId === "toolbar") {
    actEl.innerHTML = `
      <button type="button" class="diy-quick-act" data-qact="toolbar-pos" data-val="top">工具栏置顶</button>
      <button type="button" class="diy-quick-act" data-qact="toolbar-pos" data-val="bottom">工具栏沉底</button>
    `;
  } else if (z.zoneId === "top" || z.zoneId === "subnav") {
    actEl.innerHTML = `
      <button type="button" class="diy-quick-act" data-qact="header-compact-toggle">紧凑顶栏</button>
      <button type="button" class="diy-quick-act" data-qact="subnav-style-cycle">切页签样式</button>
      <button type="button" class="diy-quick-act" data-qact="subnav-bottom-toggle">页签置顶/沉底</button>
    `;
  } else {
    actEl.innerHTML = `
      <button type="button" class="diy-quick-act" data-qact="font-delta" data-delta="-1">字号 -1</button>
      <button type="button" class="diy-quick-act" data-qact="font-delta" data-delta="1">字号 +1</button>
    `;
  }
  actEl.insertAdjacentHTML("afterbegin",'<button class="diy-quick-act" data-qact="deep">精调样式</button>');
}

function handleQuickAction(btn) {
  const act = btn.getAttribute("data-qact");
  if (!act) return;

  if(act==="deep"){
    beautyTab="component";
    zone=state.inspectedZone.zoneId;
    state.inspectorOpen=true;
    byId("diy-sandbox").dataset.inspector="open";
    renderContextBar();
    state.activeTab="beauty";
    syncWbTabButtons();
    renderWorkbench();
    byId("diy-wb-scroll").scrollTop=0;
    requestAnimationFrame(updateStageFrameDimensions);
    return;
  }
  if (act === "open-modules") {
    state.activeTab = "modules";
    syncWbTabButtons();
    renderWorkbench();
  } else if (act === "nav-pos") {
    const val = btn.getAttribute("data-val");
    pushDraftChange((c) => ({ ...c, presetId: "custom", navPosition: val }));
  } else if (act === "row-h") {
    const delta = Number(btn.getAttribute("data-delta") || 0);
    pushDraftChange((c) => ({ ...c, presetId: "custom", rowHeight: c.rowHeight + delta }));
  } else if (act === "row-switch-left") {
    pushDraftChange((c) => {
      const isFirst = c.rowOrder[0] === "switch";
      const rest = c.rowOrder.filter((id) => id !== "switch");
      return { ...c, presetId: "custom", rowOrder: isFirst ? [...rest, "switch"] : ["switch", ...rest] };
    });
  } else if (act === "row-wrap-toggle") {
    pushDraftChange((c) => ({ ...c, presetId: "custom", entryNameWrap: c.entryNameWrap === "wrap" ? "ellipsis" : "wrap" }));
  } else if (act === "row-toggle-handle") {
    pushDraftChange((c) => {
      const has = c.rowHidden.includes("handle");
      return { ...c, presetId: "custom", rowHidden: has ? c.rowHidden.filter((x) => x !== "handle") : [...c.rowHidden, "handle"] };
    });
  } else if (act === "group-style") {
    const val = btn.getAttribute("data-val");
    pushDraftChange((c) => ({ ...c, presetId: "custom", groupStyle: val }));
  } else if (act === "cols-toggle") {
    pushDraftChange((c) => ({ ...c, presetId: "custom", listColumns: c.listColumns === 2 ? 1 : 2 }));
  } else if (act === "toolbar-pos") {
    const val = btn.getAttribute("data-val");
    pushDraftChange((c) => ({ ...c, presetId: "custom", toolbarPosition: val }));
  } else if (act === "header-compact-toggle") {
    pushDraftChange((c) => ({ ...c, presetId: "custom", headerCompact: !c.headerCompact }));
  } else if (act === "subnav-style-cycle") {
    const order = ["underline", "pills", "segmented"];
    const next = order[(order.indexOf(draftConfig.subnavStyle) + 1) % order.length];
    pushDraftChange((c) => ({ ...c, presetId: "custom", subnavStyle: next }));
  } else if (act === "subnav-bottom-toggle") {
    pushDraftChange((c) => {
      const isBottom = c.shellOrder[c.shellOrder.length - 1] === "sub";
      return { ...c, presetId: "custom", shellOrder: isBottom ? ["top", "sub", "main"] : ["top", "main", "sub"] };
    });
  } else if (act === "font-delta") {
    const delta = Number(btn.getAttribute("data-delta") || 0);
    pushDraftChange((c) => ({ ...c, presetId: "custom", baseFontSize: c.baseFontSize + delta }));
  }
}

// ============================================================================
// 预设缩略线框图 + 右侧属性工作台渲染
// ============================================================================

function renderPresetThumbnail(id) {
  if (id === "workstation") {
    return `
      <div class="diy-preset-thumb">
        <div class="diy-wire-body">
          <div class="diy-wire-side"></div>
          <div class="diy-wire-grid2">
            <div class="diy-wire-row"></div>
            <div class="diy-wire-row"></div>
            <div class="diy-wire-row"></div>
            <div class="diy-wire-row"></div>
          </div>
        </div>
      </div>
    `;
  }
  if (id === "retro_stitch") {
    return `
      <div class="diy-preset-thumb">
        <div class="diy-wire-bar"></div>
        <div class="diy-wire-col diy-wire-stitch">
          <div class="diy-wire-row"></div>
          <div class="diy-wire-row"></div>
        </div>
        <div class="diy-wire-dock"></div>
      </div>
    `;
  }
  if (id === "thumb") {
    return `
      <div class="diy-preset-thumb">
        <div class="diy-wire-col">
          <div class="diy-wire-row"></div>
          <div class="diy-wire-row"></div>
        </div>
        <div class="diy-wire-bar"></div>
        <div class="diy-wire-dock"></div>
      </div>
    `;
  }
  if (id === "dense") {
    return `
      <div class="diy-preset-thumb">
        <div class="diy-wire-col" style="gap:1.5px;">
          <div class="diy-wire-row"></div>
          <div class="diy-wire-row"></div>
          <div class="diy-wire-row"></div>
          <div class="diy-wire-row"></div>
        </div>
        <div class="diy-wire-dock"></div>
      </div>
    `;
  }
  if (id === "editorial") {
    return `
      <div class="diy-preset-thumb" style="padding:5px 7px;">
        <div class="diy-wire-col" style="gap:4px;">
          <div class="diy-wire-row"></div>
          <div class="diy-wire-row"></div>
        </div>
        <div class="diy-wire-pill"></div>
      </div>
    `;
  }
  return `
    <div class="diy-preset-thumb">
      <div class="diy-wire-bar"></div>
      <div class="diy-wire-col">
        <div class="diy-wire-row"></div>
        <div class="diy-wire-row"></div>
      </div>
      <div class="diy-wire-pill"></div>
    </div>
  `;
}

function syncWbTabButtons() {
  const tabs = document.querySelectorAll("#diy-wb-tabs .diy-wb-tab");
  tabs.forEach((btn) => {
    btn.classList.toggle("on", btn.getAttribute("data-wbtab") === state.activeTab);
  });
}

function renderModuleToggleCard(mod, c) {
  const isOn = !c.hiddenModules.includes(mod.id);
  const subHtml =
    isOn && mod.subtabs.length > 0
      ? `
        <div class="diy-subtab-row">
          <span class="diy-subtab-lbl">子页签</span>
          ${mod.subtabs
            .map((sub) => {
              const subOff = c.hiddenSubtabs.includes(sub.id);
              return `<button type="button" class="diy-subtab-btn ${subOff ? "is-off" : ""}" data-toggle-subtab="${sub.id}" data-parent-mod="${mod.id}" aria-pressed="${!subOff}" title="${subOff ? "点击重新显示" : "点击隐藏此子页签"}">${sub.label}</button>`;
            })
            .join("")}
        </div>
      `
      : "";

  return `
    <div class="diy-mod-item ${isOn ? "" : "is-off"}">
      <div class="diy-mod-main">
        <div class="diy-mod-text">
          <span class="diy-mod-name">${mod.label}</span>
          <span class="diy-mod-desc">${mod.desc}</span>
        </div>
        <label class="diy-switch" title="${isOn ? "关闭" : "开启"}「${mod.label}」页面">
          <input type="checkbox" data-toggle-module="${mod.id}" aria-label="显示${mod.label}页" ${isOn ? "checked" : ""}>
          <span class="diy-switch-track" aria-hidden="true"></span>
        </label>
      </div>
      ${subHtml}
    </div>
  `;
}

function renderWorkbench() {
  const container = document.getElementById("diy-wb-scroll");
  if (!container) return;

  const c = draftConfig;
  clearMarks();
  const focusedSec = state.inspectedZone?.section || "";

  if(state.activeTab==="beauty")return renderBeauty(container);
  if (state.activeTab === "presets") {
    const changes = diffDiyConfig(c);
    container.innerHTML = `
      <div class="diy-sec">
        <div class="diy-sec-head">
          <span class="diy-sec-title">一键排版流派</span>
          <span class="diy-sec-sub">保留你的模块开关</span>
        </div>
        <div class="diy-preset-list">
          ${DIY_PRESETS.map(
            (p) => `
              <button type="button" class="diy-preset-card ${c.presetId === p.id ? "on" : ""}" data-preset-id="${p.id}">
                ${renderPresetThumbnail(p.id)}
                <div class="diy-preset-info">
                  <div class="diy-preset-top">
                    <span class="diy-preset-name">${p.name}</span>
                    <span class="diy-preset-tag">· ${p.tag}</span>
                  </div>
                  <div class="diy-preset-desc">${p.desc}</div>
                </div>
              </button>
            `
          ).join("")}
        </div>
      </div>

      <div class="diy-sec">
        <div class="diy-sec-head">
          <span class="diy-sec-title">当前改动 (${changes.length})</span>
          ${changes.length > 0 ? `<button type="button" class="diy-mini-btn" data-action="reset-all">恢复原厂</button>` : ""}
        </div>
        ${
          changes.length === 0
            ? `<div class="diy-sec-sub">当前为原厂默认排版。选择上方方案，或切到「模块」「布局」「列表」「排版」自由调整。</div>`
            : `<ul class="diy-diff-list">${changes.map((t) => `<li>${t}</li>`).join("")}</ul>`
        }
      </div>
    `;
    renderFavorites(container);
    return;
  }

  if (state.activeTab === "modules") {
    const workMods = MODULE_DEFS.filter((m) => m.group === "work");
    const toolMods = MODULE_DEFS.filter((m) => m.group === "tool");
    const visibleCount = MODULE_DEFS.length - c.hiddenModules.length;

    container.innerHTML = `
      <div class="diy-sec">
        <div class="diy-sec-head">
          <span class="diy-sec-title">快捷功能组合</span>
          <span class="diy-sec-sub">已开启 ${visibleCount}/${MODULE_DEFS.length} 栏</span>
        </div>
        <div class="diy-opt-grid is-3col">
          <button type="button" class="diy-opt-btn ${c.hiddenModules.length === 0 && c.hiddenSubtabs.length === 0 ? "on" : ""}" data-mod-bundle="all">全部开启</button>
          <button type="button" class="diy-opt-btn" data-mod-bundle="no-conn">去连接精简</button>
          <button type="button" class="diy-opt-btn" data-mod-bundle="core-only">仅留核心</button>
        </div>
        <div class="diy-sec-sub">关闭不需要的页面后，导航栏与子页签会同步隐藏；打开本体时若默认页已关闭，会自动跳到首个可见页。</div>
      </div>

      <div class="diy-sec">
        <div class="diy-sec-head">
          <span class="diy-sec-title">工作区主栏目</span>
          <span class="diy-sec-sub">可单独关子页签</span>
        </div>
        <div class="diy-mod-list">
          ${workMods.map((m) => renderModuleToggleCard(m, c)).join("")}
        </div>
      </div>

      <div class="diy-sec">
        <div class="diy-sec-head">
          <span class="diy-sec-title">工具区栏目</span>
          <span class="diy-sec-sub">全关时隐藏「更多」</span>
        </div>
        <div class="diy-mod-list">
          ${toolMods.map((m) => renderModuleToggleCard(m, c)).join("")}
        </div>
      </div>

      <div class="diy-sec">
        <div class="diy-sec-head">
          <span class="diy-sec-title">顶栏小组件</span>
        </div>
        <div class="diy-mod-list">
          <div class="diy-mod-item ${c.hideHeaderBackup ? "is-off" : ""}">
            <div class="diy-mod-main">
              <div class="diy-mod-text">
                <span class="diy-mod-name">顶栏备份按钮</span>
                <span class="diy-mod-desc">预设/世界书页右上角的历史备份图标</span>
              </div>
              <label class="diy-switch" title="显隐顶栏备份按钮">
                <input type="checkbox" data-toggle-widget="hideHeaderBackup" aria-label="显示顶栏备份按钮" ${c.hideHeaderBackup ? "" : "checked"}>
                <span class="diy-switch-track" aria-hidden="true"></span>
              </label>
            </div>
          </div>
          <div class="diy-mod-item ${c.hideTokenBar ? "is-off" : ""}">
            <div class="diy-mod-main">
              <div class="diy-mod-text">
                <span class="diy-mod-name">Token 合计条</span>
                <span class="diy-mod-desc">页签栏右侧的总 Token 统计与单条显示开关</span>
              </div>
              <label class="diy-switch" title="显隐 Token 合计条">
                <input type="checkbox" data-toggle-widget="hideTokenBar" aria-label="显示 Token 合计条" ${c.hideTokenBar ? "" : "checked"}>
                <span class="diy-switch-track" aria-hidden="true"></span>
              </label>
            </div>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (state.activeTab === "shell") {
    const toolItems = NAV_ITEMS.filter((n) => n.group === "tool");
    container.innerHTML = `
      <div class="diy-sec ${focusedSec === "sec-nav" ? "is-focused" : ""}" id="sec-nav">
        <div class="diy-sec-head">
          <span class="diy-sec-title">主导航与底栏</span>
        </div>

        <div class="diy-field">
          <span class="diy-label">主导航停靠位置</span>
          <div class="diy-opt-grid">
            ${[
              ["auto", "自动"],
              ["bottom", "底栏"],
              ["top", "顶栏"],
              ["left", "左侧"],
              ["right", "右侧"]
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="diy-opt-btn ${c.navPosition === val ? "on" : ""}" data-cfg-key="navPosition" data-cfg-val="${val}">${label}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="diy-field">
          <span class="diy-label">底栏形态</span>
          <div class="diy-opt-grid">
            ${[
              ["pill", "灵动胶囊"],
              ["dock", "经典全文字"],
              ["compact", "纯图标"]
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="diy-opt-btn ${c.mobileNavStyle === val ? "on" : ""}" data-cfg-key="mobileNavStyle" data-cfg-val="${val}">${label}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">侧栏宽度</span>
            <span class="diy-val">${c.sidebarCompact ? "紧凑 68px" : `${c.sidebarWidth}px`}</span>
          </div>
          <input type="range" class="diy-range" min="140" max="280" step="4" value="${c.sidebarWidth}" data-cfg-range="sidebarWidth">
          <div class="diy-opt-grid is-2col">
            <button type="button" class="diy-opt-btn ${!c.sidebarCompact ? "on" : ""}" data-cfg-bool="sidebarCompact" data-cfg-val="false">标准图文侧栏</button>
            <button type="button" class="diy-opt-btn ${c.sidebarCompact ? "on" : ""}" data-cfg-bool="sidebarCompact" data-cfg-val="true">紧凑图标侧栏</button>
          </div>
        </div>

        <div class="diy-field">
          <span class="diy-label">手机底栏直达工具（免点更多）</span>
          <div class="diy-opt-grid">
            ${toolItems
              .map((item) => {
                const modHidden = c.hiddenModules.includes(item.id);
                const on = !modHidden && c.promotedTools.includes(item.id);
                return `<button type="button" class="diy-opt-btn ${on ? "on" : ""}" data-promote-tool="${item.id}" ${modHidden ? "disabled title='该栏目已在模块页关闭'" : ""}>${on ? "✓ " : ""}${item.label}</button>`;
              })
              .join("")}
          </div>
        </div>
      </div>

      <div class="diy-sec ${focusedSec === "sec-skeleton" ? "is-focused" : ""}" id="sec-skeleton">
        <div class="diy-sec-head">
          <span class="diy-sec-title">骨架顺序与工具栏</span>
          <span class="diy-sec-sub">可拖拽调序</span>
        </div>

        <div class="diy-order-list" data-order-group="shellOrder">
          ${c.shellOrder
            .map((id, idx) => {
              const item = SHELL_BLOCKS.find((b) => b.id === id);
              return `
                <div class="diy-order-item" draggable="true" data-order-group="shellOrder" data-order-id="${id}">
                  <div class="diy-order-left">
                    <span class="diy-drag-grip">⋮⋮</span>
                    <span>${item?.label || id}</span>
                  </div>
                  <div class="diy-order-ctrls">
                    <button type="button" class="diy-mini-btn" data-move-group="shellOrder" data-move-id="${id}" data-move-dir="-1" ${idx === 0 ? "disabled" : ""}>↑</button>
                    <button type="button" class="diy-mini-btn" data-move-group="shellOrder" data-move-id="${id}" data-move-dir="1" ${idx === c.shellOrder.length - 1 ? "disabled" : ""}>↓</button>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>

        <div class="diy-field">
          <span class="diy-label">搜索与操作工具栏位置</span>
          <div class="diy-opt-grid is-2col">
            <button type="button" class="diy-opt-btn ${c.toolbarPosition === "top" ? "on" : ""}" data-cfg-key="toolbarPosition" data-cfg-val="top">置顶</button>
            <button type="button" class="diy-opt-btn ${c.toolbarPosition === "bottom" ? "on" : ""}" data-cfg-key="toolbarPosition" data-cfg-val="bottom">沉底（单手直达）</button>
          </div>
        </div>
      </div>

      <div class="diy-sec ${focusedSec === "sec-header" ? "is-focused" : ""}" id="sec-header">
        <div class="diy-sec-head">
          <span class="diy-sec-title">顶栏、二级页签与窗口形态</span>
        </div>

        <div class="diy-field">
          <span class="diy-label">二级页签风格</span>
          <div class="diy-opt-grid">
            ${[
              ["underline", "墨线"],
              ["pills", "胶囊"],
              ["segmented", "分段"]
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="diy-opt-btn ${c.subnavStyle === val ? "on" : ""}" data-cfg-key="subnavStyle" data-cfg-val="${val}">${label}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="diy-field">
          <span class="diy-label">二级页签对齐</span>
          <div class="diy-opt-grid">
            ${[
              ["left", "居左"],
              ["center", "居中"],
              ["stretch", "等宽"]
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="diy-opt-btn ${c.subnavAlign === val ? "on" : ""}" data-cfg-key="subnavAlign" data-cfg-val="${val}">${label}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="diy-field">
          <span class="diy-label">顶栏密度与对齐</span>
          <div class="diy-opt-grid is-2col">
            <button type="button" class="diy-opt-btn ${!c.headerCompact ? "on" : ""}" data-cfg-bool="headerCompact" data-cfg-val="false">标准顶栏</button>
            <button type="button" class="diy-opt-btn ${c.headerCompact ? "on" : ""}" data-cfg-bool="headerCompact" data-cfg-val="true">紧凑顶栏</button>
            <button type="button" class="diy-opt-btn ${c.headerAlign === "left" ? "on" : ""}" data-cfg-key="headerAlign" data-cfg-val="left">标题居左</button>
            <button type="button" class="diy-opt-btn ${c.headerAlign === "center" ? "on" : ""}" data-cfg-key="headerAlign" data-cfg-val="center">标题居中</button>
          </div>
        </div>

        <div class="diy-field">
          <span class="diy-label">面板窗口形态</span>
          <div class="diy-opt-grid is-2col">
            <button type="button" class="diy-opt-btn ${c.shellMode === "fullscreen" ? "on" : ""}" data-cfg-key="shellMode" data-cfg-val="fullscreen">全屏铺满</button>
            <button type="button" class="diy-opt-btn ${c.shellMode === "window" ? "on" : ""}" data-cfg-key="shellMode" data-cfg-val="window">居中悬浮窗</button>
          </div>
        </div>

        ${
          c.shellMode === "window"
            ? `
          <div class="diy-field">
            <div class="diy-field-row">
              <span class="diy-label">悬浮窗最大宽度</span>
              <span class="diy-val">${c.windowMaxWidth}px</span>
            </div>
            <input type="range" class="diy-range" min="680" max="1440" step="20" value="${c.windowMaxWidth}" data-cfg-range="windowMaxWidth">
          </div>
        `
            : ""
        }
      </div>

      <div class="diy-sec">
        <div class="diy-sec-head">
          <span class="diy-sec-title">主导航栏目顺序</span>
          <span class="diy-sec-sub">拖拽调序</span>
        </div>
        <div class="diy-order-list" data-order-group="navOrder">
          ${c.navOrder
            .map((id, idx) => {
              const item = NAV_ITEMS.find((n) => n.id === id);
              const isHidden = c.hiddenModules.includes(id);
              return `
                <div class="diy-order-item ${isHidden ? "is-hidden" : ""}" draggable="true" data-order-group="navOrder" data-order-id="${id}">
                  <div class="diy-order-left">
                    <span class="diy-drag-grip">⋮⋮</span>
                    <span>${item?.label || id}${isHidden ? "（已关闭）" : ""}</span>
                  </div>
                  <div class="diy-order-ctrls">
                    <button type="button" class="diy-mini-btn" data-move-group="navOrder" data-move-id="${id}" data-move-dir="-1" ${idx === 0 ? "disabled" : ""}>↑</button>
                    <button type="button" class="diy-mini-btn" data-move-group="navOrder" data-move-id="${id}" data-move-dir="1" ${idx === c.navOrder.length - 1 ? "disabled" : ""}>↓</button>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
    return;
  }

  if (state.activeTab === "list") {
    const visibleRowChips = c.rowOrder
      .filter((id) => !c.rowHidden.includes(id))
      .map((id) => {
        const shortMap = { handle: "≡", check: "○", name: "条目名称", tk: "120tk", peek: "查看", switch: "开关" };
        return `<span class="diy-bp-chip ${id === "name" ? "is-name" : ""}">${shortMap[id] || id}</span>`;
      })
      .join("");

    container.innerHTML = `
      <div class="diy-sec ${focusedSec === "sec-row" ? "is-focused" : ""}" id="sec-row">
        <div class="diy-sec-head">
          <span class="diy-sec-title">条目行内部件排序与显隐</span>
          <span class="diy-sec-sub">拖拽或点箭头</span>
        </div>

        <div class="diy-row-blueprint" aria-label="当前行内排版顺序示意">${visibleRowChips}</div>

        <div class="diy-order-list" data-order-group="rowOrder">
          ${c.rowOrder
            .map((id, idx) => {
              const part = ROW_PARTS.find((p) => p.id === id);
              const isHidden = c.rowHidden.includes(id);
              const canHide = id !== "name";
              return `
                <div class="diy-order-item ${isHidden ? "is-hidden" : ""}" draggable="true" data-order-group="rowOrder" data-order-id="${id}">
                  <div class="diy-order-left">
                    <span class="diy-drag-grip">⋮⋮</span>
                    <span>${part?.label || id}</span>
                  </div>
                  <div class="diy-order-ctrls">
                    <button type="button" class="diy-mini-btn" data-move-group="rowOrder" data-move-id="${id}" data-move-dir="-1" ${idx === 0 ? "disabled" : ""} title="前移">↑</button>
                    <button type="button" class="diy-mini-btn" data-move-group="rowOrder" data-move-id="${id}" data-move-dir="1" ${idx === c.rowOrder.length - 1 ? "disabled" : ""} title="后移">↓</button>
                    ${
                      canHide
                        ? `<button type="button" class="diy-mini-btn ${isHidden ? "is-eye-off" : ""}" data-toggle-row-hide="${id}" title="${isHidden ? "点击显示" : "点击隐藏"}">${isHidden ? ICONS.eyeOff : ICONS.eye}</button>`
                        : `<span class="diy-sec-sub" style="padding:0 4px;">必显</span>`
                    }
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">条目行高</span>
            <span class="diy-val">${c.rowHeight}px</span>
          </div>
          <input type="range" class="diy-range" min="28" max="56" step="1" value="${c.rowHeight}" data-cfg-range="rowHeight">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">条目行间距</span>
            <span class="diy-val">${c.rowGap}px</span>
          </div>
          <input type="range" class="diy-range" min="0" max="10" step="1" value="${c.rowGap}" data-cfg-range="rowGap">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">条目左右内距</span>
            <span class="diy-val">${c.rowPaddingX}px</span>
          </div>
          <input type="range" class="diy-range" min="4" max="24" step="1" value="${c.rowPaddingX}" data-cfg-range="rowPaddingX">
        </div>

        <div class="diy-field">
          <span class="diy-label">长条目名称</span>
          <div class="diy-opt-grid is-2col">
            <button type="button" class="diy-opt-btn ${c.entryNameWrap === "ellipsis" ? "on" : ""}" data-cfg-key="entryNameWrap" data-cfg-val="ellipsis">单行省略</button>
            <button type="button" class="diy-opt-btn ${c.entryNameWrap === "wrap" ? "on" : ""}" data-cfg-key="entryNameWrap" data-cfg-val="wrap">多行完整显示</button>
          </div>
        </div>

        <div class="diy-field">
          <span class="diy-label">条目内标签位置</span>
          <div class="diy-opt-grid">
            ${[
              ["inline", "紧跟名称"],
              ["right", "靠右"],
              ["newline", "换行"],
              ["hidden", "隐藏"]
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="diy-opt-btn ${c.badgePosition === val ? "on" : ""}" data-cfg-key="badgePosition" data-cfg-val="${val}">${label}</button>`
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="diy-sec ${focusedSec === "sec-group" ? "is-focused" : ""}" id="sec-group">
        <div class="diy-sec-head">
          <span class="diy-sec-title">分组容器与列数</span>
        </div>

        <div class="diy-field">
          <span class="diy-label">分组框风格</span>
          <div class="diy-opt-grid is-2col">
            ${[
              ["card", "圆角卡片"],
              ["stitch", "左侧缝线虚线"],
              ["flat", "柔底无框"],
              ["minimal", "极简底线"]
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="diy-opt-btn ${c.groupStyle === val ? "on" : ""}" data-cfg-key="groupStyle" data-cfg-val="${val}">${label}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="diy-field">
          <span class="diy-label">宽屏网格列数</span>
          <div class="diy-opt-grid is-2col">
            <button type="button" class="diy-opt-btn ${c.listColumns === 1 ? "on" : ""}" data-cfg-num="listColumns" data-cfg-val="1">单列列表</button>
            <button type="button" class="diy-opt-btn ${c.listColumns === 2 ? "on" : ""}" data-cfg-num="listColumns" data-cfg-val="2">双列网格</button>
          </div>
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">分组间距</span>
            <span class="diy-val">${c.groupGap}px</span>
          </div>
          <input type="range" class="diy-range" min="0" max="20" step="1" value="${c.groupGap}" data-cfg-range="groupGap">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">分组圆角</span>
            <span class="diy-val">${c.groupRadius}px</span>
          </div>
          <input type="range" class="diy-range" min="0" max="22" step="1" value="${c.groupRadius}" data-cfg-range="groupRadius">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">组内左侧缩进</span>
            <span class="diy-val">${c.groupIndent}px</span>
          </div>
          <input type="range" class="diy-range" min="0" max="28" step="2" value="${c.groupIndent}" data-cfg-range="groupIndent">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">页面左右边距</span>
            <span class="diy-val">${c.pagePaddingX}px</span>
          </div>
          <input type="range" class="diy-range" min="4" max="36" step="2" value="${c.pagePaddingX}" data-cfg-range="pagePaddingX">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">内容最大列宽</span>
            <span class="diy-val">${c.contentMaxWidth === 0 ? "铺满" : `${c.contentMaxWidth}px`}</span>
          </div>
          <input type="range" class="diy-range" min="0" max="1200" step="40" value="${c.contentMaxWidth}" data-cfg-range="contentMaxWidth">
        </div>
      </div>
    `;
    return;
  }

  if (state.activeTab === "type") {
    container.innerHTML = `
      <div class="diy-sec">
        <div class="diy-sec-head">
          <span class="diy-sec-title">字体与文字排版</span>
        </div>

        <div class="diy-field">
          <span class="diy-label">界面字体</span>
          <div class="diy-opt-grid">
            ${[
              ["system", "无衬线"],
              ["serif", "宋体"],
              ["kai", "楷体"],
              ["mono", "等宽"],
              ["rounded", "圆体"]
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="diy-opt-btn ${c.fontFamily === val ? "on" : ""}" data-cfg-key="fontFamily" data-cfg-val="${val}">${label}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="diy-field">
          <span class="diy-label">正文编辑框字体</span>
          <div class="diy-opt-grid">
            ${[
              ["mono", "等宽"],
              ["sans", "黑体"],
              ["serif", "衬线"]
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="diy-opt-btn ${c.editorFontFamily === val ? "on" : ""}" data-cfg-key="editorFontFamily" data-cfg-val="${val}">${label}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">基准字号</span>
            <span class="diy-val">${c.baseFontSize}px</span>
          </div>
          <input type="range" class="diy-range" min="12" max="19" step="0.5" value="${c.baseFontSize}" data-cfg-range="baseFontSize">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">标题缩放</span>
            <span class="diy-val">${c.titleScale}%</span>
          </div>
          <input type="range" class="diy-range" min="80" max="135" step="5" value="${c.titleScale}" data-cfg-range="titleScale">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">小字缩放</span>
            <span class="diy-val">${c.metaScale}%</span>
          </div>
          <input type="range" class="diy-range" min="80" max="125" step="5" value="${c.metaScale}" data-cfg-range="metaScale">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">正文行高</span>
            <span class="diy-val">${(c.lineHeight / 100).toFixed(2)}</span>
          </div>
          <input type="range" class="diy-range" min="125" max="185" step="5" value="${c.lineHeight}" data-cfg-range="lineHeight">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">字间距</span>
            <span class="diy-val">${c.letterSpacing > 0 ? `+${c.letterSpacing}` : c.letterSpacing}</span>
          </div>
          <input type="range" class="diy-range" min="-2" max="8" step="1" value="${c.letterSpacing}" data-cfg-range="letterSpacing">
        </div>

        <div class="diy-field">
          <span class="diy-label">条目名称字重</span>
          <div class="diy-opt-grid">
            ${[
              [400, "常规"],
              [500, "中等"],
              [600, "半粗"],
              [700, "粗体"]
            ]
              .map(
                ([val, label]) =>
                  `<button type="button" class="diy-opt-btn ${c.entryFontWeight === val ? "on" : ""}" data-cfg-num="entryFontWeight" data-cfg-val="${val}">${label}</button>`
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="diy-sec ${focusedSec === "sec-controls" ? "is-focused" : ""}" id="sec-controls">
        <div class="diy-sec-head">
          <span class="diy-sec-title">圆角、线框与控件</span>
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">全局圆角</span>
            <span class="diy-val">${c.radiusScale}px</span>
          </div>
          <input type="range" class="diy-range" min="0" max="20" step="1" value="${c.radiusScale}" data-cfg-range="radiusScale">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">边框浓度</span>
            <span class="diy-val">${c.borderStrength}%</span>
          </div>
          <input type="range" class="diy-range" min="0" max="220" step="10" value="${c.borderStrength}" data-cfg-range="borderStrength">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">开关尺寸</span>
            <span class="diy-val">${c.switchScale}%</span>
          </div>
          <input type="range" class="diy-range" min="80" max="125" step="5" value="${c.switchScale}" data-cfg-range="switchScale">
        </div>

        <div class="diy-field">
          <div class="diy-field-row">
            <span class="diy-label">卡片间距</span>
            <span class="diy-val">${c.cardGap}px</span>
          </div>
          <input type="range" class="diy-range" min="4" max="24" step="2" value="${c.cardGap}" data-cfg-range="cardGap">
        </div>
      </div>

      <div class="diy-sec">
        <div class="diy-sec-head">
          <span class="diy-sec-title">自定义附加 CSS</span>
          <button type="button" class="diy-mini-btn" id="diy-expand-css">展开编辑</button>
        </div>
        <textarea class="diy-textarea" id="diy-custom-css-input" placeholder="#mcd-root .pa-row { ... }" maxlength="8000" spellcheck="false"></textarea>
      </div>
    `;
    byId("diy-custom-css-input").value = c.customCss;
  }
}

// ============================================================================
// 事件绑定
// ============================================================================

function bindSandboxEvents(root) {
  root.addEventListener("change", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement)) return;

    // 模块开关
    const modId = t.getAttribute("data-toggle-module");
    if (modId) {
      const wantShow = t.checked;
      const visibleMods = MODULE_DEFS.filter((m) => !draftConfig.hiddenModules.includes(m.id));
      if (!wantShow && visibleMods.length <= 1 && visibleMods[0]?.id === modId) {
        t.checked = true;
        showToast("至少保留 1 个可见栏目");
        return;
      }
      pushDraftChange((c) => {
        const nextHidden = wantShow
          ? c.hiddenModules.filter((id) => id !== modId)
          : [...new Set([...c.hiddenModules, modId])];
        return { ...c, presetId: "custom", hiddenModules: nextHidden };
      });
      return;
    }

    // 顶栏小组件开关（checked = 显示，!checked = 隐藏）
    const widgetKey = t.getAttribute("data-toggle-widget");
    if (widgetKey === "hideHeaderBackup" || widgetKey === "hideTokenBar") {
      pushDraftChange((c) => ({ ...c, presetId: "custom", [widgetKey]: !t.checked }));
      return;
    }
  });

  root.addEventListener("click", (e) => {
    const target = e.target;
    if (!(target instanceof Element) || target.closest("#diy-stage-mount")) return;

    // 快捷模块组合
    const bundleBtn = target.closest("[data-mod-bundle]");
    if (bundleBtn) {
      const b = bundleBtn.getAttribute("data-mod-bundle");
      if (b === "all") {
        pushDraftChange((c) => ({
          ...c,
          presetId: "custom",
          hiddenModules: [],
          hiddenSubtabs: [],
          hideHeaderBackup: false,
          hideTokenBar: false
        }));
        showToast("已开启全部栏目与子页签");
      } else if (b === "no-conn") {
        pushDraftChange((c) => ({
          ...c,
          presetId: "custom",
          hiddenModules: ["conn", "schemes", "health"],
          hiddenSubtabs: []
        }));
        showToast("已关闭连接、方案与体检页");
      } else if (b === "core-only") {
        pushDraftChange((c) => ({
          ...c,
          presetId: "custom",
          hiddenModules: ["check", "conn", "schemes", "clean", "health"],
          hiddenSubtabs: []
        }));
        showToast("已切换为仅留预设、缝合与设置");
      }
      return;
    }

    // 二级子页签开关
    const subBtn = target.closest("[data-toggle-subtab]");
    if (subBtn) {
      const subId = subBtn.getAttribute("data-toggle-subtab");
      const parentModId = subBtn.getAttribute("data-parent-mod");
      const mod = MODULE_DEFS.find((m) => m.id === parentModId);
      if (!subId || !mod) return;

      const isCurrentlyOff = draftConfig.hiddenSubtabs.includes(subId);
      if (!isCurrentlyOff) {
        const remainingSubs = mod.subtabs.filter(
          (s) => s.id !== subId && !draftConfig.hiddenSubtabs.includes(s.id)
        );
        if (remainingSubs.length === 0) {
          // 关掉最后一个子页签：若还有其他可见栏目，自动关闭整个父栏目；否则提示
          const visibleMods = MODULE_DEFS.filter((m) => !draftConfig.hiddenModules.includes(m.id));
          if (visibleMods.length <= 1) {
            showToast("至少保留 1 个可见页签");
            return;
          }
          pushDraftChange((c) => ({
            ...c,
            presetId: "custom",
            hiddenModules: [...new Set([...c.hiddenModules, mod.id])]
          }));
          showToast(`已关闭整个「${mod.label}」栏目`);
          return;
        }
      }

      pushDraftChange((c) => {
        const nextSubs = isCurrentlyOff
          ? c.hiddenSubtabs.filter((id) => id !== subId)
          : [...new Set([...c.hiddenSubtabs, subId])];
        return { ...c, presetId: "custom", hiddenSubtabs: nextSubs };
      });
      return;
    }

    // 交互模式切换
    const imodeBtn = target.closest("#diy-interact-seg button[data-imode]");
    if (imodeBtn) {
      state.interactMode = imodeBtn.getAttribute("data-imode") || "inspect";
      root.setAttribute("data-interact", state.interactMode);
      root.querySelectorAll("#diy-interact-seg button").forEach((b) => {
        b.classList.toggle("on", b === imodeBtn);
      });
      if (state.interactMode === "play") {
        clearSelection();
      } else {
        updateStageFrameDimensions();
      }
      showToast(state.interactMode === "inspect" ? "点选模式：点击画布区块快速排版" : "试用模式：可正常操作麦当劳功能");
      return;
    }

    // 折叠/展开属性面板
    if (target.closest("#diy-toggle-panel-btn")) {
      root.dataset.height = "half"; state.inspectorOpen = !state.inspectorOpen;
      root.setAttribute("data-inspector", state.inspectorOpen ? "open" : "closed");
      renderContextBar();
      requestAnimationFrame(() => {
        updateStageFrameDimensions();
        if (state.stageMode === "fluid") applyStageCss();
        syncSelectBox();
      });
      return;
    }

    // 关闭快编浮动条
    if (target.closest("#diy-inspect-dismiss")) {
      clearSelection();
      return;
    }

    // 快编浮动动作
    const qactBtn = target.closest(".diy-quick-act[data-qact]");
    if (qactBtn) {
      handleQuickAction(qactBtn);
      return;
    }

    // 工作台 Tab
    const wbTabBtn = target.closest("#diy-wb-tabs .diy-wb-tab[data-wbtab]");
    if (wbTabBtn) {
      state.activeTab = wbTabBtn.getAttribute("data-wbtab") || "presets";
      syncWbTabButtons();
      renderWorkbench();
      return;
    }

    // 一键流派预设
    const presetCard = target.closest(".diy-preset-card[data-preset-id]");
    if (presetCard) {
      const pid = presetCard.getAttribute("data-preset-id");
      if (pid) {
        state.inspectedZone = null;
        state.inspectedEl = null;
        state.inspectedLineage = [];
        renderInspectFloat();
        renderContextBar();
        syncSelectBox();
        const nextCfg = applyPresetTemplate(pid, {
          preserveModulesFrom: pid === "default" ? null : draftConfig
        });
        pushDraftChange(nextCfg);
        addSnapshot("切换方案 · " + (DIY_PRESETS.find(x=>x.id===pid)?.name || pid));
        const pObj = DIY_PRESETS.find((x) => x.id === pid);
        showToast(`已切换「${pObj?.name || pid}」`);
      }
      return;
    }

    const cfgKeyBtn = target.closest(".diy-opt-btn[data-cfg-key]");
    if (cfgKeyBtn) {
      const key = cfgKeyBtn.getAttribute("data-cfg-key");
      const val = cfgKeyBtn.getAttribute("data-cfg-val");
      if (key && val !== null) {
        pushDraftChange((c) => ({ ...c, presetId: "custom", [key]: val }));
      }
      return;
    }

    const cfgBoolBtn = target.closest(".diy-opt-btn[data-cfg-bool]");
    if (cfgBoolBtn) {
      const key = cfgBoolBtn.getAttribute("data-cfg-bool");
      const val = cfgBoolBtn.getAttribute("data-cfg-val") === "true";
      if (key) {
        pushDraftChange((c) => ({ ...c, presetId: "custom", [key]: val }));
      }
      return;
    }

    const cfgNumBtn = target.closest(".diy-opt-btn[data-cfg-num]");
    if (cfgNumBtn) {
      const key = cfgNumBtn.getAttribute("data-cfg-num");
      const val = Number(cfgNumBtn.getAttribute("data-cfg-val"));
      if (key && Number.isFinite(val)) {
        pushDraftChange((c) => ({ ...c, presetId: "custom", [key]: val }));
      }
      return;
    }

    const promoteBtn = target.closest(".diy-opt-btn[data-promote-tool]");
    if (promoteBtn && !promoteBtn.hasAttribute("disabled")) {
      const toolId = promoteBtn.getAttribute("data-promote-tool");
      if (toolId) {
        pushDraftChange((c) => {
          const exists = c.promotedTools.includes(toolId);
          return {
            ...c,
            presetId: "custom",
            promotedTools: exists ? c.promotedTools.filter((id) => id !== toolId) : [...c.promotedTools, toolId]
          };
        });
      }
      return;
    }

    const moveBtn = target.closest(".diy-mini-btn[data-move-group]");
    if (moveBtn) {
      const group = moveBtn.getAttribute("data-move-group");
      const itemId = moveBtn.getAttribute("data-move-id");
      const dir = Number(moveBtn.getAttribute("data-move-dir") || 0);
      if (group && itemId && dir) {
        pushDraftChange((c) => {
          const arr = [...(c[group] || [])];
          const idx = arr.indexOf(itemId);
          const targetIdx = idx + dir;
          if (idx < 0 || targetIdx < 0 || targetIdx >= arr.length) return c;
          const [moved] = arr.splice(idx, 1);
          arr.splice(targetIdx, 0, moved);
          return { ...c, presetId: "custom", [group]: arr };
        });
      }
      return;
    }

    const hideRowBtn = target.closest(".diy-mini-btn[data-toggle-row-hide]");
    if (hideRowBtn) {
      const partId = hideRowBtn.getAttribute("data-toggle-row-hide");
      if (partId && partId !== "name") {
        pushDraftChange((c) => {
          const exists = c.rowHidden.includes(partId);
          return {
            ...c,
            presetId: "custom",
            rowHidden: exists ? c.rowHidden.filter((x) => x !== partId) : [...c.rowHidden, partId]
          };
        });
      }
      return;
    }

    if (target.closest("#diy-reset-draft-btn") || target.closest("[data-action='reset-all']")) {
      pushDraftChange(DEFAULT_DIY_CONFIG);
      showToast("草稿已恢复原厂排版与全部栏目");
      return;
    }

    if (target.closest("#diy-undo-btn")) { undoDraft(); return; }
    if (target.closest("#diy-redo-btn")) { redoDraft(); return; }

    if (target.closest("#diy-share-btn")) { openShareModal(); return; }
    if (target.closest("#diy-share-close")) { closeShareModal(); return; }
    if (target.closest("#diy-share-copy")) { copyShareCode(); return; }
    if (target.closest("#diy-share-apply")) { applyShareCodeFromTextarea(); return; }

    if (target.closest("#diy-sync-btn")) { syncDraftToLive({ openAfter: false }); return; }
    if (target.closest("#diy-sync-open-btn")) { syncDraftToLive({ openAfter: true }); return; }
    if (target.closest("#diy-close-btn")) { requestExit(); return; }
  });

  // 页面下拉切换
  root.querySelector("#diy-page-select")?.addEventListener("change", (e) => {
    const sel = e.target;
    if (!(sel instanceof HTMLSelectElement)) return;
    const target = resolveFallbackPage(draftConfig, sel.value);
    state.activeQuickPage = target;
    activeBridge?.openMcdPage?.(target);
    ensureMcdMountedInStage();
  });

  // 滑块与自定义 CSS
  function previousEdit(before) {
    const layout = layoutOf(draftStore);
    layout.profiles[slot]=before;
    return {layout,slot};
  }
  let cssBefore;
  root.addEventListener("focusin", e => {
    if (e.target.id === "diy-custom-css-input") cssBefore = structuredClone(draftConfig);
  });
  const commitCss = e => {
    if (e.target.id !== "diy-custom-css-input" || !cssBefore) return;
    if (cssBefore.customCss !== draftConfig.customCss) {
      state.historyPast.push(previousEdit(cssBefore));
      if (state.historyPast.length > 40) state.historyPast.shift();
      state.historyFuture = [];
      updateSandboxHeader();
    }
    cssBefore = null;
  };
  root.addEventListener("change", commitCss);
  root.addEventListener("blur", commitCss, true);
  let rangeSnapshotBeforeSlide = null;
  root.addEventListener("pointerdown", (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.hasAttribute("data-cfg-range")) {
      rangeSnapshotBeforeSlide = normalizeDiyConfig(draftConfig);
    }
  });

  root.addEventListener("input", (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.hasAttribute("data-cfg-range")) {
      const key = t.getAttribute("data-cfg-range");
      const val = Number(t.value);
      if (key && Number.isFinite(val)) {
        draftConfig = normalizeDiyConfig({ ...draftConfig, presetId: "custom", [key]: val });
        queueEdit();
        const field = t.closest(".diy-field");
        const valSpan = field?.querySelector(".diy-val");
        if (valSpan) {
          if (key === "contentMaxWidth") {
            valSpan.textContent = draftConfig.contentMaxWidth === 0 ? "铺满" : `${draftConfig.contentMaxWidth}px`;
          } else if (key === "lineHeight") {
            valSpan.textContent = (draftConfig.lineHeight / 100).toFixed(2);
          } else if (key === "letterSpacing") {
            valSpan.textContent = `${draftConfig.letterSpacing > 0 ? `+${draftConfig.letterSpacing}` : draftConfig.letterSpacing}`;
          } else if (["titleScale", "metaScale", "borderStrength", "switchScale"].includes(key)) {
            valSpan.textContent = `${draftConfig[key]}%`;
          } else {
            valSpan.textContent = `${draftConfig[key]}px`;
          }
        }
      }
      return;
    }

    if (t instanceof HTMLTextAreaElement && t.id === "diy-custom-css-input") {
      draftConfig = normalizeDiyConfig({ ...draftConfig, presetId: "custom", customCss: t.value });
      if(cssBefore && cssBefore.customCss!==draftConfig.customCss) commitCss(e);
      queueEdit();
    }
  });

  root.addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches?.("[data-cfg-range],#diy-custom-css-input")) flushEdit();
    if (t instanceof HTMLInputElement && t.hasAttribute("data-cfg-range") && rangeSnapshotBeforeSlide) {
      if (JSON.stringify(rangeSnapshotBeforeSlide) !== JSON.stringify(draftConfig)) {
        state.historyPast.push(previousEdit(rangeSnapshotBeforeSlide));
        if (state.historyPast.length > 40) state.historyPast.shift();
        state.historyFuture = [];
        updateSandboxHeader();
      }
      rangeSnapshotBeforeSlide = null;
    }
  });

  // 原生拖拽排序
  root.addEventListener("dragstart", (e) => {
    const item = e.target instanceof Element ? e.target.closest(".diy-order-item[data-order-group]") : null;
    if (!item) return;
    const group = item.getAttribute("data-order-group");
    const id = item.getAttribute("data-order-id");
    if (!group || !id) return;
    state.dragState = { group, id };
    item.classList.add("is-dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", id);
    }
  });

  root.addEventListener("dragover", (e) => {
    if (!state.dragState) return;
    const overItem = e.target instanceof Element ? e.target.closest(".diy-order-item[data-order-group]") : null;
    if (!overItem) return;
    const group = overItem.getAttribute("data-order-group");
    const overId = overItem.getAttribute("data-order-id");
    if (group !== state.dragState.group || !overId || overId === state.dragState.id) return;
    e.preventDefault();
  });

  root.addEventListener("drop", (e) => {
    if (!state.dragState) return;
    const overItem = e.target instanceof Element ? e.target.closest(".diy-order-item[data-order-group]") : null;
    if (!overItem) return;
    const group = overItem.getAttribute("data-order-group");
    const overId = overItem.getAttribute("data-order-id");
    const dragId = state.dragState.id;
    state.dragState = null;

    if (group && overId && dragId && overId !== dragId) {
      e.preventDefault();
      pushDraftChange((c) => {
        const arr = [...(c[group] || [])];
        const fromIdx = arr.indexOf(dragId);
        const toIdx = arr.indexOf(overId);
        if (fromIdx < 0 || toIdx < 0) return c;
        arr.splice(fromIdx, 1);
        arr.splice(toIdx, 0, dragId);
        return { ...c, presetId: "custom", [group]: arr };
      });
    }
  });

  root.addEventListener("dragend", () => {
    state.dragState = null;
    root.querySelectorAll(".diy-order-item.is-dragging").forEach((el) => el.classList.remove("is-dragging"));
  });

  // 舞台内点选拦截与关闭保护
  const stageMount = root.querySelector("#diy-stage-mount");
  stageMount?.addEventListener(
    "click",
    (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;

      if (target.closest('[data-g="close"]')) {
        e.preventDefault();
        e.stopPropagation();
        showToast("预览中已锁定关闭按钮，请点左上角「退出」或右上角「同步并打开」");
        return;
      }

      if (state.interactMode === "inspect") {
        inspectElementInStage(target);
        const isNavClick = Boolean(target.closest(".pa-tabs button, .pa-subnav button"));
        if (!isNavClick) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    },
    true
  );
}

// ============================================================================
// 配置码弹层
// ============================================================================

function openShareModal(error = "") {
  const modal = document.getElementById("diy-share-modal");
  const ta = document.getElementById("diy-share-textarea");
  const fb = document.getElementById("diy-share-feedback");
  if (!modal || !(ta instanceof HTMLTextAreaElement)) return;
  resetImport();
  ta.value = encodeDiyShare(draftStore);
  if (fb) fb.textContent = error;
  modal.hidden = false;
  ta.focus();
  ta.select();
}

function closeShareModal() {
  const modal = document.getElementById("diy-share-modal");
  if (modal) {
    if (modal.contains(document.activeElement)) document.activeElement.blur();
    modal.hidden = true;
  }
}

async function copyShareCode() {
  const ta = document.getElementById("diy-share-textarea");
  const fb = document.getElementById("diy-share-feedback");
  if (!(ta instanceof HTMLTextAreaElement)) return;
  resetImport();
  const code = encodeDiyShare(draftStore);
  ta.value = code;
  try {
    await navigator.clipboard.writeText(code);
    if (fb) fb.textContent = "已复制到剪贴板。";
  } catch {
    ta.select();
    document.execCommand?.("copy");
    if (fb) fb.textContent = "已选中配置码，请按 Ctrl+C / Cmd+C 复制。";
  }
}

function applyShareCodeFromTextarea() {
  const ta = document.getElementById("diy-share-textarea");
  const fb = document.getElementById("diy-share-feedback");
  if (!(ta instanceof HTMLTextAreaElement)) return;
  try {
    const parsed = decodeDiyShare(ta.value);
    const next = parsed.profiles ? parsed : layoutOf(draftStore);
    if (!parsed.profiles) next.profiles[slot] = parsed;
    const changes = layoutChanges(draftStore,next);
    if (!changes.length) { fb.textContent="与当前布局相同，无需导入"; return; }
    if (pendingImport !== ta.value) {
      pendingImport=ta.value;
      renderChanges(fb,changes,"导入值");
      byId("diy-share-apply").textContent="确认应用";
      return;
    }
    remember();
    showLayout(next,slot);
    addSnapshot("导入配置");
    closeShareModal();
    showToast("配置码导入成功，点击「同步」即可保存");
  } catch (err) {
    if (fb) fb.textContent = err?.message || "配置码格式有误";
  }
}

// ============================================================================
// #mcd-root 挂载进沙盒舞台 / 还原回 document.body
// ============================================================================

function ensureMcdMountedInStage() {
  const stageMount = document.getElementById("diy-stage-mount");
  if (!stageMount) return;

  if (!byId(activeBridge.rootId)) {
    const target = resolveFallbackPage(draftConfig, state.activeQuickPage || "organize");
    activeBridge?.openMcdPage?.(target);
  }
  const mcdRoot = byId(activeBridge.rootId);
  if (!mcdRoot) return;

  if (mcdRoot.parentElement !== stageMount) {
    stageMount.appendChild(mcdRoot);
  }
  mcdRoot.classList.add("diy-in-stage");
  mcdRoot.hidden = false;
}

function restoreMcdToBody({ keepOpen = false } = {}) {
  const mcdRoot = byId(activeBridge.rootId);
  if (!mcdRoot) return;
  mcdRoot.classList.remove("diy-in-stage");
  if (mcdRoot.parentElement !== document.body) {
    document.body.appendChild(mcdRoot);
  }
  if (keepOpen) {
    mcdRoot.hidden = false;
    const syncedCfg = getSyncedConfigSafe();
    const safeTarget = resolveFallbackPage(syncedCfg, mcdRoot.dataset?.paPageKey || state.activeQuickPage || "organize");
    activeBridge?.openMcdPage?.(safeTarget);
  } else {
    mcdRoot.querySelector('[data-g="close"]')?.click?.();
    mcdRoot.hidden = true;
  }
}

// ============================================================================
// 对外接口（由伴生扩展入口 index.js 按需调用）
// ============================================================================

export function isSandboxOpen() {
  return state.sandboxOpen;
}

export function getDraftConfig() {
  return structuredClone(draftConfig);
}

export function resetDraftConfig() {
  if (!activeBridge) return;
  draftStore=activeBridge.getStore();
  slot="common";
  state.historyPast=[];
  state.historyFuture=[];
  draftConfig = normalizeDiyConfig(DEFAULT_DIY_CONFIG);
  saveDraftToStorage();
  if (state.sandboxOpen) {
    applyStageCss();
    ensureStageShowingVisiblePage();
    renderWorkbench();
    updateSandboxHeader();
  }
}

export function openSandbox(bridge, { tab = null, recover = false } = {}) {
  if (state.sandboxOpen) return true;
  if (bridge) activeBridge = bridge;
  const conn = activeBridge?.getConnectionInfo?.();
  if (!conn?.connected) {
    activeBridge?.showHostToast?.("未检测到麦当劳本体，请先加载或启用「麦当劳」扩展");
    return false;
  }

  const live=activeBridge.getStore();
  if (draftStored) draftStore = readDraft(live);
  draftStore.favorites=live.favorites;
  draftStore.ttMode=live.ttMode;
  draftStore.activeFavoriteId=live.activeFavoriteId;
  state.historyPast=[];
  state.historyFuture=[];
  slot = draftStore.useDeviceProfiles ? deviceFor(innerWidth) : "common";
  draftConfig = structuredClone(draftStore.profiles[slot] || draftStore.profiles.common);
  const overlay = ensureSandboxDom();
  state.sandboxOpen = true;
  updateCompare();
  state.inspectedZone = null;
  state.inspectedEl = null;
  state.inspectedLineage = [];
  state.activeHandleHud = "";
  if (tab && ["presets", "modules", "shell", "list", "type","beauty"].includes(tab)) {
    state.activeTab = tab;
  }

  const width = window.innerWidth;
  state.inspectorOpen = width >= 720;
  state.stageMode = width < 720 ? "fluid" : width < 1024 ? "tablet" : width < 1280 ? "landscape" : "desktop";
  byId("diy-viewport-seg").value = state.stageMode;
  overlay.dataset.height = "half";
  overlay.setAttribute("data-inspector", state.inspectorOpen ? "open" : "closed");
  overlay.hidden = false;
  startSession(overlay);

  const targetPage = resolveFallbackPage(draftConfig, state.activeQuickPage || "organize");
  state.activeQuickPage = targetPage;
  activeBridge?.openMcdPage?.(targetPage);
  ensureMcdMountedInStage();
  guardStage();
  syncQuickPageSelect();

  // 在首次绘制前完成宿主定位，避免全屏面板闪现。
  updateStageFrameDimensions();
  applyStageCss();
  syncWbTabButtons();
  renderWorkbench();
  renderInspectFloat();
  renderContextBar();
  syncSelectBox();
  updateSandboxHeader();
  if (recover) openProfiles(true);
  return true;
}

export function closeSandbox({ keepMcdOpen = false } = {}) {
  const overlay = document.getElementById("diy-sandbox");
  flushEdit();
  cancelAnimationFrame(previewFrame);
  previewFrame=0;
  cancelAnimationFrame(selectBoxFrame);
  selectBoxFrame=0;
  comparing=false;
  clearTimeout(lintTimer);
  clearMarks();
  state.sandboxOpen = false;
  endSession();
  if (overlay) overlay.hidden = true;

  restoreMcdToBody({ keepOpen: keepMcdOpen });
  activeBridge?.onClose?.({ keepMcdOpen });
}

// 额外工具只在第一次打开时创建。移动同一组控件，避免横竖屏切换丢失状态。
const byId = id => document.getElementById(id);
let pendingImport = null;
function resetImport() {
  byId("diy-share-feedback").classList.remove("diy-diff");
  pendingImport = null;
  byId("diy-share-feedback").textContent = "";
  byId("diy-share-apply").textContent = "解析 / 导入";
}
function installControls(root) {
  const bar = root.querySelector(".diy-topbar");
  bar.insertAdjacentHTML("afterend", '<button id="diy-save-error" hidden>未同步（保存失败） · 备份草稿</button>');
  byId("diy-toggle-panel-btn").insertAdjacentHTML("beforebegin", '<button class="diy-btn" id="diy-tools-btn" aria-label="工具">⋯</button>');
  byId("diy-sync-open-btn").innerHTML = '<span>同步并打开</span>';
  byId("diy-sync-open-btn").setAttribute("aria-label", "同步并打开");
  byId("diy-close-btn").setAttribute("aria-label", "退出沙盒");
  byId("diy-wb-tabs").insertAdjacentHTML("beforebegin", `
    <div id="diy-heights"><button data-height="full">全屏参数</button><button data-height="half">半屏</button><button data-height="preview">全屏预览</button></div>`);
  root.insertAdjacentHTML("beforeend", `
    <div class="diy-share-modal" id="diy-tools" hidden>
      <div class="diy-share-dialog" role="dialog" aria-label="工具">
        <div class="diy-sec-head">排版工具<button class="diy-btn" id="diy-tools-close">关闭</button></div>
        <div id="diy-tool-list"></div>
      </div>
    </div>
    <div class="diy-share-modal" id="diy-css-modal" hidden>
      <div class="diy-share-dialog" role="dialog" aria-label="全屏编辑 CSS">
        <div class="diy-sec-head">附加 CSS<button class="diy-btn" id="diy-css-cancel">取消</button>
          <button class="diy-btn diy-btn-primary" id="diy-css-done">应用并收起键盘</button></div>
        <div id="diy-snippets">
          <button data-snippet="#mcd-root .pa-row {  }">.pa-row</button>
          <button data-snippet="var(--pa-tint)">--pa-tint</button>
          <button data-snippet="var(--pa-thread)">--pa-thread</button>
          <button id="diy-clear-css">清空</button>
        </div>
        <textarea class="diy-textarea" id="diy-full-css" aria-label="CSS" maxlength="8000" spellcheck="false"></textarea>
      </div>
    </div>`);
  byId("diy-share-copy").insertAdjacentHTML("afterend", '<button class="diy-btn" id="diy-download">下载 JSON</button>');
  byId("diy-download").parentElement.style.flexWrap = "wrap";
  byId("diy-share-textarea").oninput = resetImport;
  // 点击按钮前避免工作台因输入框提前失焦而移位。
  root.addEventListener("mousedown", e => {
    if (e.target.closest("#diy-expand-css,#diy-css-done,#diy-snippets")) e.preventDefault();
  });
  byId("diy-download").onclick = () => {
    const file = new Blob([JSON.stringify({ type: "mcdonalds-diy-config", version: 2, config: {schemaVersion:2,...layoutOf(draftStore)} }, null, 2)], {type:"application/json"});
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "mcdonalds-diy.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };
  installProfiles(root,bar);
  const tools = byId("diy-tools");
  const drawer = byId("diy-tool-list");
  byId("diy-profiles-btn").insertAdjacentHTML("afterend",'<button id="diy-compare" type="button" class="diy-btn" aria-pressed="false">对比原版</button>');
  byId("diy-compare").onclick=()=>{
    comparing=!comparing;
    updateCompare();
    applyStageCss();
    syncSelectBox();
  };
  const movable = ["compare","profiles-btn","viewport-seg","safe-label","page-select","share-btn","sync-btn","reset-draft-btn"].map(id => {
    const control = byId("diy-" + id);
    const anchor = document.createComment(id);
    control.before(anchor);
    return {control, anchor};
  });
  root.arrangeTools = () => {
    const narrow = innerWidth < 720;
    if (!narrow && !tools.hidden) tools.hidden = true;
    for (const {control,anchor} of movable) {
      if (narrow && control.parentElement !== drawer) drawer.append(control);
      if (!narrow && control.parentElement === drawer) anchor.after(control);
    }
  };
  byId("diy-tools-btn").onclick = () => tools.hidden = false;
  byId("diy-tools-close").onclick = () => tools.hidden = true;
  byId("diy-save-error").onclick = () => openShareModal(saveFailure);
  tools.addEventListener("click", e => {
    if (e.target === tools || e.target.closest("button")) tools.hidden = true;
  });
  byId("diy-viewport-seg").onchange = e => {
    state.stageMode = e.target.value;
    const vp=STAGE_VIEWPORTS.find(v=>v.id===state.stageMode);
    const device=deviceFor(vp.width || innerWidth);
    if (draftStore.useDeviceProfiles && device!==slot) {
      const mode=state.stageMode;
      showLayout(layoutOf(draftStore),device);
      state.stageMode=mode;
      e.target.value=mode;
    }
    updateStageFrameDimensions();
    applyStageCss();
  };
  byId("diy-safe").onchange = applyStageCss;
  byId("diy-heights").onclick = e => {
    const height = e.target.dataset.height;
    if (!height) return;
    state.inspectorOpen = height !== "preview";
    root.dataset.inspector = state.inspectorOpen ? "open" : "closed";
    root.dataset.height = height;
    renderContextBar();
    requestAnimationFrame(() => {
      updateStageFrameDimensions();
      if (state.stageMode === "fluid") applyStageCss();
      syncSelectBox();
    });
  };
  const editor = byId("diy-full-css");
  byId("diy-css-cancel").onclick = () => {
    editor.blur();
    byId("diy-css-modal").hidden = true;
  };
  byId("diy-css-done").onclick = () => {
    byId("diy-css-cancel").click();
    if (editor.value !== draftConfig.customCss)
      pushDraftChange(c => ({...c, presetId:"custom", customCss:editor.value}));
  };
  byId("diy-snippets").onclick = e => {
    if (e.target.id === "diy-clear-css") editor.value = "";
    const part = e.target.dataset.snippet;
    if (part && editor.value.length - (editor.selectionEnd - editor.selectionStart) + part.length <= editor.maxLength)
      editor.setRangeText(part, editor.selectionStart, editor.selectionEnd, "end");
    editor.focus();
  };
  root.addEventListener("click", e => {
    if (e.target.id === "diy-expand-css") {
      editor.value = draftConfig.customCss;
      byId("diy-css-modal").hidden = false;
      editor.focus();
    }
  });
}

let session, stageGuard, focusFrame;
function startSession(root) {
  endSession();
  session = new AbortController();
  const opts = { signal:session.signal };
  window.addEventListener("pagehide",flushEdit,opts);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)flushEdit()},opts);
  root.addEventListener("focusout",flushEdit,opts);
  window.addEventListener("keydown",onSandboxKeyDown,{...opts,capture:true});
  let measureFrame=0, previousFocus, lastHeight, lastKb=false;
  const enqueueMeasure=()=>{
    if(!measureFrame)measureFrame=requestAnimationFrame(()=>{measureFrame=0;measure()});
  };
  session.signal.addEventListener("abort",()=>cancelAnimationFrame(measureFrame));
  const probe = document.createElement("div");
  probe.id = "diy-safe-probe";
  probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  root.append(probe);
  function measure() {
    root.arrangeTools();
    if (state.inspectedZone) renderContextBar();
    const vv = window.visualViewport;
    const h = Math.round(vv?.height || innerHeight);
    const y = Math.max(0, Math.round(vv?.offsetTop || 0));
    const bottom = Math.max(0, innerHeight - h - y);
    const css = getComputedStyle(probe);
    const t = parseFloat(css.paddingTop), b = parseFloat(css.paddingBottom);
    const gap = Math.max(0, screen.height - innerHeight);
    const sat = gap >= t - 2 || y ? 0 : t;
    const sab = bottom || (t && gap >= t + b - 2) ? 0 : b;
    for (const [k,v] of Object.entries({vvh:h, "vv-top":y, "vv-bottom":bottom, sat, sab}))
      root.style.setProperty("--ds-" + k, v + "px");
    const el = document.activeElement;
    const editing = root.contains(el) && el?.matches('textarea,input:not([type]),input[type=text],input[type=search],input[type=number]');
    const kb = innerHeight - h > 100 || (editing && (innerWidth < 720 || matchMedia("(pointer: coarse)").matches));
    const status=kb?"open":"closed";
    const editingArea=el?.closest("#mcd-root,#pa-root")?"stage":"diy";
    if(root.dataset.kb!==status)root.dataset.kb=status;
    if(root.dataset.editing!==editingArea)root.dataset.editing=editingArea;
    if(el!==previousFocus || kb!==lastKb || h!==lastHeight){
      lastHeight=h;
      previousFocus=el;
      lastKb=kb;
      cancelAnimationFrame(focusFrame);
      if(kb && editing)focusFrame=requestAnimationFrame(()=>{
        if(el===document.activeElement)el?.scrollIntoView({block:"center",behavior:"instant"});
      });
    }
    scheduleSyncSelectBox();
  }
  window.visualViewport?.addEventListener("resize", enqueueMeasure, opts);
  window.visualViewport?.addEventListener("scroll", enqueueMeasure, opts);
  window.addEventListener("resize", enqueueMeasure, opts);
  root.addEventListener("focusin", enqueueMeasure, opts);
  root.addEventListener("focusout", enqueueMeasure, opts);
  measure();
}
function guardStage() {
  const host = byId(activeBridge.rootId);
  if (!host) return;
  // 若另一个扩展也在强制移动或隐藏同一面板，避免两边无限争夺节点。
  let recoveries=0, since=performance.now();
  stageGuard = new MutationObserver(() => {
    if(!state.sandboxOpen)return;
    scheduleLint();
    scheduleSyncSelectBox();
    if(!host.hidden && host.parentNode===byId("diy-stage-mount"))return;
    const now=performance.now();
    if(now-since>1000){since=now;recoveries=0}
    if(++recoveries>3){
      closeSandbox();
      activeBridge.showHostToast("宿主面板反复被隐藏或移走，已停止预览，请检查其他界面扩展");
      return;
    }
    ensureMcdMountedInStage();
  });
  host.addEventListener("scroll",()=>{
    if(byId("diy-lint-output"))scheduleLint();
    if(state.inspectedZone && state.interactMode==="inspect")scheduleSyncSelectBox();
  },{capture:true,passive:true,signal:session.signal});
  stageGuard.observe(host, {attributes:true,attributeFilter:["hidden","data-pa-page-key"]});
  stageGuard.observe(byId("diy-stage-mount"), {childList:true});
}
function endSession() {
  session?.abort();
  stageGuard?.disconnect();
  mediaCache = null;
  cancelAnimationFrame(focusFrame);
  byId("diy-safe-probe")?.remove();
  for (const modal of document.querySelectorAll("#diy-sandbox .diy-share-modal")) modal.hidden = true;
}
function requestExit() {
  flushEdit();
  if (saving) return showToast("正在保存");
  if (!isDraftSynced() && !confirm(draftStored ? "草稿已自动暂存，确定退出沙盒吗？" : "草稿未保存，建议先备份。确定退出吗？")) return;
  closeSandbox();
}
function onSandboxKeyDown(e) {
  if (!state.sandboxOpen || e.isComposing) return;
  const el = document.activeElement;
  const input = el?.matches("input,textarea,select") || el?.isContentEditable;
  const modal = document.querySelector("#diy-sandbox .diy-share-modal:not([hidden])");
  const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.key !== "Escape") {
    if (!input && !modal && (e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (!["z","y","s"].includes(key)) return;
      stop();
      if (key === "s") syncDraftToLive();
      else if (key === "y" || e.shiftKey) redoDraft();
      else undoDraft();
    }
    return;
  }
  if (modal) {
    stop();
    el?.blur();
    modal.hidden = true;
    return;
  }
  const host = byId(activeBridge.rootId);
  if (state.interactMode === "play" && host) {
    if (host.querySelector(".pa-sheet-mask:not(.pa-out)") ||
        (host.contains(el) && (input || el?.matches(".pa-inline-input"))) ||
        [...host.querySelectorAll('.pa-bk-detail:not([hidden]) [data-esc-back],.pa-editpane:not([hidden]) [data-ep="x"],[data-esc-del]')].some(x=>x.offsetParent)) return;
    const row = [...host.querySelectorAll(".pa-findrow")].find(x=>x.offsetParent);
    if (row) {
      stop();
      (row.querySelector(".pa-qx") || row.closest(".pa-page")?.querySelector('[data-tool="search"]'))?.click();
      return;
    }
  }
  stop();
  if (input) el?.blur();
  else if (state.inspectedZone) clearSelection();
  else requestExit();
}

// 只读取本体匹配的媒体规则。按画布宽度重放，退出后随预览样式移除。
let mediaCache;
function stageMedia(width) {
  const sheet = byId(activeBridge.rootId==="pa-root"?"pa-style":"mcd-style")?.sheet;
  if (!sheet) return "";
  const touch = state.stageMode === "fluid" ? matchMedia("(pointer: coarse)").matches : state.stageMode !== "desktop";
  if (width === innerWidth && touch === matchMedia("(pointer: coarse)").matches) return "";
  if(mediaCache?.sheet===sheet && mediaCache.width===width && mediaCache.touch===touch)return mediaCache.css;
  const matches = query => query.split(",").some(part => {
    const widthTest = part.match(/\((min|max)-width:\s*(\d+)px\)/);
    if (widthTest) return widthTest[1] === "min" ? width >= +widthTest[2] : width <= +widthTest[2];
    if (part.includes("hover: hover")) return !touch;
    if (part.includes("pointer:")) return part.includes(touch ? "coarse" : "fine");
    return false;
  });
  const active = [...sheet.cssRules].filter(r => r.type === CSSRule.MEDIA_RULE && matches(r.conditionText));
  const key = active.map(r=>r.conditionText).join("|");
  if (mediaCache?.sheet === sheet && mediaCache.key === key) return mediaCache.css;
  const rules = [];
  for (const media of active) {
    for (const rule of media.cssRules) {
      if (!rule.selectorText?.includes("#"+activeBridge.rootId)) continue;
      rules.push(rule.selectorText.replaceAll("#"+activeBridge.rootId, "#mcd-root:where(.diy-in-stage)") + "{" + rule.style.cssText + "}");
    }
  }
  const css = rules.join("\n");
  mediaCache = {key, sheet, css, width, touch};
  return css;
}

const controlsCss = `
#diy-history {width:100%;max-width:none;height:36px}
#diy-warning {background:#fff1ce;color:#854300;border:0;padding:6px}
#diy-sandbox .beauty-row {display:flex;align-items:center;gap:6px;margin-block:9px;font-size:13px}
#diy-sandbox .beauty-row>span {flex:1;min-width:78px}
#diy-sandbox .beauty-box :is(input:not([type=range]),select) {max-width:100%;min-width:0;box-sizing:border-box;border:1px solid var(--ds-line);border-radius:8px;background:var(--ds-surface,#fff);color:var(--ds-ink);font:inherit;min-height:34px;padding:4px}
#diy-sandbox .beauty-row :is(input:not([type=range]),select){width:46%}
#diy-sandbox .beauty-row .beauty-num {display:flex;align-items:center;gap:6px;width:54%;min-width:0}
#diy-sandbox .beauty-row .beauty-num input[type=range] {flex:1;min-width:0;height:6px;accent-color:var(--ds-ink);cursor:pointer;margin:0}
#diy-sandbox .beauty-row .beauty-num b {min-width:36px;text-align:right;font-size:12px;font-variant-numeric:tabular-nums}
#diy-sandbox .beauty-row .beauty-num b.is-inherit {color:var(--ds-ink-3);font-weight:500}
#diy-sandbox .beauty-row input[type=checkbox]{width:24px}
#diy-sandbox .beauty-row input[type=color]{width:58px}
#diy-sandbox .beauty-box .diy-btn{min-height:32px}
#diy-sandbox .beauty-buttons {display:flex;gap:4px;flex-wrap:wrap;margin:8px 0}
#diy-sandbox .beauty-buttons [aria-pressed=true],#diy-sandbox #diy-compare[aria-pressed=true]{background:var(--ds-ink);color:white}
#diy-sandbox .beauty-box select {width:100%}
#diy-sandbox #diy-lint-output {font-size:13px;white-space:pre-line;line-height:1.8}
#diy-sandbox .diy-diff {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));overflow:auto;max-height:32vh;color:var(--ds-ink);white-space:pre-wrap;overflow-wrap:anywhere;font-weight:400;gap:3px}
.diy-diff:empty {display:none!important}
.diy-diff>div {padding:6px}
.diy-diff .diff-title {grid-column:1/-1;font-weight:600}
.diy-diff .diff-before {background:#efece6}
.diy-diff .diff-after {background:#e0eddf;color:#244630}
#diy-sandbox #diy-profiles-btn {white-space:nowrap}
@media(min-width:720px) and (max-width:1150px){#diy-sandbox .diy-title-wrap {display:none}}
#diy-sandbox {
  top:var(--ds-vv-top,0px);bottom:auto;height:var(--ds-vvh,100dvh);box-sizing:border-box;
  padding-inline:env(safe-area-inset-left,0px) env(safe-area-inset-right,0px);
}
#diy-sandbox .diy-topbar {
  padding-top:var(--ds-sat,0px);height:calc(48px + var(--ds-sat,0px));
}
#diy-sandbox .diy-wb-scroll {padding-bottom:calc(24px + var(--ds-sab,0px) + var(--ds-vv-bottom,0px))}
#diy-sandbox .diy-share-modal {
  padding:calc(8px + var(--ds-sat,0px)) max(8px,env(safe-area-inset-right)) calc(8px + var(--ds-sab,0px)) max(8px,env(safe-area-inset-left));
  z-index:90;
}
#diy-sandbox .diy-share-dialog {max-height:100%;overflow:auto;overscroll-behavior:contain}
#diy-sandbox .diy-share-dialog > * {flex-shrink:0}
#diy-share-feedback {white-space:pre-wrap;overflow-wrap:anywhere;max-height:20vh;overflow:auto}
#diy-save-error {color:#922913;background:#fff0dc;border:0;padding:5px}
#diy-css-modal .diy-share-dialog {width:100%;height:100%;padding:10px}
#diy-css-modal #diy-full-css {min-height:44px;flex:1;resize:none}
#diy-heights,#diy-tools-btn {display:none}
#diy-heights button,#diy-snippets button {
  border:0;border-radius:6px;color:var(--ds-ink);background:var(--ds-surface-2);
  min-height:36px;padding:0 6px;font-size:12px;cursor:pointer
}
#diy-safe-label {white-space:nowrap;font-size:12px;display:flex;align-items:center}
#diy-sandbox #diy-device-frame {contain:layout paint;border:0}
#diy-device-frame::before,#diy-device-frame::after {
  content:"";position:absolute;z-index:2147483646;pointer-events:none;inset-inline:0;
  background:rgba(74,73,72,.12)
}
#diy-device-frame::before {top:0;height:var(--mock-top,0)}
#diy-device-frame::after {bottom:0;height:var(--mock-bottom,0);background:linear-gradient(#5558,#5558) center 75% / 34% 4px no-repeat}
#diy-sandbox .diy-toast {top:calc(5px + var(--ds-sat));pointer-events:none}
#diy-sandbox #diy-interact-seg {display:flex!important}
#diy-sandbox #diy-undo-btn,#diy-sandbox #diy-redo-btn {display:inline-flex!important}
#diy-tool-list {display:grid;gap:8px}
#diy-tool-list > * {display:flex!important;max-width:none;width:100%;height:40px;justify-content:center}
#diy-tool-list button[aria-label]::after {content:attr(aria-label)}
#diy-sandbox #diy-tools {align-items:flex-end}
#diy-tools .diy-share-dialog {padding-bottom:24px}
@media(max-width:1120px){
  #diy-sandbox .diy-meta-line {display:none}
  #diy-sandbox .diy-topbar {gap:4px;padding-inline:6px}
  #diy-sandbox .diy-topbar > div {gap:3px}
}
@media(min-width:720px) and (max-width:1023px){
  #diy-sandbox .diy-topbar {display:grid;grid-template-columns:1fr auto;height:calc(88px + var(--ds-sat))}
  #diy-sandbox .diy-topbar-center {grid-row:2;grid-column:1/-1;gap:12px}
  #diy-sandbox .diy-topbar button {min-width:36px;min-height:36px}
  #diy-sandbox[data-inspector=open] .diy-body {grid-template-columns:minmax(0,1fr) 336px}
}
@media(max-width:719px),(pointer:coarse){
  #diy-sandbox :is(textarea,input:not([type]),input[type=text],input[type=search],input[type=number],select):not(#mcd-root *,#pa-root *) {font-size:16px!important}
  #diy-sandbox #diy-viewport-seg,#diy-sandbox #diy-page-select {font-size:13px!important}
}
@media(max-width:719px){
  #diy-sandbox .diy-topbar {height:calc(44px + var(--ds-sat));padding-inline:3px;gap:1px}
  #diy-sandbox .diy-topbar > div {gap:1px;flex:none}
  #diy-sandbox .diy-topbar button {white-space:nowrap;min-height:36px;min-width:36px;padding:0 3px!important;font-size:12px;justify-content:center}
  #diy-sandbox #diy-interact-seg {padding:0;gap:1px}
  #diy-sandbox #diy-toggle-panel-btn svg {display:none}
  #diy-sandbox #diy-sync-open-btn {white-space:nowrap}
  #diy-sandbox #diy-toggle-panel-btn::after {content:"调排版"}
  #diy-sandbox #diy-tools-btn {display:inline-flex}
  #diy-heights {display:flex;gap:4px;padding:4px}
  #diy-heights button {flex:1}
  #diy-sandbox[data-inspector=open]:is([data-height=full],[data-editing=diy][data-kb=open]) .diy-body {grid-template-rows:0 minmax(0,1fr)!important}
  #diy-sandbox[data-kb=open] #diy-heights {display:none}
  #diy-sandbox .diy-stage-pane {min-height:0;overflow:hidden}
  #diy-sandbox .diy-share-dialog {padding:10px;gap:6px}
  #diy-sandbox .diy-share-dialog button {min-height:36px}
  #diy-sandbox #diy-share-textarea {height:100px;min-height:64px}
}
@media(max-width:379px){
  #diy-sandbox #diy-close-btn span,#diy-sync-open-btn span {display:none}
  #diy-sandbox #diy-toggle-panel-btn::after {content:"排版"}
  #diy-sync-open-btn::after {content:"应用"}
}
`;

const slots={common:"统一",phone:"手机",tablet:"平板",desktop:"电脑"};
const labels={
  presetId:"方案",hiddenModules:"隐藏栏目",hiddenSubtabs:"隐藏子页签",hideHeaderBackup:"隐藏备份",hideTokenBar:"隐藏统计",
  shellMode:"面板形态",windowMaxWidth:"窗口最大宽度",windowRadius:"窗口圆角",navPosition:"导航位置",mobileNavStyle:"手机导航样式",
  sidebarWidth:"侧栏宽度",sidebarCompact:"紧凑侧栏",shellOrder:"面板顺序",toolbarPosition:"工具栏位置",subnavStyle:"页签样式",
  subnavAlign:"页签对齐",headerCompact:"紧凑顶栏",headerAlign:"标题对齐",navOrder:"栏目顺序",promotedTools:"常用工具",
  rowHeight:"条目高度",rowGap:"条目间距",rowPaddingX:"条目内边距",rowOrder:"行内部件顺序",rowHidden:"隐藏部件",
  entryNameWrap:"名称换行",badgePosition:"标记位置",groupStyle:"分组样式",groupGap:"组间距",groupRadius:"分组圆角",
  groupIndent:"分组缩进",listColumns:"列表列数",contentMaxWidth:"正文最大宽度",pagePaddingX:"页面内边距",
  fontFamily:"字体",baseFontSize:"基础字号",titleScale:"标题比例",metaScale:"辅助文字比例",lineHeight:"行高",
  letterSpacing:"字间距",entryFontWeight:"条目字重",groupFontWeight:"分组字重",editorFontFamily:"编辑器字体",
  radiusScale:"圆角",borderStrength:"边框强度",switchScale:"开关比例",cardGap:"卡片间距",customCss:"附加 CSS"
};
const values = new Map([...NAV_ITEMS,...MODULE_DEFS.flatMap(m=>m.subtabs),...ROW_PARTS,...SHELL_BLOCKS,...DIY_PRESETS]
  .map(x=>[x.id,x.label||x.name]));
function pretty(v) {
  if (Array.isArray(v)) return v.map(k=>values.get(k)||k).join("、")||"无";
  if (typeof v==="boolean") return v?"开启":"关闭";
  if (v==="") return "无";
  return values.get(v) || ({custom:"自定义",auto:"自动",left:"左侧",right:"右侧",bottom:"底部",fullscreen:"全屏",window:"窗口"})[v] || String(v);
}
function layoutChanges(from,to) {
  const rows=[];
  if (from.useDeviceProfiles!==to.useDeviceProfiles)
    rows.push(["设备独立布局",pretty(from.useDeviceProfiles),pretty(to.useDeviceProfiles),"修改"]);
  for (const [id,label] of Object.entries(slots)) {
    const a=from.profiles[id],b=to.profiles[id];
    if (!a && !b) continue;
    if (!a || !b) rows.push([label+"布局",a?"独立":"跟随统一",b?"独立":"跟随统一",b?"新增":"恢复默认"]);
    const left=a||from.profiles.common,right=b||to.profiles.common;
    for(const k of new Set([...Object.keys(left.beauty),...Object.keys(right.beauty)])){
      const x=left.beauty[k],y=right.beauty[k];
      const fmt=v=>v==null?"继承":groups[v]||navModes[v]||pretty(v);
      if(x!==y)rows.push([label+" · "+BEAUTY[k][0],fmt(x),fmt(y),y==null?"恢复默认":x==null?"新增":"修改"]);
    }
    for (const key of Object.keys(DEFAULT_DIY_CONFIG)) {
      if(key==="beauty")continue;
      const prev=(a||from.profiles.common)[key], next=(b||to.profiles.common)[key];
      const def=JSON.stringify(DEFAULT_DIY_CONFIG[key]);
      if (JSON.stringify(prev)===JSON.stringify(next)) continue;
      const tag=JSON.stringify(next)===def?"恢复默认":JSON.stringify(prev)===def?"新增":"修改";
      rows.push([label+" · "+labels[key],pretty(prev),pretty(next),tag]);
    }
  }
  return rows;
}
function renderChanges(box,rows,target) {
  box.replaceChildren();
  const line=(txt,kind)=>{
    const item=document.createElement("div");
    item.className=kind;
    item.textContent=txt;
    box.append(item);
  };
  box.classList.add("diy-diff");
  line(rows.length?"共 "+rows.length+" 项差异":"布局相同","diff-title");
  if(!rows.length)return;
  line("当前值","diff-before");line(target,"diff-after");
  for(const [label,a,b,tag] of rows) {
    line(label+" · "+tag,"diff-title");
    line(a,"diff-before");line(b,"diff-after");
  }
}
function addSnapshot(label) {
  const list=draftStore.historySnapshots;
  const config=layoutOf(draftStore);
  const rows=layoutChanges(list[0]?.config || DEFAULT_DIY_STORE_V2,config);
  const createdAt=Date.now();
  const summary=rows.length ? rows.length+" 项变化 · "+rows.slice(0,2).map(r=>r[0]).join("、") : "布局未变化";
  list.unshift({id:createdAt+"-"+Math.random().toString(36).slice(2),createdAt,label,summary,config});
  list.splice(20);
  return saveDraftToStorage();
}
function updateProfileControls() {
  const btn=byId("diy-profiles-btn");
  btn.textContent=slots[slot]+" · 历史";
  byId("diy-independent").checked=draftStore.useDeviceProfiles;
  byId("diy-slot").disabled=!draftStore.useDeviceProfiles;
  byId("diy-slot").value=slot==="common"?deviceFor(innerWidth):slot;
  const info=recoveryInfo(false);
  const warn=byId("diy-warning");
  warn.textContent=[info.warning,activeBridge.getWarning()].filter(Boolean).join(" · ");
  warn.hidden=!warn.textContent;
}
function openProfiles(recover=false) {
  byId("diy-profiles").hidden=false;
  updateProfileControls();
  const selector=byId("diy-history");
  selector.replaceChildren();
  const backup=recoveryInfo().backup;
  if(backup) selector.add(new Option("异常恢复 · 查看可用备份","backup"));
  for (const s of draftStore.historySnapshots)
    selector.add(new Option(new Date(s.createdAt).toLocaleString("zh-CN")+" · "+s.label,s.id));
  if(!recover && draftStore.historySnapshots.length) selector.value=draftStore.historySnapshots[0].id;
  const preview=()=>{
    const snap=draftStore.historySnapshots.find(s=>s.id===selector.value);
    const layout=selector.value==="backup" && backup ? layoutOf(backup) : snap?.config;
    byId("diy-history-summary").textContent=snap?.summary || (layout?"备份仅恢复到草稿，确认后再同步":"还没有历史版本");
    const rows=layout?layoutChanges(draftStore,layout):[];
    renderChanges(byId("diy-history-diff"),rows,"历史值");
    const restore=byId("diy-rollback");
    restore.disabled=!rows.length;
    restore.onclick=()=>{
      if(!layout)return;
      addSnapshot("回滚前");
      remember();
      showLayout(layout,slot);
      byId("diy-profiles").hidden=true;
      showToast("已恢复到草稿，可撤销或同步");
    };
  };
  selector.onchange=preview;
  preview();
}
function installProfiles(root,bar) {
  byId("diy-undo-btn").insertAdjacentHTML("beforebegin",'<button type="button" id="diy-profiles-btn" class="diy-btn" title="设备布局与历史版本"></button>');
  bar.insertAdjacentHTML("afterend",'<button id="diy-warning" hidden></button>');
  root.insertAdjacentHTML("beforeend",`
    <div class="diy-share-modal" id="diy-profiles" hidden>
      <section class="diy-share-dialog" role="dialog" aria-label="设备布局与历史版本">
        <div class="diy-sec-head"><b>设备布局与历史</b><button class="diy-btn" id="diy-profiles-close">完成</button></div>
        <label><input id="diy-independent" type="checkbox"> 分设备独立布局</label>
        <div class="diy-sec-sub">关闭时使用全端统一方案，保留各端草稿。</div>
        <label>当前编辑端 <select class="diy-page-select" id="diy-slot"><option value="phone">手机</option><option value="tablet">平板</option><option value="desktop">电脑</option></select></label>
        <div class="diy-sec-head"><b>最近 20 个版本</b><button class="diy-btn" id="diy-snapshot">存为快照</button></div>
        <select class="diy-page-select" id="diy-history" aria-label="选择历史版本"></select>
        <div id="diy-history-summary" class="diy-sec-sub"></div>
        <div id="diy-history-diff"></div>
        <button class="diy-btn diy-btn-primary" id="diy-rollback">回滚到此版本</button>
      </section>
    </div>`);
  byId("diy-profiles-btn").onclick=()=>openProfiles();
  byId("diy-warning").onclick=()=>openProfiles(true);
  byId("diy-profiles-close").onclick=()=>byId("diy-profiles").hidden=true;
  byId("diy-independent").onchange=e=>{
    remember();
    const next=layoutOf(draftStore);
    next.useDeviceProfiles=e.target.checked;
    if(next.useDeviceProfiles)
      for(const k of ["phone","tablet","desktop"]) next.profiles[k] ||= structuredClone(next.profiles.common);
    showLayout(next,deviceFor(innerWidth));
    openProfiles();
  };
  byId("diy-slot").onchange=e=>{
    showLayout(layoutOf(draftStore),e.target.value);
    openProfiles();
  };
  byId("diy-snapshot").onclick=()=>{
    const result=addSnapshot("手动快照 · "+slots[slot]);
    openProfiles();
    showToast(result.ok?"已存入本机历史":"仅保留在内存，建议下载备份");
  };
}

import {themeFields,zoneFields,pageFields,pages,zones,groups,navModes,beautyData,checkContrast} from "./beauty.mjs";
let comparing=false,beautyTab="theme",zone="row",page="organize",lintTimer;
function updateCompare(){
  const button=byId("diy-compare");
  button.textContent=comparing?"恢复草稿":"对比原版";
  button.setAttribute("aria-pressed",String(comparing));
  byId("diy-tools-btn").textContent=comparing?"原版":"⋯";
}
function create(parent,tag,cls="",text=""){
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=text;
  parent.append(node);
  return node;
}
function action(parent,label,run){
  const button=create(parent,"button","diy-btn",label);
  button.type="button";
  button.onclick=run;
  return button;
}
function choices(parent,options,value,title,onChange){
  const select=create(parent,"select");
  select.setAttribute("aria-label",title);
  for(const [k,label] of Object.entries(options))select.add(new Option(label,k));
  select.value=value;
  select.onchange=()=>onChange(select.value);
  return select;
}
function changeBeauty(patch,refresh=true){
  pushDraftChange(c=>({...c,presetId:"custom",beauty:{...c.beauty,...patch}}),{refresh});
}
function renderBeauty(container){
  clearMarks();
  const box=document.createElement("section");
  box.className="diy-sec beauty-box";
  const menu=create(box,"div","beauty-buttons");
  for(const [id,label] of Object.entries({theme:"主题",component:"组件",page:"单页",nav:"导航",lint:"巡检"})){
    const btn=action(menu,label,()=>{
      if(id==="page")page=byId(activeBridge.rootId)?.dataset.paPageKey||"organize";
      beautyTab=id;
      renderWorkbench();
      container.scrollTop=0;
    });
    btn.dataset.beautyTab=id;
    btn.setAttribute("aria-pressed",String(id===beautyTab));
  }
  const b=draftConfig.beauty;
  function field(k){
    const [name,type,max]=BEAUTY[k];
    const row=create(box,"div","beauty-row");
    create(row,"span","",name.split(" · ").at(-1));
    const apply=v=>{
      if(v!==undefined){
        try{beautyData({[k]:v},BEAUTY,true)}
        catch(e){showToast(e.message);input.value=draftConfig.beauty[k]??"";return}
      }
      changeBeauty({[k]:v},false);
      reset.disabled=v==null;
    };
    let input;
    if(typeof type==="object"){
      input=choices(row,{"":"继承",...type},b[k]??"",name,v=>apply(v||undefined));
    }else if(typeof type==="number"){
      const wrap=create(row,"div","beauty-num");
      input=create(wrap,"input");
      input.type="range";
      input.min=type;
      input.max=max;
      input.step=1;
      input.setAttribute("aria-label",name);
      const inherited=Number(draftConfig[k.split(".")[1]]);
      const fallback=Number.isFinite(inherited)?Math.min(max,Math.max(type,Math.round(inherited))):Math.round((type+max)/2);
      input.value=String(b[k]??fallback);
      const badge=create(wrap,"b",b[k]==null?"is-inherit":"",b[k]==null?"继承":String(b[k]));
      let slideBefore=null;
      input.addEventListener("pointerdown",()=>{slideBefore=structuredClone(draftConfig)});
      input.oninput=()=>{
        if(!slideBefore)slideBefore=structuredClone(draftConfig);
        const val=Math.round(Number(input.value));
        draftConfig=normalizeDiyConfig({...draftConfig,presetId:"custom",beauty:{...draftConfig.beauty,[k]:val}});
        badge.textContent=String(val);
        badge.classList.remove("is-inherit");
        reset.disabled=false;
        queueEdit();
      };
      input.onchange=()=>{
        const val=Math.round(Number(input.value));
        badge.textContent=String(val);
        badge.classList.remove("is-inherit");
        if(slideBefore){
          draftConfig=normalizeDiyConfig({...draftConfig,presetId:"custom",beauty:{...draftConfig.beauty,[k]:val}});
          reset.disabled=false;
          flushEdit();
          applyStageCss();
          if(JSON.stringify(slideBefore)!==JSON.stringify(draftConfig)){
            const layout=layoutOf(draftStore);
            layout.profiles[slot]=slideBefore;
            state.historyPast.push({layout,slot});
            if(state.historyPast.length>40)state.historyPast.shift();
            state.historyFuture=[];
          }
          slideBefore=null;
          updateSandboxHeader();
          refreshInspectMetrics();
        }else{
          apply(val);
        }
      };
    }else{
      input=create(row,"input");
      input.type=type==="check"?"checkbox":type==="color"?"color":"text";
      input.setAttribute("aria-label",name);
      if(input.type==="checkbox")input.checked=!!b[k];
      else if(input.type==="color")input.value=b[k]??"#888888";
      else{
        input.value=b[k]??"";
        input.placeholder="继承";
        input.maxLength=type==="image"?131072:24;
      }
      input.onchange=()=>{
        const val=input.type==="checkbox"?input.checked||undefined:input.value.trim()===""?undefined:input.value.trim();
        apply(val);
      };
    }
    input.dataset.beauty=k;
    const reset=action(row,"↺",()=>changeBeauty({[k]:undefined}));
    reset.title="恢复继承 · "+name;
    reset.disabled=b[k]==null;
  }
  if(beautyTab==="theme"){
    create(box,"p","diy-sec-sub","色块可选色，↺ 恢复继承。仅设透明度时采用深灰底色。");
    for(const k in themeFields){
      if(k==="image")create(box,"p","diy-sec-sub","图片使用可信的 HTTP(S) 或位图 data 地址。渐变示例 linear-gradient(135deg, #eef2ff, #fff1eb)");
      field(k);
    }
  }else if(beautyTab==="component"){
    choices(box,zones,zone,"组件类型",v=>{zone=v;renderWorkbench()});
    create(box,"p","diy-sec-sub","应用于所有同类组件。隐藏后可从这里重新显示。");
    for(const k in zoneFields)field(zone+"."+k);
  }else if(beautyTab==="page"){
    choices(box,pages,page,"单页覆盖",v=>{page=v;renderWorkbench()});
    create(box,"p","diy-sec-sub","空白项继承当前布局。限宽填 0 可铺满。");
    for(const k in pageFields)field(page+"."+k);
  }else if(beautyTab==="nav"){
    field("navMode");
    for(const n of NAV_ITEMS)field("nav."+n.id);
  }else{
    create(box,"p","diy-sec-sub","按当前舞台检查。对比度采用纯色估算，背景图片与透明叠色可能影响实际观感。");
    action(box,"重新巡检",lintStage);
    create(box,"div").id="diy-lint-output";
  }
  container.replaceChildren(box);
  scheduleLint();
}
function clearMarks(){byId("diy-lint-marks")?.remove()}
function scheduleLint(){
  clearTimeout(lintTimer);
  if(state.activeTab==="beauty" && state.sandboxOpen)lintTimer=setTimeout(lintStage,200);
}
function lintStage(){
  const root=byId(activeBridge.rootId);
  if(!state.sandboxOpen||!root||state.activeTab!=="beauty")return;
  clearMarks();
  const out=byId("diy-lint-output");
  const vars=getComputedStyle(root);
  const probe=document.createElement("canvas").getContext("2d");
  const colors={};
  for(const k of ["text","dim","tint","card"]){
    probe.fillStyle=vars.getPropertyValue("--pa-"+k).trim();
    probe.fillRect(0,0,1,1);
    colors[k]="#"+Array.from(probe.getImageData(0,0,1,1).data.slice(0,3),x=>x.toString(16).padStart(2,"0")).join("");
  }
  const {issues,fix}=checkContrast(colors);
  const marks=out?create(byId("diy-sandbox"),"div"):null;
  if(marks){
    marks.id="diy-lint-marks";
    marks.style.cssText="position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5";
  }
  const frame=root.getBoundingClientRect(),area=marks?.getBoundingClientRect(),counts=new Map();
  for(const node of root.querySelectorAll(".pa-top,.pa-tabs,.pa-subnav,.pa-row,.pa-top button,.pa-tabs button,.pa-subnav button,.pa-row :is(button,[role=button],input)")){
    const r=node.getBoundingClientRect();
    if(!r.width||!r.height||r.bottom<frame.top||r.top>frame.bottom||r.left>frame.right||r.right<frame.left)continue;
    const css=getComputedStyle(node);
    if(css.visibility==="hidden"||css.opacity==="0")continue;
    const small=node.matches("button,input,[role=button],.pa-row")&&(node.offsetWidth<28||node.offsetHeight<28);
    const overflow=node.scrollWidth>node.clientWidth+2&&!["scroll","auto"].includes(css.overflowX);
    if(!small&&!overflow)continue;
    const id=["top","tabs","subnav","row"].find(k=>node.closest(".pa-"+k));
    const msg=zones[id]+(overflow?"横向溢出":"触控区域小于 28 px");
    counts.set(msg,(counts.get(msg)||0)+1);
    if(marks){

      create(marks,"i").style.cssText="position:absolute;outline:2px solid #e67629;left:"+(r.left-area.left)+"px;top:"+(r.top-area.top)+"px;width:"+r.width+"px;height:"+r.height+"px";
    }
  }
  for(const [msg,n] of counts)issues.push(msg+" × "+n);
  const tab=document.querySelector('[data-beauty-tab="lint"]');
  if(tab)tab.textContent=issues.length?"巡检 · "+issues.length:"巡检";
  if(!out)return;
  out.textContent=issues.join("\n")||"当前可见区域未发现异常";
  if(Object.keys(fix).length&&!comparing)action(out,"修正文字对比度",()=>changeBeauty(fix));
}
function matchingFavorite(store){
  const json=JSON.stringify(layoutOf(store));
  return store.favorites.find(f=>JSON.stringify(f.config)===json)?.id||null;
}
let favoriteId="";
function renderFavorites(container){
  const box=create(container,"section","diy-sec beauty-box");
  container.prepend(box);
  const list=draftStore.favorites;
  create(box,"b","diy-sec-title","我的收藏方案库 · "+list.length+" / 20");
  const name=create(box,"input");
  name.placeholder="新方案名称";
  name.maxLength=32;
  name.id="diy-fav-name";
  const pick=choices(box,{"":"新建收藏",...Object.fromEntries(list.map(f=>[f.id,f.name]))},favoriteId,"我的收藏",v=>{
    favoriteId=v;
    renderWorkbench();
  });
  pick.id="diy-fav-picker";
  const fav=list.find(f=>f.id===favoriteId);
  name.value=fav?.name||"";
  box.insertBefore(pick,name);
  const controls=create(box,"div","beauty-buttons");
  // 软键盘收起会改变按钮坐标，点击完成前保持输入框焦点。
  controls.onpointerdown=e=>{if(document.activeElement===name)e.preventDefault()};
  controls.onmousedown=e=>{if(document.activeElement===name)e.preventDefault()};
  async function save(kind){
    const title=name.value.trim();
    if((kind==="add"||kind==="rename")&&!title)return showToast("请输入方案名称");
    if(kind==="add"&&list.length>=20)return showToast("最多收藏 20 套方案");
    if(["delete","replace"].includes(kind)&&!confirm((kind==="delete"?"删除":"覆盖")+"「"+fav.name+"」？"))return;
    const updatedAt=Date.now();
    const id=kind==="add"?"f"+updatedAt:favoriteId;
    const next=structuredClone(list);
    if(kind==="add")next.push({id,name:title,updatedAt,config:layoutOf(draftStore)});
    else if(kind==="delete")next.splice(list.indexOf(fav),1);
    else Object.assign(next[list.indexOf(fav)],{updatedAt},kind==="rename"?{name:title}:{config:layoutOf(draftStore)});
    const live=activeBridge.getStore();
    const active=matchingFavorite({...live,favorites:next});
    const result=await activeBridge.saveFavorites(next,active);
    if(!result.ok)return showToast(result.error);
    draftStore.favorites=next;
    draftStore.activeFavoriteId=active;
    favoriteId=kind==="delete"?"":id;
    saveDraftToStorage();
    renderWorkbench();
    showToast("收藏库已更新");
  }
  action(controls,"收藏当前",()=>save("add"));
  if(!fav)return;
  action(controls,"应用到草稿",()=>{remember();showLayout(fav.config,slot)});
  action(controls,"改名",()=>save("rename"));
  action(controls,"覆盖",()=>save("replace"));
  action(controls,"删除",()=>save("delete"));
}
