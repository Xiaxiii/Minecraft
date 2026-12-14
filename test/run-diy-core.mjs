import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  compileDiyCss,deviceFor,layoutOf, DIY_PRESETS, MODULE_DEFS, DIY_STORAGE_KEY, applyPresetTemplate, normalizeDiyConfig,
  encodeDiyShare, decodeDiyShare, getVisiblePages, resolveFallbackPage, isPageVisible
} from "../core.mjs";
import {STORE_KEY,DRAFT_KEY,recoveryInfo,isDraftSynced, persist, readSettings, readDraft, writeDraft} from "../storage.mjs";
const json = file => JSON.parse(readFileSync(new URL("../"+file,import.meta.url)));
const manifest = json("manifest.json");
assert.equal(manifest.version, json("package.json").version);
const entry = readFileSync(new URL("../index.js",import.meta.url),"utf8");
assert.ok(entry.includes('const EXT_VERSION = "' + manifest.version + '"'));
assert.ok(entry.includes(manifest.homePage));
const defaults = normalizeDiyConfig();
for (const p of DIY_PRESETS) {
  const c = applyPresetTemplate(p.id);
  assert.deepEqual(decodeDiyShare(encodeDiyShare(c)), c);
}
for (const bad of [{},{foo:"bar"},{prompts:[]},{spec:"chara_card_v2"},{entries:{}},{findRegex:".*"},
    [1,2,3],{rowHeight:"tall"},{rowHeight:500},{navPosition:"bad"},{hiddenModules:[2]},{hiddenModules:1},
    {listColumns:"2"},{headerCompact:0},{customCss:42},{type:"mcdonalds-diy-config",version:1,config:{oops:1}}])
  assert.throws(()=>decodeDiyShare(JSON.stringify(bad)),/[一-龥]/);
for (const ok of ["MCD-DIY-V1:{}","MCD-DIY-V2:{}",'{"type":"mcdonalds-diy-config","version":1,"config":{}}'])
  assert.deepEqual(decodeDiyShare(ok),defaults);
console.log("版本、6 套方案、导入校验通过");
const store = new Map();
const local = {getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
Object.defineProperty(globalThis,"localStorage",{configurable:true,value:local});
const custom = normalizeDiyConfig({rowHeight:42});
const old = JSON.stringify({...custom, futureField:true});
local.setItem(DIY_STORAGE_KEY,old);
const ctx = {userHandle:"A",extensionSettings:{},saveSettingsDebounced(){}};
globalThis.SillyTavern = {getContext:()=>ctx};
assert.deepEqual(readSettings().profiles.common,custom);
assert.equal(local.getItem(DIY_STORAGE_KEY),old);
assert.ok(store.has(STORE_KEY+":A"));
ctx.userHandle="B";
ctx.extensionSettings={};
assert.deepEqual(readSettings().profiles.common,defaults);
assert.deepEqual((await persist(custom,false)).persistedTo,["local"]);
store.clear();
assert.equal(readSettings().enabled,false);
assert.ok(store.has(STORE_KEY+":B"));
ctx.extensionSettings.mcdonalds_diy.updatedAt=1;
ctx.extensionSettings.mcdonalds_diy.profiles.common=defaults;
assert.deepEqual(readSettings().profiles.common,custom);
assert.ok(recoveryInfo().backup);
assert.ok(writeDraft(defaults).ok);
const edited=JSON.parse(local.getItem(DRAFT_KEY+":B"));
edited.profiles.common.future="yes";
local.setItem(DRAFT_KEY+":B",JSON.stringify(edited));
await persist(custom,true);
assert.deepEqual(readDraft(custom),defaults);
const updated=readSettings();
updated.useDeviceProfiles=true;
updated.profiles.phone=custom;
updated.profiles.tablet=normalizeDiyConfig({rowHeight:49});
updated.profiles.desktop=normalizeDiyConfig({rowHeight:52});
assert.deepEqual(decodeDiyShare(encodeDiyShare(updated)),layoutOf(updated));
assert.deepEqual([719,720,1023,1024].map(deviceFor),["phone","tablet","tablet","desktop"]);
const css=compileDiyCss(updated);
for(const br of [719,720,1023,1024])assert.ok(css.includes(br+"px"));
local.setItem(STORE_KEY+":B","{");
assert.equal(readSettings().schemaVersion,2);
assert.match(recoveryInfo().warning,/损坏/);
local.setItem=()=>{throw new DOMException("满","QuotaExceededError")};
const pending=await persist(defaults);
assert.ok(pending.pending && pending.ok);
assert.deepEqual(pending.persistedTo,[]);
assert.deepEqual(ctx.extensionSettings.mcdonalds_diy.profiles.common,defaults);
delete globalThis.SillyTavern;
const failed = await persist(custom);
assert.equal(failed.ok,false);
assert.equal(isDraftSynced(custom,custom,failed),false);
assert.equal(writeDraft(custom).ok,false);
local.setItem=()=>{};
assert.equal((await persist(custom)).ok,false);
console.log("存储迁移、用户隔离、双层读写、配额与回读失败通过");
const mods=MODULE_DEFS.map(m=>m.id), subs=MODULE_DEFS.flatMap(m=>m.subtabs.map(s=>s.id));
const pages=MODULE_DEFS.flatMap(m=>m.pages);
const mask=(list,n)=>list.filter((_,i)=>n & (1<<i));
let count=0;
for(let i=0;i<2**mods.length;i++) for(let j=0;j<2**subs.length;j++) {
  const c=normalizeDiyConfig({hiddenModules:mask(mods,i), hiddenSubtabs:mask(subs,j)});
  assert.deepEqual(decodeDiyShare(encodeDiyShare(c)),c);
  assert.ok(getVisiblePages(c).length);
  for(const page of pages) assert.ok(isPageVisible(c,resolveFallbackPage(c,page)));
  count++;
}
console.log(count+" 种栏目与子页签组合往返及路由通过");
