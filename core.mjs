// 麦当劳 DIY 排版沙盒（独立伴生扩展）核心引擎
// 纯逻辑模块：配置归一化、模块/页签显隐规则、预设模板、差异摘要、CSS 编译与分享码编解码

export const DIY_STORAGE_KEY = "mcdonalds:diy:synced:v1";
export const DIY_DRAFT_KEY = "mcdonalds:diy:draft:v1";
export const DIY_ENABLED_KEY = "mcdonalds:diy:enabled:v1";

export const ROW_PARTS = [
  { id: "handle", label: "拖拽把手", selector: ".pa-handle" },
  { id: "check", label: "勾选圆圈", selector: ".pa-check" },
  { id: "name", label: "条目名称", selector: ".pa-namebox" },
  { id: "tk", label: "Token 数", selector: ".pa-tk" },
  { id: "peek", label: "查看按钮", selector: ".pa-peek" },
  { id: "switch", label: "启用开关", selector: ".pa-switch" }
];

export const NAV_ITEMS = [
  { id: "preset", label: "预设", group: "work" },
  { id: "suture", label: "缝合", group: "work" },
  { id: "check", label: "检查", group: "work" },
  { id: "conn", label: "连接", group: "work" },
  { id: "more", label: "更多", group: "phone" },
  { id: "schemes", label: "方案", group: "tool" },
  { id: "clean", label: "清理", group: "tool" },
  { id: "health", label: "体检", group: "tool" },
  { id: "look", label: "设置", group: "tool" }
];

export const MODULE_DEFS = [
  {
    id: "preset",
    label: "预设",
    group: "work",
    desc: "条目整理、世界书与正则联动",
    pages: ["organize", "books", "rx"],
    subtabs: [
      { id: "organize", label: "条目" },
      { id: "books", label: "世界书" },
      { id: "rx", label: "正则" }
    ]
  },
  {
    id: "suture",
    label: "缝合",
    group: "work",
    desc: "跨预设与世界书缝合工作台",
    pages: ["suture"],
    subtabs: []
  },
  {
    id: "check",
    label: "检查",
    group: "work",
    desc: "思维链、变量与回复格式检查",
    pages: ["cot", "vars", "reply"],
    subtabs: [
      { id: "cot", label: "思维链" },
      { id: "vars", label: "变量" },
      { id: "reply", label: "回复" }
    ]
  },
  {
    id: "conn",
    label: "连接",
    group: "work",
    desc: "主 API 站点、余额与副 API",
    pages: ["conn", "aux"],
    subtabs: [
      { id: "conn", label: "主 API" },
      { id: "aux", label: "副 API" }
    ]
  },
  {
    id: "schemes",
    label: "方案",
    group: "tool",
    desc: "预设与模型绑定方案卡",
    pages: ["schemes"],
    subtabs: []
  },
  {
    id: "clean",
    label: "清理",
    group: "tool",
    desc: "本地备份与冗余预设清理",
    pages: ["clean"],
    subtabs: []
  },
  {
    id: "health",
    label: "体检",
    group: "tool",
    desc: "兼容检测与运行卡顿体检",
    pages: ["health"],
    subtabs: []
  },
  {
    id: "look",
    label: "设置",
    group: "tool",
    desc: "入口、配色、背景与字号",
    pages: ["look"],
    subtabs: []
  }
];

export const SHELL_BLOCKS = [
  { id: "top", label: "顶栏标题" },
  { id: "sub", label: "二级页签" },
  { id: "main", label: "主内容区" }
];

const WORK_MODULE_IDS = MODULE_DEFS.filter((m) => m.group === "work").map((m) => m.id);
const TOOL_MODULE_IDS = MODULE_DEFS.filter((m) => m.group === "tool").map((m) => m.id);
const ALL_MODULE_IDS = MODULE_DEFS.map((m) => m.id);
const ALL_SUBTAB_IDS = MODULE_DEFS.flatMap((m) => m.subtabs.map((s) => s.id));

const PAGE_TO_MODULE = {};
for (const mod of MODULE_DEFS) {
  for (const p of mod.pages) PAGE_TO_MODULE[p] = mod.id;
}

const QUICK_PAGE_TO_CANONICAL = {
  preset: "organize",
  "preset:wb": "books",
  "preset:regex": "rx",
  organize: "organize",
  books: "books",
  rx: "rx",
  suture: "suture",
  check: "cot",
  "check:cot": "cot",
  "check:vars": "vars",
  "check:reply": "reply",
  cot: "cot",
  vars: "vars",
  reply: "reply",
  conn: "conn",
  aux: "aux",
  api: "conn",
  schemes: "schemes",
  clean: "clean",
  health: "health",
  look: "look"
};

import {schema, beautyData, beautyCss, pages, pageFields} from "./beauty.mjs";
export const BEAUTY = schema(NAV_ITEMS);
export const DEFAULT_DIY_CONFIG = Object.freeze({
  beauty: Object.freeze({}),
  presetId: "default",

  // 0. 功能页面与小组件开关
  hiddenModules: [], // 可关闭任意栏目：如 ["conn", "health"]
  hiddenSubtabs: [], // 可关闭二级页签：如 ["books", "aux", "vars"]
  hideHeaderBackup: false, // 隐藏顶栏备份图标按钮
  hideTokenBar: false, // 隐藏页签行右侧 Token 合计条

  // 1. 外壳与导航
  shellMode: "fullscreen", // "fullscreen" | "window"
  windowMaxWidth: 1080, // 680 - 1440 (px, when shellMode === "window")
  windowRadius: 18, // 0 - 28 (px)
  navPosition: "auto", // "auto" | "bottom" | "top" | "left" | "right"
  mobileNavStyle: "pill", // "pill" | "dock" | "compact"
  sidebarWidth: 216, // 68 - 280 (px)
  sidebarCompact: false,
  shellOrder: ["top", "sub", "main"],
  toolbarPosition: "top", // "top" | "bottom"
  subnavStyle: "underline", // "underline" | "pills" | "segmented"
  subnavAlign: "left", // "left" | "center" | "stretch"
  headerCompact: false,
  headerAlign: "left", // "left" | "center"
  navOrder: ["preset", "suture", "check", "conn", "more", "schemes", "clean", "health", "look"],
  promotedTools: [],

  // 2. 列表、分组与卡片排版
  rowHeight: 38,
  rowGap: 0,
  rowPaddingX: 10,
  rowOrder: ["handle", "check", "name", "tk", "peek", "switch"],
  rowHidden: [],
  entryNameWrap: "ellipsis", // "ellipsis" | "wrap"
  badgePosition: "inline", // "inline" | "right" | "newline" | "hidden"
  groupStyle: "card", // "card" | "stitch" | "flat" | "minimal"
  groupGap: 6,
  groupRadius: 12,
  groupIndent: 10,
  listColumns: 1, // 1 | 2
  contentMaxWidth: 0,
  pagePaddingX: 12,

  // 3. 字体与文字排版
  fontFamily: "system", // "system" | "serif" | "kai" | "mono" | "rounded"
  baseFontSize: 15,
  titleScale: 100,
  metaScale: 100,
  lineHeight: 145,
  letterSpacing: 0,
  entryFontWeight: 400,
  groupFontWeight: 700,
  editorFontFamily: "mono",

  // 4. 圆角、线框与控件
  radiusScale: 10,
  borderStrength: 100,
  switchScale: 100,
  cardGap: 10,

  // 5. 自由微调与自定义 CSS
  customCss: ""
});

