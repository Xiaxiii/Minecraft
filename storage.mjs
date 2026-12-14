import { DEFAULT_DIY_STORE_V2, parseLayout, layoutOf, KNOWN_DIY_KEYS, DIY_ENABLED_KEY, DIY_STORAGE_KEY, DIY_DRAFT_KEY, decodeDiyShare, normalizeDiyConfig } from "./core.mjs";

const namespace = "mcdonalds_diy";
const context = () => globalThis.SillyTavern?.getContext?.();
async function hostModule(path) {
  if (typeof document === "undefined") return null;
  try { return await import(new URL(path, document.baseURI).href); }
  catch { return null; }
}
const users = await hostModule("scripts/user.js");
let immediate, queued = false;
async function saveHost(c) {
  immediate ||= (await hostModule("script.js"))?.saveSettings;
  for (const save of [immediate, c.saveSettings?.bind(c)]) {
    if (!save) continue;
    try {
      if (await save() !== false) {
        queued = false;
        return "server";
      }
    } catch { /* 立即保存不可用时使用酒馆提供的防抖入口 */ }
  }
  if (!c.saveSettingsDebounced || await c.saveSettingsDebounced() === false) throw new Error("酒馆保存不可用");
  queued = true;
  return "queued";
}
export function bindFlush() {
  const flush = () => {
    if (!queued) return;
    const c = context();
    const save = immediate || c?.saveSettings?.bind(c);
    if (save) {
      try { Promise.resolve(save()).catch(()=>{}); } catch { /* 已排队的防抖任务仍有效 */ }
    } else if (c?.saveSettingsDebounced?.flush) c.saveSettingsDebounced.flush();
    else hostModule("script.js").then(m => m?.saveSettings?.()).catch(()=>{});
  };
  const hidden = () => { if (document.visibilityState === "hidden") flush(); };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", hidden);
  return () => {
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", hidden);
  };
}
function knownConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("无效配置");
  const known = Object.fromEntries(Object.entries(config).filter(([k]) => KNOWN_DIY_KEYS.has(k)));
  return decodeDiyShare(JSON.stringify(known));
}
function key(base) {
  const c = context();
  let current;
  try { current = users?.getCurrentUserHandle?.(); } catch {}
  const handle = current || c?.getCurrentUserHandle?.() || c?.user?.handle || c?.userHandle || c?.currentUser?.handle;
  return handle ? base + ":" + handle : base;
}
function reason(e) {
  return ({ QuotaExceededError: "本机存储空间已满", SecurityError: "浏览器禁止使用本机存储" })[e?.name] || e?.message || "存储不可用";
}
function localWrite(base, value) {
  try {
    const k = key(base);
    localStorage.setItem(k, value);
    if (localStorage.getItem(k) !== value) throw new Error("本机保存回读不一致");
    return { ok: true, persistedTo: ["local"], error: null };
  } catch (e) {
    return { ok: false, persistedTo: [], error: reason(e) };
  }
}
export const STORE_KEY = "mcdonalds:diy:synced:v2";
export const DRAFT_KEY = "mcdonalds:diy:draft:v2";
const journal = "mcdonalds:diy:pending:v2";
let last = structuredClone(DEFAULT_DIY_STORE_V2);
let warning = "", recovery = null;
export const recoveryInfo = (includeBackup=true) => ({warning, backup:includeBackup ? structuredClone(recovery) : null});
function readLocal(base, legacy = false) {
  try {
    const k = key(base);
    const value = localStorage.getItem(k);
    if (value !== null || !legacy || k === base) return value;
    // 未分账号的旧键仅允许首个迁移账号读取，保留原值作只读备份。
    const ownerKey = base + ":migrated-owner";
    const owner = localStorage.getItem(ownerKey);
    if (owner && owner !== k) return null;
    const old = localStorage.getItem(base);
    if (old !== null && !owner) localStorage.setItem(ownerKey,k);
    return old;
  } catch { return null; }
}
function asStore(input) {
  if (input?.profiles) return structuredClone(input);
  const store = structuredClone(DEFAULT_DIY_STORE_V2);
  store.profiles.common = normalizeDiyConfig(input);
  return store;
}
function valid(data) {
  try {
    if (!data || !Number.isSafeInteger(data.updatedAt) || data.updatedAt < 0 || typeof data.enabled !== "boolean") return null;
    const store = data.profiles ? {...structuredClone(DEFAULT_DIY_STORE_V2),...parseLayout(data,true)} : asStore(knownConfig(data.config));
    store.enabled = data.enabled;
    store.updatedAt = data.updatedAt;
    store.configUpdatedAt = Number.isSafeInteger(data.configUpdatedAt) ? data.configUpdatedAt : data.updatedAt;
    if (["auto","on","off"].includes(data.ttMode)) store.ttMode=data.ttMode;
    for(const f of Array.isArray(data.favorites)?data.favorites.slice(0,20):[]){
      if(!f || typeof f.id!=="string" || !f.id || typeof f.name!=="string")continue;
      try{
        const config=f.config?.profiles?parseLayout(f.config,true):layoutOf(asStore(knownConfig(f.config)));
        store.favorites.push({id:f.id,name:f.name.slice(0,32),updatedAt:f.updatedAt,config});
      }catch{warning="部分收藏损坏，已跳过"}
    }
    if (typeof data.activeFavoriteId==="string") store.activeFavoriteId=data.activeFavoriteId;
    for (const snap of (Array.isArray(data.historySnapshots) ? data.historySnapshots : [])) {
      if (store.historySnapshots.length===20) break;
      if (!Number.isSafeInteger(snap?.createdAt) || typeof snap.label!=="string" || typeof snap.summary!=="string") continue;
      try {
        const config = snap.config?.profiles ? parseLayout(snap.config,true) : layoutOf(asStore(knownConfig(snap.config)));
        store.historySnapshots.push({...snap,config});
      } catch { warning = "部分历史记录损坏，已跳过"; }
    }
    return store;
  } catch { return null; }
}
function load(base, oldKey, enabled=true) {
  let raw = readLocal(base);
  if (raw===null && oldKey) raw=readLocal(oldKey,true);
  if (raw===null) return null;
  try {
    const obj=JSON.parse(raw);
    const store=valid(obj?.profiles || obj?.config ? {...obj,enabled:obj.enabled ?? enabled} : {config:obj,enabled,updatedAt:0});
    if (store) return store;
  } catch { /* 下方统一报告 */ }
  warning="本机配置损坏，已忽略异常副本";
  return null;
}
export function readSettings() {
  warning="";
  const c=context();
  const raw=c?.extensionSettings?.[namespace];
  const server=valid(raw);
  if (raw && !server) warning="酒馆配置损坏，已尝试本机副本";
  const local=load(STORE_KEY,DIY_STORAGE_KEY,readLocal(DIY_ENABLED_KEY,true)!=="0");
  const best=server && (!local || server.updatedAt>=local.updatedAt) ? server : local;
  last=structuredClone(best || DEFAULT_DIY_STORE_V2);
  const draft=load(DRAFT_KEY,DIY_DRAFT_KEY);
  const pending=load(journal);
  recovery=null;
  if (pending && (!best || pending.updatedAt>=best.updatedAt)) {
    recovery=pending;
    warning="检测到未完成同步的本地备份，是否恢复？";
  } else if (server && local && JSON.stringify(layoutOf(local))!==JSON.stringify(layoutOf(server))) {
    recovery=local.updatedAt>server.updatedAt ? server : local;
    warning="酒馆与本机布局不一致，已用较新方案，可恢复另一份";
  } else if (warning) recovery=draft || best;
  if (best && (!local || !readLocal(STORE_KEY))) localWrite(STORE_KEY,JSON.stringify(best));
  if (draft && !readLocal(DRAFT_KEY)) localWrite(DRAFT_KEY,JSON.stringify(draft));
  if (best && c?.extensionSettings && (!raw || (server && !raw.profiles))) {
    c.extensionSettings[namespace]=structuredClone(best);
    // 迁移不阻塞入口，优先沿用宿主防抖队列。
    try {
      if (c.saveSettingsDebounced) {
        const result=c.saveSettingsDebounced();
        queued=result!==false;
        Promise.resolve(result).catch(()=>{});
      }
      else saveHost(c).catch(()=>{});
    } catch { /* 保留本地副本 */ }
  }
  return structuredClone(last);
}
export function readDraft(fallback) {
  const draft=load(DRAFT_KEY,DIY_DRAFT_KEY);
  if (!draft || draft.updatedAt<last.configUpdatedAt) return structuredClone(fallback);
  return fallback?.profiles ? draft : draft.profiles.common;
}
export function writeDraft(input) {
  const draft=input?.profiles ? {...input} : asStore(input);
  draft.updatedAt=Math.max(Date.now(),last.updatedAt);
  return localWrite(DRAFT_KEY,JSON.stringify(draft));
}
export async function persist(input, enabled = true) {
  const data=asStore(input);
  data.enabled=enabled;
  data.updatedAt=Math.max(Date.now(),last.updatedAt+1);
  data.configUpdatedAt=JSON.stringify(layoutOf(last))===JSON.stringify(layoutOf(data)) ? last.configUpdatedAt : data.updatedAt;
  data.historySnapshots=data.historySnapshots.slice(0,20);
  const json=JSON.stringify(data);
  localWrite(journal,json);
  const local=localWrite(STORE_KEY,json);
  const persistedTo = [...local.persistedTo];
  const errors = local.ok ? [] : [local.error];
  const c = context();
  let pending = false;
  if (c?.extensionSettings) {
    const settings = c.extensionSettings;
    const old = settings[namespace];
    try {
      const verify = () => {
        if (settings[namespace] !== data || JSON.stringify(settings[namespace]) !== json) throw new Error("酒馆设置回读不一致");
      };
      settings[namespace] = data;
      verify();
      const status = await saveHost(c);
      pending = status === "queued";
      verify();
      if (!pending) persistedTo.push("server");
    } catch (e) {
      if (!pending && settings[namespace] === data) {
        if (old === undefined) delete settings[namespace];
        else settings[namespace] = old;
      }
      errors.push(reason(e));
    }
  }
  if (persistedTo.length || pending) {
    last=structuredClone(data);
    warning="";
    recovery=null;
    try { localStorage.removeItem(key(journal)); } catch {}
  }
  return { ok: pending || !!persistedTo.length, persistedTo, pending, store:structuredClone(data), error: errors.join("；") || null };
}

// 将失败状态与配置相等分开判断，防止点击相同方案时把失败误报为成功。
export function isDraftSynced(draft, synced, result) {
  return result?.ok !== false && JSON.stringify(draft) === JSON.stringify(synced);
}
