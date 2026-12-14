import assert from "node:assert/strict";
import {contrast,background,checkContrast,pages,zoneFields,zones,palette} from "../beauty.mjs";
import {compileDiyCss,encodeDiyShare,decodeDiyShare,normalizeDiyConfig,isDefaultDiyConfig,BEAUTY,DEFAULT_DIY_STORE_V2,parseLayout} from "../core.mjs";
assert.equal(contrast("#000000","#ffffff"),21);
assert.equal(contrast("#808080","#808080"),1);
const colors={text:"#787878",dim:"#cccccc",card:"#ffffff",tint:"#ffffff"};
const {issues,fix}=checkContrast(colors);
assert.equal(issues.length,4);
assert.equal(checkContrast({...colors,...fix}).issues.length,0);
for(const s of ["https://example.org/a.png","http://example.org/a.jpg","data:image/png;base64,YQ==","linear-gradient(135deg, #123456, #fedcba)"])assert.ok(background(s));
for(const image of ["javascript:1","https://a/\");}body{color:red}","data:image/svg+xml,<svg/>","linear-gradient(red,url(x))","data:text/html,1","https://a/\\x","linear-gradient(#fff,#000);x{}"]){
 assert.equal(background(image),"");
 assert.throws(()=>decodeDiyShare(JSON.stringify({beauty:{image}})));
}
for(const beauty of [{"row.hidden":"true"},{"nav.preset":'";}'},{text:"red"},{opacity:101},{blur:-1},{"foo.rowHeight":31},{"books.listColumns":3}]){
 assert.throws(()=>decodeDiyShare(JSON.stringify({beauty})));
}
for(const z in zones)for(const k in zoneFields)assert.ok(BEAUTY[z+"."+k]);
const beauty={"nav.preset":"料理台",navMode:"icon",opacity:50,blur:9,tabBlur:12,"row.padding":10,"card.hidden":true};
for(const p in pages)beauty[p+".rowHeight"]=35;
for(const k in palette)beauty[k]="#123456";
const c=normalizeDiyConfig({beauty});
assert.ok(!isDefaultDiyConfig(c));
assert.match(encodeDiyShare(c),/^MCD-DIY-V2:/);
assert.deepEqual(decodeDiyShare(encodeDiyShare(c)),c);
assert.match(encodeDiyShare({rowHeight:42}),/^MCD-DIY-V1:/);
const css=compileDiyCss(c);
for(const p in pages)assert.ok(css.includes('#mcd-root[data-pa-page-key="'+p+'"]'));
for(const k in palette)assert.ok(css.includes("--pa-"+k+":#123456"));
assert.ok(css.includes("--pa-tint:#12345680"));
assert.match(css,/backdrop-filter:blur\(9px\)/);
const store=structuredClone(DEFAULT_DIY_STORE_V2);
store.useDeviceProfiles=true;
store.profiles.phone=c;
store.profiles.common.beauty.future=true;
assert.equal(parseLayout(store,true).profiles.common.beauty.future,undefined);
assert.match(compileDiyCss(store),/max-width: 719px[^]*--pa-tint:#12345680/);
console.log("PASS 美化字段、背景校验、单页样式、对比度、V1/V2 分享与分端编译");