export const DIY_PRESETS = [
  {
    id: "default",
    name: "原厂标准",
    tag: "默认",
    desc: "麦当劳 2.15.20 当前默认排版：手机底部灵动胶囊、宽屏左侧栏、圆角分组卡。",
    config: {}
  },
  {
    id: "dense",
    name: "高密效率流",
    tag: "一屏看全",
    desc: "30px 紧凑行高、极简底线无套盒分组、长条目名完整换行、经典贴底全文字导航。",
    config: {
      presetId: "dense",
      mobileNavStyle: "dock",
      headerCompact: true,
      rowHeight: 30,
      rowGap: 0,
      rowPaddingX: 8,
      entryNameWrap: "wrap",
      badgePosition: "right",
      groupStyle: "minimal",
      groupGap: 2,
      groupRadius: 4,
      groupIndent: 6,
      baseFontSize: 13.5,
      lineHeight: 135,
      radiusScale: 5
    }
  },
  {
    id: "thumb",
    name: "单手拇指舱",
    tag: "触屏友好",
    desc: "搜索与工具栏下置、二级页签与主导航沉底、开关移到行首左侧、46px 宽松行高。",
    config: {
      presetId: "thumb",
      navPosition: "bottom",
      mobileNavStyle: "dock",
      shellOrder: ["top", "main", "sub"],
      toolbarPosition: "bottom",
      subnavStyle: "pills",
      subnavAlign: "center",
      rowHeight: 46,
      rowGap: 3,
      rowOrder: ["switch", "name", "tk", "peek", "check", "handle"],
      groupStyle: "card",
      groupGap: 10,
      groupRadius: 16,
      switchScale: 110,
      radiusScale: 14
    }
  },
  {
    id: "retro_stitch",
    name: "初代裁缝铺",
    tag: "经典复刻",
    desc: "恢复早期标志性的左侧金色缝线虚线分组、经典五栏带字底栏、方正利落线框。",
    config: {
      presetId: "retro_stitch",
      mobileNavStyle: "dock",
      groupStyle: "stitch",
      groupGap: 8,
      groupRadius: 0,
      groupIndent: 12,
      rowHeight: 36,
      rowOrder: ["check", "name", "tk", "peek", "switch", "handle"],
      radiusScale: 6,
      borderStrength: 135
    }
  },
  {
    id: "workstation",
    name: "桌面双列工作台",
    tag: "宽屏大视野",
    desc: "居中悬浮窗口形态、分组内条目与站点卡双列网格排布、紧凑侧栏、等宽技术字体。",
    config: {
      presetId: "workstation",
      shellMode: "window",
      windowMaxWidth: 1160,
      windowRadius: 16,
      navPosition: "left",
      sidebarWidth: 184,
      subnavStyle: "segmented",
      listColumns: 2,
      rowHeight: 34,
      rowGap: 4,
      groupStyle: "card",
      groupGap: 12,
      fontFamily: "mono",
      baseFontSize: 14,
      radiusScale: 8
    }
  },
  {
    id: "editorial",
    name: "书页阅读室",
    tag: "护眼呼吸",
    desc: "人文衬线宋体、宽松行距与留白、无框柔底色块分组、隐藏拖拽把手减少视觉噪音。",
    config: {
      presetId: "editorial",
      fontFamily: "serif",
      editorFontFamily: "serif",
      baseFontSize: 16,
      lineHeight: 165,
      letterSpacing: 2,
      rowHeight: 44,
      rowGap: 2,
      rowHidden: ["handle"],
      entryNameWrap: "wrap",
      groupStyle: "flat",
      groupGap: 14,
      groupRadius: 14,
      pagePaddingX: 20,
      borderStrength: 60
    }
  }
];

