const {chromium}=require("playwright");
const path=require("node:path");
const assert=require("node:assert/strict");
const url=process.env.HOST_URL||"http://127.0.0.1:8765/test/site/index.html";
const wings=process.env.WINGS_JS||path.resolve(__dirname,"../../wings/index.js");
async function run(browser,host,width,height){
 const p=await browser.newPage({viewport:{width,height},hasTouch:width<1200,isMobile:width<1200});
 const errors=[];
 p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
 p.on("dialog",d=>d.accept());
 p.setDefaultTimeout(4500);
 const click=sel=>p.locator(sel).first().click();
 const shot=async id=>{if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,host+width+'-'+id+'.png')})};
 const wait=()=>p.waitForTimeout(300);
 const mobile=width<720;
 const field=k=>'[data-beauty="'+k+'"]';
 const change=async(k,v)=>p.locator(field(k)).evaluate((node,val)=>{
  node.value=val;node.dispatchEvent(new Event("change",{bubbles:true}));
 },v);
 const draft=()=>p.evaluate(()=>__mcdDiy.getDraftConfig());
 const root=host==="mcd"?"#mcd-root":"#pa-root";
 const tint=()=>p.locator(root).evaluate(el=>getComputedStyle(el).getPropertyValue("--pa-text").trim());
 try{
  await p.route("**/diy/*",r=>r.fulfill({path:path.join(__dirname,"..",path.basename(r.request().url())),contentType:"text/javascript"}));
  if(host!=="mcd")await p.route("**/wings.js",r=>r.fulfill({path:wings,contentType:"text/javascript"}));
  if(host==="wings")await p.route("**/index.js?*",r=>r.fulfill({path:wings,contentType:"text/javascript"}));
  await p.goto(url);
  if(host==="both")await p.evaluate(async()=>{await import("/wings.js")});
  await p.waitForFunction(h=>h==="mcd"?!!window.__mcdonalds:!!window.__presetAtelier,host);
  await p.evaluate(async()=>{await import("/diy/index.js")});
  if(host==="both")await p.selectOption("[data-diy-host]","pa-root");
  await p.evaluate(()=>__mcdDiy.openSandbox({tab:"beauty"}));
  await wait();
  assert.ok(await p.isVisible("#diy-stage-mount "+root));
  if(mobile)await click("#diy-toggle-panel-btn");
  await change("text","#777777");
  await change("tint","#777777");
  await change("card","#777777");
  await change("image","linear-gradient(135deg, #eef2ff, #fff1eb)");
  await change("blur","8");
  await wait();
  assert.equal(await tint(),"#777777");
  assert.match(await p.locator(root+" .pa-shell").evaluate(n=>getComputedStyle(n,"::before").backgroundImage),/linear-gradient/);
  await click(field("fast"));
  assert.equal(await p.locator(root+" .pa-shell").evaluate(n=>getComputedStyle(n).backdropFilter),"none");
  await shot("theme");
  const compare=async()=>{if(mobile)await click("#diy-tools-btn");await click("#diy-compare");await wait()};
  const before=await draft();
  await compare();
  assert.notEqual(await tint(),"#777777");
  await compare();
  assert.deepEqual(await draft(),before);
  assert.equal(await tint(),"#777777");
  await click("#diy-undo-btn");
  assert.equal((await draft()).beauty.fast,undefined);
  await click("#diy-redo-btn");
  const extra=await p.addStyleTag({content:root+" .pa-top{max-width:70px!important;overflow:hidden!important}"+root+" .pa-top button{min-width:4px!important;width:10px!important}"});
  await click("[data-beauty-tab=lint]");
  await wait();
  assert.match(await p.innerText("#diy-lint-output"),/正文/);
  if(!mobile)assert.match(await p.innerText("#diy-lint-output"),/溢出|触控/);
  await extra.evaluate(node=>node.remove());
  await click("#diy-lint-output button");
  assert.notEqual(await tint(),"#777777");
  await click("[data-beauty-tab=nav]");
  await change("nav.preset","料理台");
  await change("navMode","text");
  const nav=p.locator(root+' [data-nav=preset]').first();
  assert.equal(await nav.evaluate(n=>getComputedStyle(n,"::after").content),'"料理台"');
  await click("[data-beauty-tab=page]");
  await change("organize.rowHeight","49");
  assert.equal(await p.locator(root).evaluate(n=>getComputedStyle(n).getPropertyValue("--pa-row-h").trim()),"49px");
  if(!mobile){
   await click(root+" .pa-top");
   await click('[data-qact="deep"]');
   await change("top.padding","13");
   assert.equal(await p.locator(root+" .pa-top").evaluate(n=>getComputedStyle(n).paddingLeft),"13px");
   await shot("inspector");
  }
  if(width===1440){
    await click("#diy-share-btn");
    await p.fill("#diy-share-textarea","MCD-DIY-V1:{}");
    await click("#diy-share-apply");
    assert.match(await p.innerText("#diy-share-feedback"),/顶栏 · 内边距/);
    assert.match(await p.innerText("#diy-share-feedback"),/导航 · 预设/);
    await p.keyboard.press("Escape");
  }
  await click("[data-wbtab=presets]");
  await p.fill("#diy-fav-name","夜间");
  await click('button:text-is("收藏当前")');
  await p.waitForFunction(()=>__mcdDiy.getStore().favorites.length===1);
  await p.fill("#diy-fav-name","夜间护眼");
  await click('button:text-is("改名")');
  await click('button:text-is("覆盖")');
  await p.evaluate(()=>__mcdDiy.closeSandbox());
  await p.evaluate(()=>{
    const key=Object.keys(localStorage).find(k=>k.startsWith("mcdonalds:diy:synced:v2"));
    const store=JSON.parse(localStorage[key]);
    store.ttMode="on";
    localStorage[key]=JSON.stringify(store);
  });
  await p.reload();
  if(host==="both")await p.evaluate(async()=>{await import("/wings.js")});
  await p.waitForFunction(h=>h==="mcd"?!!window.__mcdonalds:!!window.__presetAtelier,host);
  await p.evaluate(async()=>{await import("/diy/index.js")});
  await p.selectOption("[data-diy-favorite]",{label:"夜间护眼"});
  await p.waitForFunction(()=>!!__mcdDiy.getStore().activeFavoriteId);
  assert.equal(await p.evaluate(()=>__mcdDiy.isSandboxLoaded()),false);
  await p.evaluate(()=>{
   window.__mcdonalds?.open("organize");
   window.__presetAtelier?.open("organize");
  });
  await wait();
  for(const id of host==="both"?["#pa-root","#mcd-root"]:[root]){
    assert.equal(await p.locator(id+" [data-nav=preset]").first().evaluate(n=>getComputedStyle(n,"::after").content),'"料理台"');
  }
  await p.evaluate(()=>__mcdDiy.setEnabled(false));
  assert.notEqual(await nav.evaluate(n=>getComputedStyle(n,"::after").content),'"料理台"');
  await p.evaluate(()=>__mcdDiy.resetToDefault());
  assert.equal(await p.evaluate(()=>__mcdDiy.getStore().favorites.length),1);
  assert.equal(await p.evaluate(()=>__mcdDiy.getStore().ttMode),"on");
  if(width===1440){
   await p.evaluate(()=>__mcdDiy.openSandbox({tab:"presets"}));
   await p.selectOption("#diy-fav-picker",{label:"夜间护眼"});
   await click('#diy-wb-scroll button:text-is("删除")');
   await p.waitForFunction(()=>__mcdDiy.getStore().favorites.length===0);
  }
  assert.deepEqual(errors,[]);
  console.log("PASS",host,width,height);
 }catch(e){await shot("error");throw e}
 finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.PW_CHROME});
 try{
  for(const args of [["wings",1440,900],["both",1440,900],["mcd",1440,900],["mcd",360,780],["mcd",390,844],["mcd",390,763],["mcd",820,1180],["mcd",1180,820]]){
   if(!process.argv[2]||args[0]===process.argv[2]||String(args[1])===process.argv[2])await run(b,...args);
  }
 }finally{await b.close()}
})();
