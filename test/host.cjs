const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
(async()=>{
 const b=await chromium.launch({executablePath:process.env.PW_CHROME});
 try {
  const p=await b.newPage({viewport:{width:1400,height:900}});
  const errors=[];
  p.on("pageerror",err=>errors.push(err.message));
  p.setDefaultTimeout(5000);
  await p.route("**/diy/*",r=>r.fulfill({path:path.join(__dirname,"..",path.basename(r.request().url())),contentType:"text/javascript"}));
  await p.route("**/scripts/user.js",r=>r.fulfill({body:'export const getCurrentUserHandle=()=>"real-user"',contentType:"text/javascript"}));
  await p.route("**/script.js",r=>r.fulfill({body:'export function saveSettings(){if(!window.allowImmediate)throw Error();window.immediate++}',contentType:"text/javascript"}));
  await p.goto(process.env.HOST_URL||"http://127.0.0.1:8765/test/site/index.html");
  await p.waitForFunction(()=>window.__mcdonalds?.open);
  await p.evaluate(async()=>{
    window.host=window.__mcdonalds;
    delete window.__mcdonalds;
    window.immediate=0;
    const c=SillyTavern.getContext();
    if(c.saveSettings) throw Error("默认宿主不应提供 saveSettings");
    c.saveSettingsDebounced=()=>{clearTimeout(window.delay);window.delay=setTimeout(()=>window.saved=structuredClone(c.extensionSettings.mcdonalds_diy),80)};
    await import("/diy/index.js");
  });
  assert.match(await p.innerText("[data-diy-conn-badge]"),/未检测/);
  await p.evaluate(()=>{window.__mcdonalds=window.host});
  await p.waitForFunction(()=>document.querySelector("[data-diy-conn-badge]").textContent.includes("已连接"));
  assert.equal(await p.locator("#mcd-root").count(),0);
  await p.evaluate(()=>__mcdDiy.openSandbox({tab:"type"}));
  await p.evaluate(()=>{
    Object.defineProperty(document,"activeElement",{configurable:true,get:()=>null});
    visualViewport.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new KeyboardEvent("keydown",{key:"a"}));
    delete document.activeElement;
  });
  const css="#mcd-root .pa-row { color:green }";
  await p.fill("#diy-custom-css-input",css.slice(0,10));
  assert.equal(await p.isEnabled("#diy-undo-btn"),true);
  await p.fill("#diy-custom-css-input",css);
  assert.equal(await p.evaluate(()=>document.activeElement.id),"diy-custom-css-input");
  await p.click("#diy-undo-btn");
  assert.equal(await p.inputValue("#diy-custom-css-input"),"");
  await p.click("#diy-redo-btn");
  assert.equal(await p.inputValue("#diy-custom-css-input"),css);
  await p.evaluate(async()=>{
    __mcdDiy.closeSandbox();
    await __mcdDiy.setEnabled(false);
    await __mcdDiy.openSandbox({tab:"type"});
  });
  assert.equal(await p.inputValue("#diy-custom-css-input"),css);
  assert.ok(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.endsWith(":real-user"))));
  await p.waitForFunction(()=>window.saved?.enabled===false); // 等待上一次开关保存完成，隔离下一次防抖回调。
  await p.evaluate(()=>{window.saved=null;Storage.prototype.setItem=()=>{throw new DOMException("full","QuotaExceededError")}});
  await p.click("#diy-sync-btn");
  await p.waitForFunction(()=>window.saved);
  assert.equal(await p.evaluate(()=>saved.profiles.common.customCss),css);
  await p.evaluate(()=>{window.allowImmediate=true;window.dispatchEvent(new Event("pagehide"))});
  assert.equal(await p.evaluate(()=>window.immediate),1);
  await p.evaluate(()=>{
    Object.defineProperty(document,"visibilityState",{configurable:true,value:"hidden"});
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.visibilityState;
  });
  assert.equal(await p.evaluate(()=>window.immediate),2);
  await p.evaluate(()=>__mcdDiy.setEnabled(false));
  assert.equal(await p.evaluate(()=>window.immediate),3);
  assert.deepEqual(errors,[]);
  console.log("PASS 连接竞态、空焦点、行内 CSS、草稿保护、账号隔离、延迟保存、页面退出与立即保存");
 }finally{await b.close()}
})()