const clamp = (val, min, max, fallback) => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const normalizeOrder = (arr, validIds) => {
  const set = new Set(validIds);
  const seen = new Set();
  const out = [];
  if (Array.isArray(arr)) {
    for (const id of arr) {
      if (set.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  for (const id of validIds) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
};

export function normalizeDiyConfig(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const d = DEFAULT_DIY_CONFIG;
  const validRowIds = ROW_PARTS.map((x) => x.id);
  const validNavIds = NAV_ITEMS.map((x) => x.id);
  const validShellIds = SHELL_BLOCKS.map((x) => x.id);
  const validToolIds = TOOL_MODULE_IDS;

  // 归一化隐藏栏目：至少保留 1 个可见栏目，避免白屏锁死
  let hiddenModules = Array.isArray(src.hiddenModules)
    ? [...new Set(src.hiddenModules.filter((id) => ALL_MODULE_IDS.includes(id)))]
    : [];
  if (hiddenModules.length >= ALL_MODULE_IDS.length) {
    hiddenModules = hiddenModules.filter((id) => id !== "preset");
  }

  // 归一化隐藏二级页签：每个可见栏目至少保留 1 个可见二级页签
  let hiddenSubtabs = Array.isArray(src.hiddenSubtabs)
    ? [...new Set(src.hiddenSubtabs.filter((id) => ALL_SUBTAB_IDS.includes(id)))]
    : [];
  for (const mod of MODULE_DEFS) {
    if (!mod.subtabs.length || hiddenModules.includes(mod.id)) continue;
    const subIds = mod.subtabs.map((s) => s.id);
    if (subIds.every((sid) => hiddenSubtabs.includes(sid))) {
      hiddenSubtabs = hiddenSubtabs.filter((sid) => sid !== subIds[0]);
    }
  }

  return {
    presetId: typeof src.presetId === "string" ? src.presetId : d.presetId,

    hiddenModules,
    hiddenSubtabs,
    hideHeaderBackup: Boolean(src.hideHeaderBackup),
    hideTokenBar: Boolean(src.hideTokenBar),

    shellMode: ["fullscreen", "window"].includes(src.shellMode) ? src.shellMode : d.shellMode,
    windowMaxWidth: clamp(src.windowMaxWidth, 680, 1440, d.windowMaxWidth),
    windowRadius: clamp(src.windowRadius, 0, 28, d.windowRadius),
    navPosition: ["auto", "bottom", "top", "left", "right"].includes(src.navPosition) ? src.navPosition : d.navPosition,
    mobileNavStyle: ["pill", "dock", "compact"].includes(src.mobileNavStyle) ? src.mobileNavStyle : d.mobileNavStyle,
    sidebarWidth: clamp(src.sidebarWidth, 68, 280, d.sidebarWidth),
    sidebarCompact: Boolean(src.sidebarCompact),
    shellOrder: normalizeOrder(src.shellOrder, validShellIds),
    toolbarPosition: ["top", "bottom"].includes(src.toolbarPosition) ? src.toolbarPosition : d.toolbarPosition,
    subnavStyle: ["underline", "pills", "segmented"].includes(src.subnavStyle) ? src.subnavStyle : d.subnavStyle,
    subnavAlign: ["left", "center", "stretch"].includes(src.subnavAlign) ? src.subnavAlign : d.subnavAlign,
    headerCompact: Boolean(src.headerCompact),
    headerAlign: ["left", "center"].includes(src.headerAlign) ? src.headerAlign : d.headerAlign,
    navOrder: normalizeOrder(src.navOrder, validNavIds),
    promotedTools: Array.isArray(src.promotedTools)
      ? [...new Set(src.promotedTools.filter((id) => validToolIds.includes(id)))]
      : [],

    rowHeight: clamp(src.rowHeight, 28, 56, d.rowHeight),
    rowGap: clamp(src.rowGap, 0, 10, d.rowGap),
    rowPaddingX: clamp(src.rowPaddingX, 4, 24, d.rowPaddingX),
    rowOrder: normalizeOrder(src.rowOrder, validRowIds),
    rowHidden: Array.isArray(src.rowHidden)
      ? [...new Set(src.rowHidden.filter((id) => validRowIds.includes(id) && id !== "name"))]
      : [],
    entryNameWrap: ["ellipsis", "wrap"].includes(src.entryNameWrap) ? src.entryNameWrap : d.entryNameWrap,
    badgePosition: ["inline", "right", "newline", "hidden"].includes(src.badgePosition) ? src.badgePosition : d.badgePosition,
    groupStyle: ["card", "stitch", "flat", "minimal"].includes(src.groupStyle) ? src.groupStyle : d.groupStyle,
    groupGap: clamp(src.groupGap, 0, 20, d.groupGap),
    groupRadius: clamp(src.groupRadius, 0, 22, d.groupRadius),
    groupIndent: clamp(src.groupIndent, 0, 28, d.groupIndent),
    listColumns: src.listColumns === 2 ? 2 : 1,
    contentMaxWidth: clamp(src.contentMaxWidth, 0, 1280, d.contentMaxWidth),
    pagePaddingX: clamp(src.pagePaddingX, 4, 36, d.pagePaddingX),

    fontFamily: ["system", "serif", "kai", "mono", "rounded"].includes(src.fontFamily) ? src.fontFamily : d.fontFamily,
    baseFontSize: clamp(src.baseFontSize, 12, 19, d.baseFontSize),
    titleScale: clamp(src.titleScale, 80, 135, d.titleScale),
    metaScale: clamp(src.metaScale, 80, 125, d.metaScale),
    lineHeight: clamp(src.lineHeight, 125, 185, d.lineHeight),
    letterSpacing: clamp(src.letterSpacing, -2, 8, d.letterSpacing),
    entryFontWeight: [400, 500, 600, 700].includes(Number(src.entryFontWeight)) ? Number(src.entryFontWeight) : d.entryFontWeight,
    groupFontWeight: [500, 600, 700].includes(Number(src.groupFontWeight)) ? Number(src.groupFontWeight) : d.groupFontWeight,
    editorFontFamily: ["mono", "sans", "serif"].includes(src.editorFontFamily) ? src.editorFontFamily : d.editorFontFamily,

    radiusScale: clamp(src.radiusScale, 0, 20, d.radiusScale),
    borderStrength: clamp(src.borderStrength, 0, 220, d.borderStrength),
    switchScale: clamp(src.switchScale, 80, 125, d.switchScale),
    cardGap: clamp(src.cardGap, 4, 24, d.cardGap),

    beauty: beautyData(src.beauty,BEAUTY),
    customCss: typeof src.customCss === "string" ? src.customCss.slice(0, 8000) : ""
  };
}

export function isModuleVisible(cfg, modId) {
  const c = normalizeDiyConfig(cfg);
  return ALL_MODULE_IDS.includes(modId) && !c.hiddenModules.includes(modId);
}

export function isPageVisible(cfg, pageKey) {
  const c = normalizeDiyConfig(cfg);
  const canonical = QUICK_PAGE_TO_CANONICAL[pageKey] || pageKey;
  const modId = PAGE_TO_MODULE[canonical];
  if (!modId) return true;
  if (c.hiddenModules.includes(modId)) return false;
  if (c.hiddenSubtabs.includes(canonical)) return false;
  return true;
}

export function getVisiblePages(cfg) {
  const c = normalizeDiyConfig(cfg);
  const orderedMods = c.navOrder.filter((id) => ALL_MODULE_IDS.includes(id));
  const out = [];
  for (const modId of orderedMods) {
    if (c.hiddenModules.includes(modId)) continue;
    const mod = MODULE_DEFS.find((m) => m.id === modId);
    if (!mod) continue;
    for (const pageKey of mod.pages) {
      if (!c.hiddenSubtabs.includes(pageKey)) {
        out.push(pageKey);
      }
    }
  }
  return out;
}

export function getFirstVisiblePage(cfg) {
  return getVisiblePages(cfg)[0] || "organize";
}

export function resolveFallbackPage(cfg, pageKey) {
  const c = normalizeDiyConfig(cfg);
  const canonical = QUICK_PAGE_TO_CANONICAL[pageKey] || pageKey;
  if (isPageVisible(c, canonical)) return canonical;

  const modId = PAGE_TO_MODULE[canonical];
  if (modId) {
    // 1. 优先留在同一栏目的其他可见子页签
    if (!c.hiddenModules.includes(modId)) {
      const mod = MODULE_DEFS.find((m) => m.id === modId);
      const sibling = mod?.pages.find((p) => !c.hiddenSubtabs.includes(p));
      if (sibling) return sibling;
    }
    // 2. 若是工具区页面，优先留在工具区其他可见页
    if (TOOL_MODULE_IDS.includes(modId)) {
      const visibleTool = c.navOrder.find(
        (id) => TOOL_MODULE_IDS.includes(id) && !c.hiddenModules.includes(id)
      );
      if (visibleTool) return visibleTool;
    }
  }

  return getFirstVisiblePage(c);
}

export function applyPresetTemplate(presetId, { preserveModulesFrom = null } = {}) {
  const found = DIY_PRESETS.find((p) => p.id === presetId);
  if (!found) return normalizeDiyConfig();
  const base = { ...DEFAULT_DIY_CONFIG, ...found.config, presetId: found.id };
  if (preserveModulesFrom && found.id !== "default") {
    const prev = normalizeDiyConfig(preserveModulesFrom);
    base.hiddenModules = prev.hiddenModules;
    base.hiddenSubtabs = prev.hiddenSubtabs;
    base.hideHeaderBackup = prev.hideHeaderBackup;
    base.hideTokenBar = prev.hideTokenBar;
  }
  return normalizeDiyConfig(base);
}

export function isDefaultDiyConfig(cfg) {
  return diffDiyConfig(cfg).length === 0;
}

export function diffDiyConfig(cfg) {
  const c = normalizeDiyConfig(cfg);
  const d = DEFAULT_DIY_CONFIG;
  const changes = [];
  for (const k of Object.keys(c.beauty)) changes.push(BEAUTY[k][0]+"已调整");

  if (c.hiddenModules.length > 0) {
    const labels = c.hiddenModules.map((id) => MODULE_DEFS.find((m) => m.id === id)?.label || id);
    changes.push(`关闭栏目：${labels.join("、")}`);
  }
  const activeHiddenSubtabs = c.hiddenSubtabs.filter((sid) => {
    const modId = PAGE_TO_MODULE[sid];
    return modId && !c.hiddenModules.includes(modId);
  });
  if (activeHiddenSubtabs.length > 0) {
    const labels = activeHiddenSubtabs.map((sid) => {
      for (const m of MODULE_DEFS) {
        const found = m.subtabs.find((s) => s.id === sid);
        if (found) return `${m.label}·${found.label}`;
      }
      return sid;
    });
    changes.push(`关闭二级页签：${labels.join("、")}`);
  }
  if (c.hideHeaderBackup) changes.push("隐藏顶栏备份按钮");
  if (c.hideTokenBar) changes.push("隐藏 Token 合计条");

  if (c.shellMode !== d.shellMode) changes.push(`窗口形态：${c.shellMode === "window" ? `居中悬浮窗 (${c.windowMaxWidth}px)` : "全屏"}`);
  if (c.navPosition !== d.navPosition) {
    const map = { auto: "自动响应式", bottom: "固定底部", top: "固定顶部", left: "固定左侧栏", right: "固定右侧栏" };
    changes.push(`主导航位置：${map[c.navPosition]}`);
  }
  if (c.mobileNavStyle !== d.mobileNavStyle) {
    const map = { pill: "灵动展开胶囊", dock: "经典贴底全显文字", compact: "极简纯图标条" };
    changes.push(`底栏形态：${map[c.mobileNavStyle]}`);
  }
  if (c.sidebarWidth !== d.sidebarWidth || c.sidebarCompact !== d.sidebarCompact) {
    changes.push(`侧栏宽度：${c.sidebarCompact ? "紧凑图标栏" : `${c.sidebarWidth}px`}`);
  }
  if (c.shellOrder.join(",") !== d.shellOrder.join(",")) {
    const labels = c.shellOrder.map((id) => SHELL_BLOCKS.find((b) => b.id === id)?.label || id);
    changes.push(`骨架上下顺序：${labels.join(" → ")}`);
  }
  if (c.toolbarPosition !== d.toolbarPosition) {
    changes.push(`页面工具栏：${c.toolbarPosition === "bottom" ? "下置贴底" : "置顶"}`);
  }
  if (c.subnavStyle !== d.subnavStyle || c.subnavAlign !== d.subnavAlign) {
    const map = { underline: "墨线页签", pills: "圆角胶囊", segmented: "分段轨道" };
    changes.push(`二级页签：${map[c.subnavStyle]}`);
  }
  if (c.headerCompact !== d.headerCompact || c.headerAlign !== d.headerAlign) {
    changes.push(`顶栏：${c.headerCompact ? "紧凑" : "标准"} · ${c.headerAlign === "center" ? "居中" : "左对齐"}`);
  }
  if (c.navOrder.join(",") !== d.navOrder.join(",")) {
    changes.push("主导航栏目已自定义排序");
  }
  if (c.promotedTools.length > 0) {
    changes.push(`底栏直达工具：+${c.promotedTools.length} 项`);
  }
  if (c.rowHeight !== d.rowHeight) changes.push(`条目行高：${c.rowHeight}px`);
  if (c.rowGap !== d.rowGap) changes.push(`条目行距：${c.rowGap}px`);
  if (c.rowPaddingX !== d.rowPaddingX) changes.push(`条目左右内距：${c.rowPaddingX}px`);
  if (c.rowOrder.join(",") !== d.rowOrder.join(",")) {
    const labels = c.rowOrder.map((id) => ROW_PARTS.find((p) => p.id === id)?.label || id);
    changes.push(`行内排版顺序：${labels.join(" · ")}`);
  }
  if (c.rowHidden.length > 0) {
    const labels = c.rowHidden.map((id) => ROW_PARTS.find((p) => p.id === id)?.label || id);
    changes.push(`隐藏行内元素：${labels.join("、")}`);
  }
  if (c.entryNameWrap !== d.entryNameWrap) {
    changes.push(`长条目名：${c.entryNameWrap === "wrap" ? "自动换行完整显示" : "单行省略"}`);
  }
  if (c.badgePosition !== d.badgePosition) {
    const map = { inline: "紧跟名称", right: "靠右对齐", newline: "独立次行", hidden: "隐藏标签" };
    changes.push(`条目内标签：${map[c.badgePosition]}`);
  }
  if (c.groupStyle !== d.groupStyle) {
    const map = { card: "圆角卡片", stitch: "左侧缝线虚线", flat: "柔底无边框", minimal: "极简底线无套盒" };
    changes.push(`分组框样式：${map[c.groupStyle]}`);
  }
  if (c.groupGap !== d.groupGap || c.groupRadius !== d.groupRadius || c.groupIndent !== d.groupIndent) {
    changes.push(`分组间距 ${c.groupGap}px · 圆角 ${c.groupRadius}px · 缩进 ${c.groupIndent}px`);
  }
  if (c.listColumns !== d.listColumns) changes.push("列表列数：双列网格");
  if (c.contentMaxWidth !== d.contentMaxWidth && c.contentMaxWidth > 0) changes.push(`内容限宽：${c.contentMaxWidth}px`);
  if (c.pagePaddingX !== d.pagePaddingX) changes.push(`页面边距：${c.pagePaddingX}px`);
  if (c.fontFamily !== d.fontFamily) {
    const map = { system: "系统无衬线", serif: "人文衬线宋体", kai: "书卷楷体", mono: "等宽技术体", rounded: "圆体" };
    changes.push(`字体：${map[c.fontFamily]}`);
  }
  if (c.baseFontSize !== d.baseFontSize) changes.push(`基准字号：${c.baseFontSize}px`);
  if (c.titleScale !== d.titleScale || c.metaScale !== d.metaScale) {
    changes.push(`字号层级：标题 ${c.titleScale}% / 辅助字 ${c.metaScale}%`);
  }
  if (c.lineHeight !== d.lineHeight || c.letterSpacing !== d.letterSpacing) {
    changes.push(`行高 ${c.lineHeight}% · 字距 ${c.letterSpacing > 0 ? "+" : ""}${c.letterSpacing}`);
  }
  if (c.entryFontWeight !== d.entryFontWeight || c.groupFontWeight !== d.groupFontWeight) {
    changes.push(`字重：条目 ${c.entryFontWeight} / 组名 ${c.groupFontWeight}`);
  }
  if (c.editorFontFamily !== d.editorFontFamily) {
    changes.push(`正文编辑框字体：${c.editorFontFamily}`);
  }
  if (c.radiusScale !== d.radiusScale) changes.push(`全局圆角：${c.radiusScale}px`);
  if (c.borderStrength !== d.borderStrength) changes.push(`边框浓度：${c.borderStrength}%`);
  if (c.switchScale !== d.switchScale) changes.push(`开关尺寸：${c.switchScale}%`);
  if (c.cardGap !== d.cardGap) changes.push(`卡片间距：${c.cardGap}px`);
  if (c.customCss.trim()) changes.push("含自定义 CSS 规则");

  return changes;
}

const FONT_STACKS = {
  system: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
  serif: '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", "STSong", "SimSun", Georgia, serif',
  kai: '"LXGW WenKai", "Kaiti SC", "STKaiti", "KaiTi", "BiauKai", serif',
  mono: '"JetBrains Mono", "SF Mono", Menlo, Monaco, Consolas, "PingFang SC", monospace',
  rounded: '"SF Pro Rounded", "Hiragino Maru Gothic ProN", "YouYuan", "PingFang SC", sans-serif'
};

export function encodeDiyShare(cfg) {
  if (cfg?.profiles) {
    if (cfg.useDeviceProfiles || Object.keys(DEVICE_MEDIA).some(k=>cfg.profiles[k]))
      return "MCD-DIY-V2:" + JSON.stringify({schemaVersion:2,...layoutOf(cfg)});
    return encodeDiyShare(cfg.profiles.common);
  }
  const c = normalizeDiyConfig(cfg);
  const d = DEFAULT_DIY_CONFIG;
  const delta = {};
  for (const [k, v] of Object.entries(c)) {
    if (JSON.stringify(v) !== JSON.stringify(d[k])) delta[k] = v;
  }
  return (delta.beauty?"MCD-DIY-V2:":"MCD-DIY-V1:") + JSON.stringify(delta);
}

export const KNOWN_DIY_KEYS = new Set(Object.keys(DEFAULT_DIY_CONFIG));
export function validateAndDecodeDiyShare(text) {
  const raw = String(text || "").trim();
  if (!raw) throw new Error("配置内容为空");
  const prefix = /^MCD-DIY-V[12]:/.exec(raw);
  const body = prefix ? raw.slice(prefix[0].length) : raw;
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw new Error("配置格式无法解析，请粘贴有效的 DIY 配置码或 JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("配置结构无效");
  }
  const envelope = parsed.type === "mcdonalds-diy-config";
  if (envelope) {
    if (!/^[12](?:[.]0)*$/.test(String(parsed.version))) throw new Error("配置包版本不支持，请检查版本");
    parsed = parsed.config;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("配置包缺少有效配置");
  }
  const kind = "prompts" in parsed || "prompt_order" in parsed ? "酒馆预设"
    : parsed.spec === "chara_card_v2" || "mes_example" in parsed || "first_mes" in parsed ? "角色卡"
    : "entries" in parsed ? "世界书" : "findRegex" in parsed || "replaceString" in parsed ? "正则脚本" : "";
  if (kind) throw new Error(`检测到这是${kind} JSON，而非麦当劳 DIY 排版配置`);
  if (!prefix && !envelope && !Object.keys(parsed).length) throw new Error("JSON 内容为空对象，无法识别为 DIY 配置");
  const unknown = Object.keys(parsed).filter(k => !KNOWN_DIY_KEYS.has(k));
  if (unknown.length) throw new Error("未知配置字段，请检查版本：" + unknown.join("、"));
  const arrays = {
    hiddenModules: ALL_MODULE_IDS, hiddenSubtabs: ALL_SUBTAB_IDS, promotedTools: TOOL_MODULE_IDS,
    rowHidden: ROW_PARTS.filter(x => x.id !== "name").map(x => x.id),
    navOrder: DEFAULT_DIY_CONFIG.navOrder, shellOrder: DEFAULT_DIY_CONFIG.shellOrder, rowOrder: DEFAULT_DIY_CONFIG.rowOrder
  };
  // 标量与归一化规则共用枚举和边界。先检查类型，避免数值字符串被转换。
  const config = normalizeDiyConfig(parsed);
  for (const [key, value] of Object.entries(parsed)) {
    if (key==="beauty") beautyData(value,BEAUTY,true);
    else if (arrays[key]) {
      if (!Array.isArray(value) || value.some(v => !arrays[key].includes(v)) || new Set(value).size !== value.length)
        throw new Error(key + " 必须为不重复的有效标识数组");
    } else if (typeof value !== typeof DEFAULT_DIY_CONFIG[key] || value !== config[key]) {
      throw new Error(key + " 的类型或取值范围不正确");
    }
  }
  return config;
}

/**
 * 将 DIY 配置编译为作用于 #mcd-root 的高优先级 CSS 样式表。
 */
export function compileDiyCss(cfg, { inStage = false, stageWidth = 0, stageHeight = 0, simulatedSat = 0, simulatedSab = 0, bridge = "" } = {}) {
  const c = normalizeDiyConfig(cfg);
  if (cfg?.profiles) {
    if (inStage) return compileDiyCss(profileFor(cfg, stageWidth), {inStage, stageWidth, stageHeight, simulatedSat, simulatedSab, bridge});
    if (!cfg.useDeviceProfiles) return compileDiyCss(cfg.profiles.common);
    return Object.entries(DEVICE_MEDIA).map(([key,query])=>{
      const slot = cfg.profiles[key] || cfg.profiles.common;
      return `@media ${query} {\n${isDefaultDiyConfig(slot) ? "" : compileDiyCss(slot)}\n}`;
    }).join("\n");
  }
  const R = "#mcd-root#mcd-root#mcd-root";
  const rules = [];

  // 0. 沙盒舞台内挂载模式
  if (inStage) {
    rules.push(bridge);
    rules.push(`
      ${R}.diy-in-stage:not([hidden]) {
        position: relative !important;
        inset: auto !important;
        top: 0 !important;
        left: 0 !important;
        width: 100% !important;
        height: 100% !important;
        max-height: 100% !important;
        z-index: 1 !important;
        --pa-vh: ${stageHeight}px !important;
        --pa-sat: ${simulatedSat}px !important;
        --pa-sab: ${simulatedSab}px !important;
      }
    `);
    if (stageWidth > 0 && stageWidth < 1100) {
      rules.push(`
        ${R}.diy-in-stage .pa-tools {
          display: none !important;
        }
        ${R}.diy-in-stage .pa-tools-more {
          display: inline-flex !important;
        }
      `);
    }
    if (stageWidth > 0 && stageWidth < 560) {
      rules.push(`
        ${R}.diy-in-stage .pa-desk-only {
          display: none !important;
        }
        ${R}.diy-in-stage .pa-phone-only {
          display: inline-flex !important;
        }
        ${R}.diy-in-stage .pa-toolbar {
          flex-wrap: nowrap !important;
        }
      `);
    }
  }

  // 宽屏宿主的侧栏规则在窄画布里没有对应的反向媒体声明。
  if (inStage && stageWidth < 1000) {
    rules.push(`
      ${R} .pa-shell {grid-template-columns:minmax(0,1fr);padding-bottom:0}
      ${R} [data-page="organize"] .pa-list {padding-inline:0}
      ${R} [data-page="organize"] .pa-list > .pa-group {margin-inline:12px}
      ${R} [data-page="organize"] .pa-ghead {padding-inline:2px 8px}
      ${R} .pa-tabs {flex-direction:row}
      ${R} .pa-tabs :is(.pa-brand,.pa-navgl,.pa-nav-tool) {display:none}
      ${R} .pa-tabs .pa-nav-phone {display:flex}
    `);
  }
  // 默认方案在本体上不注入排版覆盖，预览也只应用画布边界与断点。
  if (inStage && isDefaultDiyConfig(c)) return rules.join("\n");

  // 1. 窗口形态
  if (c.shellMode === "window" && !inStage) {
    rules.push(`
      ${R}:not([hidden]) {
        background: rgba(18, 17, 16, 0.42) !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        padding: clamp(10px, 2.5vw, 28px) !important;
      }
      ${R}:not([hidden]) > .pa-shell {
        position: relative !important;
        inset: auto !important;
        width: min(100%, ${c.windowMaxWidth}px) !important;
        height: min(100%, 880px) !important;
        border-radius: ${c.windowRadius}px !important;
        border: 1px solid var(--pa-line-strong, var(--pa-line)) !important;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.28) !important;
        overflow: hidden !important;
      }
    `);
  } else if (c.shellMode === "window" && inStage) {
    rules.push(`
      ${R}.diy-in-stage:not([hidden]) {
        background: rgba(18, 17, 16, 0.24) !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        padding: 14px !important;
      }
      ${R}.diy-in-stage:not([hidden]) > .pa-shell {
        position: relative !important;
        inset: auto !important;
        width: min(100%, ${c.windowMaxWidth}px) !important;
        height: 100% !important;
        border-radius: ${c.windowRadius}px !important;
        border: 1px solid var(--pa-line-strong, var(--pa-line)) !important;
        box-shadow: 0 18px 48px rgba(0, 0, 0, 0.22) !important;
      }
    `);
  }

  // 2. 字体、字号、比例、行高、字距、圆角、边框浓度
  const fontStack = FONT_STACKS[c.fontFamily] || FONT_STACKS.system;
  const editorStack = c.editorFontFamily === "sans" ? FONT_STACKS.system : c.editorFontFamily === "serif" ? FONT_STACKS.serif : "var(--pa-mono)";
  const titleRatio = (c.titleScale / 100).toFixed(3);
  const metaRatio = (c.metaScale / 100).toFixed(3);
  const lh = (c.lineHeight / 100).toFixed(2);
  const ls = (c.letterSpacing * 0.01).toFixed(3) + "em";

  rules.push(`
    ${R} {
      --pa-base: ${c.baseFontSize}px !important;
      --pa-row-h: ${c.rowHeight}px !important;
      --pa-r: ${c.radiusScale}px !important;
      --pa-u: calc(var(--pa-base) * var(--pa-k, 1) / 14) !important;
      --pa-fs-s: max(10px, calc(var(--pa-u) * 12 * ${metaRatio})) !important;
      --pa-fs-c: calc(var(--pa-u) * 13 * ${metaRatio}) !important;
      --pa-fs-m: calc(var(--pa-u) * 14) !important;
      --pa-fs-l: calc(var(--pa-u) * 16 * ${titleRatio}) !important;
      --pa-fs-xl: calc(var(--pa-u) * 18 * ${titleRatio}) !important;
      --pa-fs-2xl: calc(var(--pa-u) * 20 * ${titleRatio}) !important;
      font-family: ${fontStack} !important;
      line-height: ${lh} !important;
      letter-spacing: ${ls} !important;
    }
    ${R} :is(button, input, select, textarea) {
      font-family: ${fontStack} !important;
      letter-spacing: inherit;
    }
    ${R} :is(.pa-text, .pa-edit-text) {
      font-family: ${editorStack} !important;
      line-height: ${lh} !important;
    }
  `);

  if (c.borderStrength !== 100) {
    const alphaPct = Math.max(0, Math.min(45, Math.round(14 * (c.borderStrength / 100))));
    const strongPct = Math.max(0, Math.min(65, Math.round(24 * (c.borderStrength / 100))));
    rules.push(`
      @supports (color: color-mix(in srgb, red 50%, blue)) {
        ${R} {
          --pa-line: color-mix(in srgb, var(--pa-text) ${alphaPct}%, transparent) !important;
          --pa-line-strong: color-mix(in srgb, var(--pa-text) ${strongPct}%, transparent) !important;
        }
      }
    `);
  }

  // 3. 主导航布局模式
  const effectiveNav = (() => {
    if (c.navPosition !== "auto") return c.navPosition;
    if (inStage && stageWidth > 0) return stageWidth >= 1000 ? "left" : "bottom";
    return "auto";
  })();

  const sw = c.sidebarCompact ? 68 : c.sidebarWidth;
  const activePromotedTools = c.promotedTools.filter((id) => !c.hiddenModules.includes(id));

  const buildHorizontalNavCss = (pos, styleMode) => {
    const isTop = pos === "top";
    const rowsMap = { top: "auto", sub: "auto", main: "minmax(0, 1fr)" };
    const areaList = isTop
      ? [`"tabs"`, ...c.shellOrder.map((id) => `"${id}"`)]
      : [...c.shellOrder.map((id) => `"${id}"`), `"tabs"`];
    const rowSizes = isTop
      ? `auto ${c.shellOrder.map((id) => rowsMap[id]).join(" ")}`
      : `${c.shellOrder.map((id) => rowsMap[id]).join(" ")} auto`;

    let navCss = `
      ${R} .pa-shell {
        grid-template-columns: minmax(0, 1fr) !important;
        grid-template-rows: ${rowSizes} !important;
        grid-template-areas: ${areaList.join(" ")} !important;
      }
      ${R} .pa-tabs .pa-brand,
      ${R} .pa-tabs .pa-navgl {
        display: none !important;
      }
      ${R} .pa-tabs .pa-nav-tool {
        display: none !important;
      }
      ${R} .pa-tabs .pa-nav-phone {
        display: flex !important;
      }
      ${R} .pa-subnav-more {
        display: flex !important;
      }
    `;

    for (const toolId of activePromotedTools) {
      navCss += `
        ${R} .pa-tabs button.pa-nav-tool[data-nav="${toolId}"] {
          display: flex !important;
        }
      `;
    }

    if (styleMode === "dock" || isTop) {
      navCss += `
        ${R} .pa-tabs {
          position: relative !important;
          inset: auto !important;
          left: auto !important;
          right: auto !important;
          bottom: auto !important;
          grid-area: tabs !important;
          max-width: none !important;
          width: 100% !important;
          margin: 0 !important;
          padding: 4px 8px !important;
          border-radius: 0 !important;
          border: 0 !important;
          ${isTop ? "border-bottom: 1px solid var(--pa-line) !important;" : "border-top: 1px solid var(--pa-line) !important;"}
          background: color-mix(in srgb, var(--pa-tint) 96%, var(--pa-card)) !important;
          box-shadow: none !important;
          display: flex !important;
          flex-direction: row !important;
          align-items: stretch !important;
          justify-content: space-around !important;
          gap: 4px !important;
          overflow: visible !important;
        }
        ${R} .pa-tabs button {
          flex: 1 1 0 !important;
          flex-direction: column !important;
          align-items: center !important;
          justify-content: center !important;
          min-height: 50px !important;
          height: auto !important;
          padding: 4px 4px !important;
          border-radius: ${Math.min(12, c.radiusScale)}px !important;
          gap: 3px !important;
          background: transparent !important;
          color: var(--pa-dim) !important;
        }
        ${R} .pa-tabs button svg {
          width: 19px !important;
          height: 19px !important;
        }
        ${R} .pa-tabs button > span {
          display: inline-block !important;
          max-width: none !important;
          opacity: 1 !important;
          margin-left: 0 !important;
          font-size: 11.5px !important;
          line-height: 1.15 !important;
        }
        ${R} .pa-tabs button[aria-current="page"] {
          flex: 1 1 0 !important;
          background: var(--pa-card-2) !important;
          color: var(--pa-text) !important;
          font-weight: 700 !important;
          padding: 4px 4px !important;
        }
        ${R} .pa-tabs button[aria-current="page"] > span {
          max-width: none !important;
          opacity: 1 !important;
          margin-left: 0 !important;
        }
        ${R}:not(.pa-selecting):not(.pa-acting) .pa-scroll,
        ${R}:not(.pa-selecting):not(.pa-acting) [data-page="health"] > .pa-scroll.mdl-page,
        ${R}:not(.pa-selecting):not(.pa-acting) [data-page="clean"] > .pa-scroll.mdl-page {
          padding-bottom: 18px !important;
        }
        ${R}:not(.pa-selecting):not(.pa-acting) .pa-stitchbar {
          margin: 0 !important;
          border-radius: 0 !important;
        }
      `;
    } else if (styleMode === "compact") {
      navCss += `
        ${R} .pa-tabs {
          position: absolute !important;
          z-index: 25 !important;
          left: 50% !important;
          right: auto !important;
          transform: translateX(-50%) !important;
          bottom: 10px !important;
          width: auto !important;
          min-width: 160px !important;
          max-width: calc(100% - 24px) !important;
          padding: 4px 8px !important;
          border-radius: 999px !important;
          background: color-mix(in srgb, var(--pa-tint) 94%, #ffffff) !important;
          border: 1px solid var(--pa-line-strong, var(--pa-line)) !important;
          box-shadow: 0 8px 24px -8px rgba(0, 0, 0, 0.2) !important;
          display: flex !important;
          flex-direction: row !important;
          align-items: center !important;
          gap: 4px !important;
        }
        ${R} .pa-tabs button {
          flex: 0 0 auto !important;
          width: 40px !important;
          height: 38px !important;
          min-height: 38px !important;
          padding: 0 !important;
          border-radius: 999px !important;
          justify-content: center !important;
        }
        ${R} .pa-tabs button > span {
          display: none !important;
        }
        ${R} .pa-tabs button[aria-current="page"] {
          flex: 0 0 auto !important;
          width: 44px !important;
          background: var(--pa-text) !important;
          color: var(--pa-tint) !important;
          padding: 0 !important;
        }
      `;
    } else {
      navCss += `
        ${R} .pa-tabs {
          position: absolute !important;
          z-index: 25 !important;
          left: 14px !important;
          right: 14px !important;
          bottom: 10px !important;
          max-width: 440px !important;
          margin: 0 auto !important;
          padding: 4px 5px !important;
          border-radius: 26px !important;
          background: color-mix(in srgb, var(--pa-tint) 94%, #ffffff) !important;
          border: 1px solid color-mix(in srgb, var(--pa-text) 12%, transparent) !important;
          box-shadow: 0 8px 24px -10px rgba(24, 20, 24, 0.18) !important;
          display: flex !important;
          flex-direction: row !important;
          align-items: center !important;
          justify-content: space-between !important;
          gap: 0 !important;
          overflow: visible !important;
        }
        ${R} .pa-tabs button {
          flex: 1 1 0 !important;
          flex-direction: row !important;
          justify-content: center !important;
          align-items: center !important;
          min-height: 42px !important;
          height: 42px !important;
          padding: 0 10px !important;
          border-radius: 21px !important;
          background: transparent !important;
          color: var(--pa-dim) !important;
        }
        ${R} .pa-tabs button > span {
          display: inline-block !important;
          max-width: 0 !important;
          opacity: 0 !important;
          overflow: hidden !important;
          white-space: nowrap !important;
          font-size: 12.5px !important;
        }
        ${R} .pa-tabs button[aria-current="page"] {
          flex: 1.75 1 0 !important;
          background: var(--pa-text) !important;
          color: var(--pa-tint) !important;
          font-weight: 700 !important;
          padding: 0 14px !important;
        }
        ${R} .pa-tabs button[aria-current="page"] > span {
          max-width: 56px !important;
          opacity: 1 !important;
          margin-left: 6px !important;
        }
        ${R}:not(.pa-selecting):not(.pa-acting) .pa-scroll {
          padding-bottom: 72px !important;
        }
      `;
    }
    return navCss;
  };

  const buildVerticalNavCss = (side) => {
    const isRight = side === "right";
    const rowsMap = { top: "auto", sub: "auto", main: "minmax(0, 1fr)" };
    const rowSizes = c.shellOrder.map((id) => rowsMap[id]).join(" ");
    const areaRows = c.shellOrder
      .map((id) => (isRight ? `"${id} tabs"` : `"tabs ${id}"`))
      .join(" ");
    const cols = isRight ? `minmax(0, 1fr) ${sw}px` : `${sw}px minmax(0, 1fr)`;

    return `
      ${R} .pa-shell {
        grid-template-columns: ${cols} !important;
        grid-template-rows: ${rowSizes} !important;
        grid-template-areas: ${areaRows} !important;
      }
      ${R} .pa-tabs {
        position: relative !important;
        inset: auto !important;
        left: auto !important;
        right: auto !important;
        bottom: auto !important;
        grid-area: tabs !important;
        max-width: none !important;
        width: 100% !important;
        margin: 0 !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: stretch !important;
        justify-content: flex-start !important;
        gap: 2px !important;
        padding: 14px ${c.sidebarCompact ? "6px" : "10px"} !important;
        border: 0 !important;
        ${isRight ? "border-left: 1px solid var(--pa-line) !important;" : "border-right: 1px solid var(--pa-line) !important;"}
        background: var(--pa-side, color-mix(in srgb, var(--pa-text) 4%, var(--pa-tint))) !important;
        overflow-y: auto !important;
      }
      ${R} .pa-tabs .pa-brand {
        display: ${c.sidebarCompact ? "none" : "flex"} !important;
        padding: 0 8px 8px !important;
        order: -100 !important;
      }
      ${R} .pa-tabs .pa-navgl {
        display: ${c.sidebarCompact ? "none" : "block"} !important;
        padding: 14px 10px 4px !important;
        font-size: var(--pa-fs-s) !important;
        color: var(--pa-dim) !important;
      }
      ${R} .pa-tabs .pa-nav-tool {
        display: flex !important;
      }
      ${R} .pa-tabs .pa-nav-phone {
        display: none !important;
      }
      ${R} .pa-tabs button {
        flex: none !important;
        flex-direction: ${c.sidebarCompact ? "column" : "row"} !important;
        justify-content: ${c.sidebarCompact ? "center" : "flex-start"} !important;
        align-items: center !important;
        gap: ${c.sidebarCompact ? "2px" : "10px"} !important;
        min-height: ${c.sidebarCompact ? "46px" : "38px"} !important;
        height: auto !important;
        padding: ${c.sidebarCompact ? "4px 2px" : "0 10px"} !important;
        border-radius: ${Math.min(10, c.radiusScale)}px !important;
        background: transparent !important;
        color: var(--pa-text) !important;
        font-weight: 400 !important;
      }
      ${R} .pa-tabs button svg {
        width: 18px !important;
        height: 18px !important;
        color: var(--pa-dim) !important;
      }
      ${R} .pa-tabs button > span {
        display: inline-block !important;
        max-width: none !important;
        opacity: 1 !important;
        margin-left: 0 !important;
        font-size: ${c.sidebarCompact ? "11px" : "var(--pa-fs-m)"} !important;
      }
      ${R} .pa-tabs button[aria-current="page"] {
        flex: none !important;
        background: var(--pa-card-2) !important;
        color: var(--pa-text) !important;
        font-weight: 700 !important;
        padding: ${c.sidebarCompact ? "4px 2px" : "0 10px"} !important;
      }
      ${R} .pa-tabs button[aria-current="page"] svg {
        color: var(--pa-text) !important;
      }
      ${R} .pa-subnav-more {
        display: none !important;
      }
      ${R}:not(.pa-selecting):not(.pa-acting) .pa-scroll {
        padding-bottom: 18px !important;
      }
    `;
  };

  if (effectiveNav === "bottom" || effectiveNav === "top") {
    rules.push(buildHorizontalNavCss(effectiveNav, c.mobileNavStyle));
  } else if (effectiveNav === "left" || effectiveNav === "right") {
    rules.push(buildVerticalNavCss(effectiveNav));
  } else {
    rules.push(`
      @media (max-width: 999px) {
        ${buildHorizontalNavCss("bottom", c.mobileNavStyle)}
      }
      @media (min-width: 1000px) {
        ${buildVerticalNavCss("left")}
      }
    `);
  }

  // 主导航栏目顺序
  if (c.navOrder.join(",") !== DEFAULT_DIY_CONFIG.navOrder.join(",")) {
    c.navOrder.forEach((navId, idx) => {
      rules.push(`
        ${R} .pa-tabs button[data-nav="${navId}"] {
          order: ${idx + 1} !important;
        }
      `);
    });
    rules.push(`
      ${R} .pa-tabs .pa-navgl {
        display: none !important;
      }
    `);
  }

  // 3.5 功能页面与二级页签自选开关（放在导航规则之后，确保 display: none !important 覆盖显示规则）
  if (c.hiddenModules.length > 0) {
    for (const modId of c.hiddenModules) {
      rules.push(`
        ${R} .pa-tabs button[data-nav="${modId}"],
        ${R} .pa-subnav button[data-m="${modId}"] {
          display: none !important;
        }
      `);
    }
    if (WORK_MODULE_IDS.every((id) => c.hiddenModules.includes(id))) {
      rules.push(`
        ${R} .pa-tabs > .pa-navgl:nth-of-type(1) {
          display: none !important;
        }
      `);
    }
    if (TOOL_MODULE_IDS.every((id) => c.hiddenModules.includes(id))) {
      rules.push(`
        ${R} .pa-tabs > .pa-navgl:nth-of-type(2),
        ${R} .pa-tabs button[data-nav="more"],
        ${R} .pa-subnav.pa-subnav-more {
          display: none !important;
        }
      `);
    }
  }

  if (c.hiddenSubtabs.length > 0) {
    for (const subId of c.hiddenSubtabs) {
      const modId = PAGE_TO_MODULE[subId];
      if (!modId || c.hiddenModules.includes(modId)) continue;
      rules.push(`
        ${R} .pa-subnav button[data-tab="${subId}"] {
          display: none !important;
        }
      `);
    }
  }

  if (c.hideHeaderBackup) {
    rules.push(`
      ${R} .pa-top .pa-backup-btn {
        display: none !important;
      }
    `);
  }
  if (c.hideTokenBar) {
    rules.push(`
      ${R} .pa-tkbar {
        display: none !important;
      }
    `);
  }

  // 4. 顶栏与二级页签样式
  if (c.headerCompact) {
    rules.push(`
      ${R} .pa-top {
        min-height: 42px !important;
        padding-top: 2px !important;
        padding-bottom: 2px !important;
      }
      ${R} .pa-top .pa-kicker {
        display: none !important;
      }
      ${R} .pa-top .pa-title {
        font-size: var(--pa-fs-l) !important;
      }
    `);
  }
  if (c.headerAlign === "center") {
    rules.push(`
      ${R} .pa-top .pa-head-t {
        align-items: center !important;
        text-align: center !important;
      }
    `);
  }

  if (c.subnavAlign === "center") {
    rules.push(`
      ${R} .pa-subnav {
        justify-content: center !important;
      }
    `);
  } else if (c.subnavAlign === "stretch") {
    rules.push(`
      ${R} .pa-subnav button[role="tab"] {
        flex: 1 1 0 !important;
        text-align: center !important;
        justify-content: center !important;
      }
    `);
  }

  if (c.subnavStyle === "pills") {
    rules.push(`
      ${R} .pa-subnav {
        padding-top: 5px !important;
        padding-bottom: 5px !important;
        gap: 6px !important;
      }
      ${R} .pa-subnav .subnav-ink,
      ${R} .pa-subnav button.on::after {
        display: none !important;
      }
      ${R} .pa-subnav button[role="tab"] {
        min-height: 32px !important;
        padding: 0 14px !important;
        border-radius: 999px !important;
        background: var(--pa-card) !important;
        color: var(--pa-dim) !important;
      }
      ${R} .pa-subnav button[role="tab"].on {
        background: var(--pa-thread) !important;
        color: var(--pa-on-accent) !important;
        font-weight: 700 !important;
      }
    `);
  } else if (c.subnavStyle === "segmented") {
    rules.push(`
      ${R} .pa-subnav {
        padding: 4px 12px !important;
        gap: 2px !important;
        background: var(--pa-card) !important;
      }
      ${R} .pa-subnav .subnav-ink,
      ${R} .pa-subnav button.on::after {
        display: none !important;
      }
      ${R} .pa-subnav button[role="tab"] {
        min-height: 32px !important;
        padding: 0 14px !important;
        border-radius: ${Math.max(4, c.radiusScale - 2)}px !important;
      }
      ${R} .pa-subnav button[role="tab"].on {
        background: var(--pa-tint) !important;
        color: var(--pa-text) !important;
        font-weight: 700 !important;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1), 0 0 0 1px var(--pa-line) !important;
      }
    `);
  }

  // 5. 页面内工具栏置顶 vs 置底
  if (c.toolbarPosition === "bottom") {
    rules.push(`
      ${R} .pa-page > .pa-toolbar {
        order: 10 !important;
        border-top: 1px solid var(--pa-line) !important;
        border-bottom: 0 !important;
        background: color-mix(in srgb, var(--pa-tint) 95%, var(--pa-card)) !important;
        padding-bottom: calc(8px + var(--pa-sab, 0px)) !important;
      }
      ${R} .pa-page > .pa-scroll {
        order: 1 !important;
      }
    `);
  }

  // 单页与全局分别命中，避免单列页面继承全局双列的边框与间距。
  function layoutRules(R,c){
    // 6. 条目行高、行距、内边距、行内 6 大部件顺序与显隐
    const rowOrderMap = {};
    c.rowOrder.forEach((partId, idx) => {
      rowOrderMap[partId] = idx + 1;
    });

    rules.push(`
      ${R} .pa-row {
        min-height: ${c.rowHeight}px !important;
        padding-left: ${c.rowPaddingX}px !important;
        padding-right: ${c.rowPaddingX}px !important;
        ${c.rowGap > 0 ? `margin-bottom: ${c.rowGap}px !important; border-radius: ${Math.min(8, c.radiusScale)}px !important;` : ""}
      }
      ${R} .pa-gbody > .pa-row {
        padding-left: ${c.rowPaddingX + c.groupIndent}px !important;
        padding-right: ${c.rowPaddingX}px !important;
      }
      ${R} .pa-row .pa-name {
        font-weight: ${c.entryFontWeight} !important;
        ${c.entryNameWrap === "wrap" ? "white-space: normal !important; overflow: visible !important; text-overflow: clip !important; word-break: break-word !important; line-height: 1.35 !important;" : ""}
      }
      ${R} .pa-row .pa-nameline {
        ${c.entryNameWrap === "wrap" ? "flex-wrap: wrap !important; align-items: flex-start !important;" : ""}
      }
      ${R} .pa-ghead .pa-gname {
        font-weight: ${c.groupFontWeight} !important;
      }
      ${R} .pa-row > .pa-handle { order: ${rowOrderMap.handle ?? 1} !important; }
      ${R} .pa-row > .pa-check { order: ${rowOrderMap.check ?? 2} !important; }
      ${R} .pa-row > .pa-namebox { order: ${rowOrderMap.name ?? 3} !important; }
      ${R} .pa-row > .pa-tk { order: ${rowOrderMap.tk ?? 4} !important; }
      ${R} .pa-row > .pa-peek { order: ${rowOrderMap.peek ?? 5} !important; }
      ${R} .pa-row > .pa-switch { order: ${rowOrderMap.switch ?? 6} !important; }
    `);

    for (const hiddenId of c.rowHidden) {
      const part = ROW_PARTS.find((p) => p.id === hiddenId);
      if (part && part.id !== "name") {
        rules.push(`
          ${R} .pa-row > ${part.selector} {
            display: none !important;
          }
        `);
      }
    }

    // 条目内标签位置
    if (c.badgePosition === "right") {
      rules.push(`
        ${R} .pa-row .pa-nameline {
          width: 100% !important;
        }
        ${R} .pa-row .pa-nameline > .pa-badges {
          margin-left: auto !important;
        }
      `);
    } else if (c.badgePosition === "newline") {
      rules.push(`
        ${R} .pa-row .pa-nameline {
          flex-wrap: wrap !important;
        }
        ${R} .pa-row .pa-nameline > .pa-name {
          flex-basis: 100% !important;
        }
        ${R} .pa-row .pa-nameline > .pa-badges {
          max-width: 100% !important;
          margin-top: 2px !important;
        }
      `);
    } else if (c.badgePosition === "hidden") {
      rules.push(`
        ${R} .pa-row .pa-badges {
          display: none !important;
        }
      `);
    }

    // 7. 分组框视觉样式
    if (c.groupStyle === "stitch") {
      rules.push(`
        ${R} .pa-group {
          margin: ${c.groupGap}px ${c.pagePaddingX}px !important;
          border: 0 !important;
          border-radius: ${c.groupRadius}px !important;
          background: transparent !important;
          padding-left: 8px !important;
          position: relative !important;
          overflow: visible !important;
        }
        ${R} .pa-group::before {
          content: "" !important;
          display: block !important;
          position: absolute !important;
          left: 0 !important;
          top: 6px !important;
          bottom: 6px !important;
          border-left: 2.5px dashed var(--pa-thread) !important;
          opacity: 0.85 !important;
        }
        ${R} .pa-group.pa-goff::before {
          border-left-color: var(--pa-dim) !important;
        }
        ${R} .pa-group > .pa-ghead {
          background: var(--pa-card) !important;
          border-radius: ${Math.max(4, c.groupRadius)}px !important;
          border-bottom: 0 !important;
        }
      `);
    } else if (c.groupStyle === "flat") {
      rules.push(`
        ${R} .pa-group {
          margin: ${c.groupGap}px ${c.pagePaddingX}px !important;
          border: 0 !important;
          border-radius: ${c.groupRadius}px !important;
          background: var(--pa-card) !important;
        }
        ${R} .pa-group:not(.pa-collapsed) > .pa-ghead {
          border-bottom: 1px solid color-mix(in srgb, var(--pa-line) 50%, transparent) !important;
        }
      `);
    } else if (c.groupStyle === "minimal") {
      rules.push(`
        ${R} .pa-group {
          margin: ${c.groupGap}px 0 !important;
          border: 0 !important;
          border-radius: 0 !important;
          background: transparent !important;
        }
        ${R} .pa-group > .pa-ghead {
          border-bottom: 1.5px solid var(--pa-line-strong, var(--pa-line)) !important;
          background: transparent !important;
          padding-left: ${c.pagePaddingX}px !important;
          padding-right: ${c.pagePaddingX}px !important;
        }
        ${R} .pa-gbody > .pa-row:last-child {
          border-bottom: 1px solid var(--pa-line) !important;
        }
      `);
    } else {
      rules.push(`
        ${R} .pa-group {
          margin: ${c.groupGap}px ${c.pagePaddingX}px !important;
          border-radius: ${c.groupRadius}px !important;
        }
      `);
    }

    // 8. 双列网格排布
    if (c.listColumns === 2) {
      const isNarrowStage = inStage && stageWidth > 0 && stageWidth < 600;
      if (!isNarrowStage) {
        rules.push(`
          ${R} .pa-group:not(.pa-collapsed) > .pa-gbody,
          ${R} .pa-loose {
            display: grid !important;
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: ${Math.max(6, c.rowGap)}px 10px !important;
            padding: 8px !important;
          }
          ${R} .pa-group > .pa-gbody > .pa-slot,
          ${R} .pa-group > .pa-gbody > .pa-gempty,
          ${R} .pa-group > .pa-gbody > .pa-insert-mark {
            grid-column: 1 / -1 !important;
          }
          ${R} .pa-row {
            border: 1px solid var(--pa-line) !important;
            border-radius: ${Math.max(6, c.radiusScale)}px !important;
            background: var(--pa-tint) !important;
          }
          ${R} .pa-plan-sites {
            display: grid !important;
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: ${c.cardGap}px !important;
          }
          ${R} .pa-plan-sites > .pa-row-head {
            grid-column: 1 / -1 !important;
          }
          ${R} .pa-plan-sites .pa-sitecard {
            margin-bottom: 0 !important;
          }
          @media ${inStage ? "not all" : "(max-width: 599px)"} {
            ${R} .pa-group:not(.pa-collapsed) > .pa-gbody,
            ${R} .pa-loose,
            ${R} .pa-plan-sites {
              grid-template-columns: minmax(0, 1fr) !important;
            }
          }
        `);
      }
    }

    // 9. 页面左右边距、内容最大列宽、卡片间距、开关尺寸
    if (c.pagePaddingX !== DEFAULT_DIY_CONFIG.pagePaddingX) {
      rules.push(`
        ${R} .pa-scroll,
        ${R} .pa-toolbar {
          padding-left: ${c.pagePaddingX}px !important;
          padding-right: ${c.pagePaddingX}px !important;
        }
      `);
    }

    if (c.contentMaxWidth > 0) {
      rules.push(`
        ${R} .pa-scroll > *,
        ${R} .pa-page > .pa-toolbar {
          max-width: ${c.contentMaxWidth}px !important;
          margin-left: auto !important;
          margin-right: auto !important;
        }
      `);
    }

  }
  const overrides=[];
  for(const page of Object.keys(pages)){
    const patch={};
    for(const k in pageFields)if(c.beauty[page+"."+k]!=null)patch[k]=c.beauty[page+"."+k];
    if(!Object.keys(patch).length)continue;
    const scope='[data-pa-page-key="'+page+'"]';
    overrides.push(scope);
    layoutRules(R+scope,{...c,...patch});
    if(patch.rowHeight)rules.push(R+scope+'{--pa-row-h:'+patch.rowHeight+'px!important}');
  }
  layoutRules(R+(overrides.length?":where(:not("+overrides.join(",")+"))":""),c);

  if (c.cardGap !== DEFAULT_DIY_CONFIG.cardGap) {
    rules.push(`
      ${R} .pa-card,
      ${R} .pa-plan-schemes .pa-sgroup,
      ${R} .pa-plan-sites .pa-sitecard {
        margin-bottom: ${c.cardGap}px !important;
      }
    `);
  }

  if (c.switchScale !== 100) {
    const sc = (c.switchScale / 100).toFixed(2);
    rules.push(`
      ${R} .pa-switch,
      ${R} .pa-switch-s {
        transform: scale(${sc}) !important;
        transform-origin: center right !important;
      }
    `);
  }

  rules.push(beautyCss(c.beauty,R,NAV_ITEMS));
  // 10. 玩家自定义附加 CSS
  if (c.customCss && c.customCss.trim()) {
    rules.push(`\n/* --- 玩家自定义 CSS --- */\n${c.customCss}`);
  }

  return rules.join("\n");
}

export function decodeDiyShare(text) {
  const parsed = decodeLayoutShare(text);
  return parsed.single || parsed;
}

// Schema v2。分享时只带布局，避免把用户的历史记录一起分享。
export const DEVICE_MEDIA = {
  phone: "(max-width: 719px)",
  tablet: "(min-width: 720px) and (max-width: 1023px)",
  desktop: "(min-width: 1024px)"
};
export const DEFAULT_DIY_STORE_V2 = {
  schemaVersion: 2, enabled: true, updatedAt: 0, configUpdatedAt: 0,
  useDeviceProfiles: false, ttMode: "auto", activeFavoriteId: null,
  profiles: {common: DEFAULT_DIY_CONFIG, phone:null, tablet:null, desktop:null},
  favorites: [], historySnapshots: []
};
export const deviceFor = width => width < 720 ? "phone" : width < 1024 ? "tablet" : "desktop";
export function profileFor(store, width) {
  return (store.useDeviceProfiles && store.profiles[deviceFor(width)]) || store.profiles.common;
}
export function layoutOf(store) {
  return structuredClone({useDeviceProfiles:store.useDeviceProfiles, profiles:store.profiles});
}
export function parseLayout(data, internal = false) {
  if (!data?.profiles?.common || typeof data.useDeviceProfiles !== "boolean") throw Error("设备布局结构不完整");
  const profiles = {};
  if (!internal && Object.keys(data.profiles).some(k=>!Object.hasOwn(DEFAULT_DIY_STORE_V2.profiles,k)))
    throw Error("配置包包含未知设备");
  for (const key of Object.keys(DEFAULT_DIY_STORE_V2.profiles)) {
    let cfg = data.profiles[key];
    if (cfg == null && key !== "common") { profiles[key] = null; continue; }
    if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) throw Error("设备配置无效");
    if (internal) {
      cfg = Object.fromEntries(Object.entries(cfg).filter(([k])=>KNOWN_DIY_KEYS.has(k)));
      if (cfg.beauty) cfg.beauty=Object.fromEntries(Object.entries(cfg.beauty).filter(([k])=>Object.hasOwn(BEAUTY,k)));
      if (!Object.keys(cfg).length) throw Error("未识别存储字段");
    }
    profiles[key] = validateAndDecodeDiyShare("MCD-DIY-V1:" + JSON.stringify(cfg));
  }
  return { useDeviceProfiles:data.useDeviceProfiles, profiles };
}
export function decodeLayoutShare(text) {
  let data;
  try { data = JSON.parse(text.trim().replace(/^MCD-DIY-V2:/,"")); } catch { /* 下方统一由单配置解析器报告错误 */ }
  if (data?.type === "mcdonalds-diy-config" && data.version === 2 && data.config?.profiles) data = data.config;
  if (data?.profiles) {
    if (data.schemaVersion !== 2 || Object.keys(data).some(k=>!["schemaVersion","profiles","useDeviceProfiles"].includes(k)))
      throw Error("设备配置版本或字段不支持");
    return parseLayout(data);
  }
  return { single: validateAndDecodeDiyShare(text) };
}
export const MCD_DOM_CONTRACT = {
  minVersion:"2.15.21",
  required: {"#mcd-root":"面板根节点",".pa-shell":"页面外壳",".pa-tabs":"主导航",".pa-top":"顶栏",".pa-subnav":"子页签","[data-pa-page-key]":"页面路由"},
  optional: {".pa-row":"行内排序",".pa-group":"分组排版"}
};
export function inspectContract(root, version) {
  const missing = [];
  for (const [selector,label] of Object.entries(MCD_DOM_CONTRACT.required)) {
    const found = selector.startsWith(".") ? root?.querySelector(selector) : root?.matches(selector==="#mcd-root"?"#mcd-root,#pa-root":selector);
    if (!found) missing.push(label+"未命中");
  }
  const degraded = missing.length>0;
  if (root?.dataset.paPageKey==="organize") {
    for (const [sel,label] of Object.entries(MCD_DOM_CONTRACT.optional)) {
      if (!root.querySelector(sel)) missing.push(label+"未命中（可能为空列表）");
    }
  }
  if (version && version.localeCompare(MCD_DOM_CONTRACT.minVersion, undefined, {numeric:true})<0) missing.push("本体版本低于 "+MCD_DOM_CONTRACT.minVersion);
  return {degraded, missing};
}
